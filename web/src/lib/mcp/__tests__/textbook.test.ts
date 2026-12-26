/**
 * Textbook cases modelled as an engineer is now told to: one member per span, loads where they act
 * (point and partial loads on the member, no node added for them). Each answer is checked against
 * its closed form worked out here. Tolerances say why they are what they are.
 */
import { describe, it, expect } from 'vitest';
import { session, STEEL, ROLLER_X } from './helpers';
import { solvedSections } from '../results';
import { modelStore } from '../../store/model.svelte';

const E = 200e6;
const TOL = {
  /** Answers carry six significant figures; the element is exact for prismatic members under these loads. */
  exact: 2e-5,
  /** A peak between stations, sampled at L/64 and refined on a parabola through the three highest: well under 1e-4. */
  peak: 1e-4,
  /** The first eigenvalue of a member cut into the project's 4 eigen divisions (cubic elements): measured below 0.2 %, held to 1 %. */
  eigen4: 1e-2,
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
const EIy = (id = 1) => E * solvedSections().get(id)!.iy;
const EIz = (id = 1) => E * solvedSections().get(id)!.iz;
const mass = (id = 1) => (STEEL.rho * solvedSections().get(id)!.a) / 9.80665;

const PIN = { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false };
const FIXED = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };

function span(L: number, supports: [Record<string, boolean>, Record<string, boolean>], section = 'IPE 300') {
  return {
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: L, y: 0, z: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
    materials: [STEEL], sections: [{ id: 1, name: section }],
    supports: supports.map((r, i) => ({ nodeId: i + 1, type: 'custom3d', dofRestraints: r })),
    load_cases: [{ id: 1, name: 'Q', type: 'D' }],
    loads: [],
  };
}

const FREE = { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false };

async function solved(model: Record<string, unknown>, edits?: Record<string, unknown>) {
  const s = session();
  await s.call('create_model', model);
  if (edits) await s.call('edit_model', edits);
  const out = await s.call('solve', { self_weight: false });
  const m = (await s.call('member_results', { members: [1], case: 'Q' })).result.members[0];
  const n = (await s.call('node_results', { supported: true, case: 'Q' })).result;
  return { s, out, c: out.cases[0], m, n };
}

describe('beams of one member', () => {
  it('fixed at both ends under a uniform load: end moments qL²/12, mid-span qL²/24, deflection qL⁴/384EI at mid-span', async () => {
    const L = 7, q = 9;
    const { c, m } = await solved(span(L, [FIXED, FIXED]), { add_member_loads: [{ members: [1], qz: -q, case: 'Q' }] });
    expect(rel(Math.abs(m.ends.My_kNm[0]), (q * L * L) / 12)).toBeLessThan(TOL.exact);
    expect(rel(m.extremes.My_kNm.max, (q * L * L) / 24)).toBeLessThan(TOL.exact);
    const d = (q * L ** 4) / (384 * EIy()) * 1000;
    expect(rel(c.largest_displacement_between_nodes.total_mm, d)).toBeLessThan(TOL.peak);
    expect(c.largest_displacement_between_nodes.at_m).toBeCloseTo(L / 2, 3);
    expect(rel(m.deflection.from_chord_mm, d)).toBeLessThan(TOL.peak);
    expect(m.deflection.length_over_deflection).toBe(Math.round(L / (d / 1000)));
  });

  it('propped cantilever under a uniform load: prop 3qL/8, fixed-end moment qL²/8, deflection qL⁴/185EI at 0.4215L from the prop', async () => {
    const L = 6, q = 10;
    const { c, m, n } = await solved(span(L, [FIXED, { ...PIN, tx: false }]), { add_member_loads: [{ members: [1], qz: -q, case: 'Q' }] });
    const prop = n.reactions.find((x: { node: number }) => x.node === 2);
    expect(rel(prop.fz_kN, (3 * q * L) / 8)).toBeLessThan(TOL.exact);
    expect(rel(Math.abs(m.ends.My_kNm[0]), (q * L * L) / 8)).toBeLessThan(TOL.exact);
    const xProp = L * (1 + Math.sqrt(33)) / 16;
    const dmax = (q * xProp * (L ** 3 - 3 * L * xProp ** 2 + 2 * xProp ** 3)) / (48 * EIy());
    expect(rel(c.largest_displacement_between_nodes.total_mm, dmax * 1000)).toBeLessThan(TOL.peak);
    expect(c.largest_displacement_between_nodes.at_m).toBeCloseTo(L - xProp, 2);
  });

  it('a point load on the member, no node there: reactions Pb/L and Pa/L, Pab/L under it, deflection Pb(L²−b²)^1.5/(9√3EIL) where it peaks', async () => {
    const L = 6, P = 10, a = 2, b = L - a;
    const { c, m, n } = await solved(span(L, [PIN, { ...PIN, tx: false }]), { add_member_point_loads: [{ members: [1], at_m: a, fz: -P, case: 'Q' }] });
    expect(n.reactions.find((x: { node: number }) => x.node === 1).fz_kN).toBeCloseTo((P * b) / L, 5);
    expect(n.reactions.find((x: { node: number }) => x.node === 2).fz_kN).toBeCloseTo((P * a) / L, 5);
    expect(rel(m.extremes.My_kNm.max, (P * a * b) / L)).toBeLessThan(TOL.exact);
    const dmax = (P * a * (L * L - a * a) ** 1.5) / (9 * Math.sqrt(3) * EIy() * L);
    expect(rel(c.largest_displacement_between_nodes.total_mm, dmax * 1000)).toBeLessThan(TOL.peak);
    expect(c.largest_displacement_between_nodes.at_m).toBeCloseTo(L - Math.sqrt((L * L - a * a) / 3), 2);
  });

  it('a load on half the span: reactions 3qL/8 and qL/8, largest moment 9qL²/128 at 3L/8, the forces at given sections as statics gives them', async () => {
    const L = 8, q = 6;
    const { s, n, m } = await solved(span(L, [PIN, { ...PIN, tx: false }]), { add_member_loads: [{ members: [1], qz: -q, from_m: 0, to_m: L / 2, case: 'Q' }] });
    expect(n.reactions.find((x: { node: number }) => x.node === 1).fz_kN).toBeCloseTo((3 * q * L) / 8, 5);
    expect(n.reactions.find((x: { node: number }) => x.node === 2).fz_kN).toBeCloseTo((q * L) / 8, 5);
    expect(rel(m.extremes.My_kNm.max, (9 * q * L * L) / 128)).toBeLessThan(TOL.exact);
    const at = (await s.call('member_results', { members: [1], case: 'Q', at_m: [1, 3, 6] })).result.members[0].at;
    const R1 = (3 * q * L) / 8;
    expect(at[0].My_kNm).toBeCloseTo(R1 * 1 - (q * 1) / 2, 4);
    expect(at[1].My_kNm).toBeCloseTo(R1 * 3 - (q * 9) / 2, 4);
    expect(at[2].My_kNm).toBeCloseTo(((q * L) / 8) * 2, 4);
    expect(at[1].Vz_kN).toBeCloseTo(R1 - q * 3, 4);
  });

  it('a moment at one end of a simply supported beam: deflection ML²/(9√3EI) at L/√3 from the far end', async () => {
    const L = 6, M = 10;
    const model = { ...span(L, [PIN, { ...PIN, tx: false }]), loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 0, fy: 0, fz: 0, mx: 0, my: M, mz: 0, caseId: 1 } }] };
    const { c } = await solved(model);
    expect(rel(c.largest_displacement_between_nodes.total_mm, ((M * L * L) / (9 * Math.sqrt(3) * EIy())) * 1000)).toBeLessThan(TOL.peak);
    expect(c.largest_displacement_between_nodes.at_m).toBeCloseTo(L / Math.sqrt(3), 2);
  });

  it('a cantilever under a uniform load: root moment qL²/2 and tip deflection qL⁴/8EI', async () => {
    const L = 3, q = 5;
    const { c, m } = await solved(span(L, [FIXED, FREE]), { add_member_loads: [{ members: [1], qz: -q, case: 'Q' }] });
    expect(rel(Math.abs(m.ends.My_kNm[0]), (q * L * L) / 2)).toBeLessThan(TOL.exact);
    expect(rel(Math.abs(c.largest_displacement.uz_mm), ((q * L ** 4) / (8 * EIy())) * 1000)).toBeLessThan(TOL.exact);
    expect(c.largest_displacement_between_nodes).toBeUndefined();
  });

  it('bending about the weak axis: a sideways load bends the member about z with EIz', async () => {
    const L = 5, q = 2;
    const { c, m } = await solved(span(L, [PIN, { ...PIN, tx: false }]), { add_member_loads: [{ members: [1], qy: -q, case: 'Q' }] });
    expect(rel(Math.max(Math.abs(m.extremes.Mz_kNm.max), Math.abs(m.extremes.Mz_kNm.min)), (q * L * L) / 8)).toBeLessThan(TOL.exact);
    expect(rel(c.largest_displacement_between_nodes.total_mm, ((5 * q * L ** 4) / (384 * EIz())) * 1000)).toBeLessThan(TOL.peak);
    expect(Math.abs(c.largest_displacement_between_nodes.uy_mm)).toBeGreaterThan(0.99 * c.largest_displacement_between_nodes.total_mm);
  });
});

describe('one member per span gives what the same span cut into pieces gives', () => {
  for (const pieces of [2, 3, 5]) {
    it(`a point load and a partial load on one member, and the same span in ${pieces} members with nodes where the loads start: same reactions, same moment, same deflection`, async () => {
      const L = 6;
      const one = await solved(span(L, [PIN, { ...PIN, tx: false }]), { add_member_point_loads: [{ members: [1], at_m: 2, fz: -10, case: 'Q' }], add_member_loads: [{ members: [1], qz: -4, from_m: 3, to_m: 6, case: 'Q' }] });
      const xs = [...new Set([0, 2, 3, 6, ...Array.from({ length: pieces + 1 }, (_, i) => (L * i) / pieces)])].sort((p, r) => p - r);
      const nodes = xs.map((x, i) => ({ id: i + 1, x, y: 0, z: 0 }));
      const elements = xs.slice(1).map((_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 }));
      const at = (x: number) => nodes.find((nd) => Math.abs(nd.x - x) < 1e-9)!.id;
      const s = session();
      await s.call('create_model', {
        nodes, elements, materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
        supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: PIN }, { nodeId: nodes.length, type: 'custom3d', dofRestraints: { ...PIN, tx: false } }],
        load_cases: [{ id: 1, name: 'Q', type: 'D' }],
        loads: [
          { type: 'nodal3d', data: { nodeId: at(2), fz: -10, caseId: 1 } },
          ...elements.filter((e) => nodes[e.nodeI - 1]!.x >= 3 - 1e-9).map((e) => ({ type: 'distributed3d', data: { elementId: e.id, qZI: -4, qZJ: -4, frame: 'global', caseId: 1 } })),
        ],
      });
      const cut = (await s.call('solve', { self_weight: false })).cases[0];
      const largest = (c: { largest_displacement: { total_mm: number }; largest_displacement_between_nodes?: { total_mm: number } }) => Math.max(c.largest_displacement.total_mm, c.largest_displacement_between_nodes?.total_mm ?? 0);
      expect(rel(largest(cut), largest(one.c))).toBeLessThan(TOL.peak);
      expect(cut.reactions_sum_kN.fz).toBeCloseTo(one.c.reactions_sum_kN.fz, 6);
      expect(rel(Math.abs(cut.governing_forces.My_kNm.value), Math.abs(one.c.governing_forces.My_kNm.value))).toBeLessThan(TOL.exact);
    });
  }
});

describe('stability and vibration of members not divided', () => {
  const column = (L: number, base: Record<string, boolean>, top: Record<string, boolean>) => ({
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: L }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
    materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
    supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: base }, ...(Object.values(top).some(Boolean) ? [{ nodeId: 2, type: 'custom3d', dofRestraints: top }] : [])],
    load_cases: [{ id: 1, name: 'P', type: 'D' }],
    loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -100, caseId: 1 } }],
  });
  const PIN_BASE = { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true };
  const PIN_TOP = { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true };
  const FIXED_TOP = { tx: true, ty: true, tz: false, rx: true, ry: true, rz: true };
  const cases: Array<[string, Record<string, boolean>, Record<string, boolean>, number]> = [
    ['fixed base, free top: π²EI/4L²', FIXED, FREE, Math.PI ** 2 / 4],
    ['pinned both ends: π²EI/L²', PIN_BASE, PIN_TOP, Math.PI ** 2],
    ['fixed base, pinned top: 20.19EI/L²', FIXED, PIN_TOP, 20.1907],
  ];
  for (const [name, base, top, k] of cases) {
    it(`Euler buckling of one member, ${name}: a flexural mode, drawn bent`, async () => {
      const L = 5;
      const s = session();
      await s.call('create_model', column(L, base, top));
      const b = await s.call('buckling', { case: 'P', self_weight: false });
      const euler = (k * Math.min(EIy(), EIz())) / (L * L) / 100;
      expect(rel(b.load_factors[0], euler)).toBeLessThan(TOL.eigen4);
      expect(b.mode_characters[0]).toBe('flexural');
      const c = b.view.modes.items[0].curves[0];
      expect(Math.max(...c.filter((_: number, i: number) => i % 6 >= 3).map(Math.abs))).toBeGreaterThan(0.5);
    });
  }

  it('fixed at both ends, a tube buckles at 4π²EI/L², the mode drawn bent although neither end moves', async () => {
    const L = 5;
    const tube = (await session().call('find_sections', { query: 'CHS 168' })).sections?.[0]?.name ?? 'CHS 168.3x6.3';
    const s = session();
    await s.call('create_model', { ...column(L, FIXED, FIXED_TOP), sections: [{ id: 1, name: tube }] });
    const b = await s.call('buckling', { case: 'P', self_weight: false });
    expect(rel(b.load_factors[0], (4 * Math.PI ** 2 * EIy()) / (L * L) / 100)).toBeLessThan(TOL.eigen4);
    const c = b.view.modes.items[0].curves[0];
    const ends = [c[3], c[4], c[5], c[c.length - 3], c[c.length - 2], c[c.length - 1]].map(Math.abs);
    expect(Math.max(...ends)).toBeLessThan(1e-9);
    expect(Math.max(...c.filter((_: number, i: number) => i % 6 >= 3).map(Math.abs))).toBeGreaterThan(0.5);
  });

  it('fixed at both ends, an H column twists before it bends: (GJ + π²ECw/L²)/r0², and the answer says the mode is torsional', async () => {
    const L = 5;
    const s = session();
    await s.call('create_model', column(L, FIXED, FIXED_TOP));
    const b = await s.call('buckling', { case: 'P', self_weight: false });
    const input = modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false })!;
    const sec = input.sections.get(1) as { a: number; iy: number; iz: number; j: number; bucklingCw: number };
    const G = E / (2 * (1 + STEEL.nu));
    const pt = (G * sec.j + (Math.PI ** 2 * E * sec.bucklingCw) / (L * L)) / ((sec.iy + sec.iz) / sec.a) / 100;
    expect(b.load_factors[0]).toBeLessThan((4 * Math.PI ** 2 * EIz()) / (L * L) / 100);
    expect(rel(b.load_factors[0], pt)).toBeLessThan(0.03);
    expect(b.mode_characters[0]).not.toBe('flexural');
    expect(b.first_mode_note).toMatch(/twists the members/);
  });

  it('first frequency of a cantilever of one member: (1.8751²/2π)√(EI/mL⁴)', async () => {
    const L = 4;
    const s = session();
    await s.call('create_model', { ...span(L, [FIXED, FREE]), loads: [] });
    const out = await s.call('modal', { modes: 4 });
    const fz = (1.875104 ** 2 / (2 * Math.PI)) * Math.sqrt(EIy() / (mass() * L ** 4));
    expect(rel(out.first_global_mode.z.frequency_hz, fz)).toBeLessThan(TOL.eigen4);
  });

  it('second order of a cantilever column: P-Delta amplifies the base moment, and the answer says by how much against the linear one', async () => {
    const L = 5;
    const s = session();
    await s.call('create_model', { ...column(L, FIXED, FREE), loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 5, fz: -300, caseId: 1 } }] });
    const p = await s.call('pdelta', { case: 'P', self_weight: false });
    expect(p.converged).toBe(true);
    expect(Math.abs(p.largest_moment_kNm.linear.value)).toBeCloseTo(5 * L, 4);
    const pcr = (Math.PI ** 2 * EIy()) / (4 * L * L);
    expect(p.largest_moment_kNm.ratio).toBeGreaterThan(1);
    expect(rel(p.largest_moment_kNm.ratio, 1 / (1 - 300 / pcr))).toBeLessThan(0.05);
    expect(p.view.scopes.map((x: { key: string }) => x.key)).toEqual(['p2', 'p1']);
  });
});

describe('envelopes', () => {
  it('each extreme over the combinations is the largest of the per-combination answers, with the combination that gives it', async () => {
    const s = session();
    await s.call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 0 }],
      elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'W', type: 'W' }],
      loads: [{ type: 'distributed3d', data: { elementId: 2, qZI: -15, qZJ: -15, frame: 'global', caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fx: 20, caseId: 2 } }],
    });
    const combos = [{ name: '1.2D+1.6W', factors: { D: 1.2, W: 1.6 } }, { name: '1.4D', factors: { D: 1.4 } }, { name: '0.9D-1.6W', factors: { D: 0.9, W: -1.6 } }];
    await s.call('set_combinations', { combinations: combos });
    const env = await s.call('member_results', { members: [1, 2, 3], envelope: true });
    const per = await Promise.all(combos.map(async (c) => ({ name: c.name, r: (await s.call('member_results', { members: [1, 2, 3], combination: c.name })).result.members })));
    for (const mem of env.members) {
      for (const [key, x] of Object.entries(mem.extremes) as Array<[string, { max: { value: number; combination: string }; min: { value: number; combination: string } }]>) {
        const values = per.flatMap((p) => { const m = p.r.find((y: { member: number }) => y.member === mem.member); return [{ v: m.extremes[key].max, name: p.name }, { v: m.extremes[key].min, name: p.name }]; });
        const top = Math.max(...values.map((v) => v.v)), bottom = Math.min(...values.map((v) => v.v));
        expect(x.max.value).toBeCloseTo(top, 6);
        expect(x.min.value).toBeCloseTo(bottom, 6);
        expect(values.filter((v) => Math.abs(v.v - top) < 1e-9).map((v) => v.name)).toContain(x.max.combination);
      }
    }
    const reactions = await s.call('node_results', { supported: true, envelope: true });
    expect(reactions.reactions.find((x: { node: number }) => x.node === 4).fx_kN.min.combination).toBe('1.2D+1.6W');
    const view = (await s.call('solve', {})).view;
    expect(view.active).toBe('env');
    expect(view.scopes[0].kind).toBe('envelope');
  });
});

describe('a hand calculation checked', () => {
  it('verify_result reads a deflection between nodes: 5qL⁴/384EI from a hand calculation agrees, one 10 % off does not', async () => {
    const L = 6, q = 12;
    const s = session();
    await s.call('create_model', { ...span(L, [PIN, { ...PIN, tx: false }]), loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: -q, qZJ: -q, frame: 'global', caseId: 1 } }] });
    await s.call('solve', { self_weight: false });
    const hand = (5 * q * L ** 4) / (384 * EIy()) * 1000;
    const v = await s.call('verify_result', { claims: [
      { quantity: 'member_deflection', member: 1, case: 'Q', value: hand },
      { quantity: 'member_deflection', member: 1, case: 'Q', value: hand * 1.1 },
    ] });
    expect(v.checks.map((c: { verdict: string }) => c.verdict)).toEqual(['agrees', 'disagrees']);
    expect(v.checks[0].evidence.status).toBe('not_certified');
  });

  it('compare_models compares deflections between nodes: a deeper beam of one member deflects less, by I₁/I₂', async () => {
    const L = 6, q = 12;
    const s = session();
    await s.call('create_model', { ...span(L, [PIN, { ...PIN, tx: false }]), loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: -q, qZJ: -q, frame: 'global', caseId: 1 } }] });
    await s.call('solve', { self_weight: false });
    const i1 = solvedSections().get(1)!.iy;
    await s.call('copy_model', {});
    await s.call('edit_model', { set_sections: [{ members: [1], section: 'IPE 360' }] });
    await s.call('solve', { self_weight: false });
    const i2 = [...solvedSections().values()].find((x) => x.iy !== i1)!.iy;
    const cmp = await s.call('compare_models', { a: 'm1', b: 'm2' });
    const row = cmp.results.find((r: { case?: string }) => r.case === 'Q');
    expect(row.largest_displacement_mm[0]).toBeGreaterThan(0);
    expect(rel(row.largest_displacement_mm[1] / row.largest_displacement_mm[0], i1 / i2)).toBeLessThan(TOL.peak);
  });
});

void ROLLER_X;
