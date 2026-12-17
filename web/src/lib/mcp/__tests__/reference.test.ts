/**
 * The beta's reference battery: each structure solved through the MCP tools and checked against
 * a closed-form answer worked out here, or, where none exists, against statics. Tolerances are
 * stated per check with their reason (`TOL`): never widened to pass.
 */
import { describe, it, expect } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { session, STEEL, ROLLER_X } from './helpers';
import { solvedSections } from '../results';

const E = 200e6;
const TOL = {
  /**
   * Closed forms the engine's element reproduces exactly (prismatic Euler-Bernoulli members, nodal
   * and uniform loads), read from answers that carry six significant figures: a rounding of up to
   * 5e-6 on each side. Checks through verify_result compare at full precision.
   */
  reported: 1e-5,
  /** Eigenvalues of a member divided into 10 elements: the discretisation error of cubic elements on the first mode is about 1e-4; 1e-3 leaves it room. */
  eigen10: 1e-3,
  /** P-Delta on a column cut into 10 chords against the exact second-order (stability function) answer: the chord-only P-Δ misses the curvature within each piece, an error of order 1/n². Measured, then fixed here: see the test. */
  pdelta: 0.01,
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);

type Model = Record<string, unknown>;
const sec = (id = 1) => { const s = solvedSections().get(id)!; return { ...s, a: s.a, iy: s.iy, iz: s.iz }; };

/** A straight member along x from 0 to L cut into n elements, with supports and loads added by the caller. */
function line(L: number, n: number, section = 'IPE 300'): Model {
  const nodes = Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: (L * i) / n, y: 0, z: 0 }));
  const elements = Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 }));
  return { nodes, elements, materials: [STEEL], sections: [{ id: 1, name: section }], supports: [], loads: [] };
}

const udl = (members: number[], q: number, caseId = 1) => members.map((elementId) => ({ type: 'distributed3d', data: { elementId, qYI: 0, qYJ: 0, qZI: q, qZJ: q, frame: 'global', caseId } }));
const nodal = (nodeId: number, f: Partial<Record<'fx' | 'fy' | 'fz' | 'mx' | 'my' | 'mz', number>>, caseId = 1) => ({ type: 'nodal3d', data: { nodeId, fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, ...f, caseId } });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('reference battery: closed forms and statics', () => {
  it('1. simply supported beam, uniform load: reactions qL/2, moment qL²/8, deflection 5qL⁴/384EI', async () => {
    const { call } = session();
    const L = 6, q = 12;
    await call('create_model', { ...line(L, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: udl([1, 2], -q) });
    const s = await call('solve', { self_weight: false });
    const c = s.cases[0];
    const I = sec().iy!;
    expect(rel(c.reactions_sum_kN.fz, q * L)).toBeLessThan(TOL.reported);
    const m = await call('member_results', { members: [1, 2], case: 1 });
    const mmax = Math.max(...m.result.members.map((x: any) => x.extremes.My_kNm.max));
    expect(rel(mmax, (q * L * L) / 8)).toBeLessThan(TOL.reported);
    const d = await call('node_results', { nodes: [2], case: 1 });
    expect(rel(-d.result.displacements[0].uz_mm, ((5 * q * L ** 4) / (384 * E * I)) * 1000)).toBeLessThan(TOL.reported);
    expect(c.verification.status).toBe('certified');
  });

  it('2. cantilever, tip load: moment PL at the root, deflection PL³/3EI', async () => {
    const { call } = session();
    const L = 4, P = 20;
    await call('create_model', { ...line(L, 1, 'HEB 200'), supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }], loads: [nodal(2, { fz: -P })] });
    await call('solve', { self_weight: false });
    const I = sec().iy!;
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 1, component: 'fz', case: 1, value: P, tolerance_pct: 1e-4 },
      { quantity: 'reaction', node: 1, component: 'my', case: 1, value: -P * L, tolerance_pct: 1e-4 },
      { quantity: 'displacement', node: 2, component: 'uz', case: 1, value: -((P * L ** 3) / (3 * E * I)) * 1000, tolerance_pct: 1e-4 },
    ] });
    expect(v.checks.map((x: any) => x.agrees ?? x.agrees_with_opposite_sign)).toEqual([true, true, true]);
  });

  it('3. two-span continuous beam: middle reaction 5qL/4, ends 3qL/8, support moment qL²/8', async () => {
    const { call } = session();
    const L = 5, q = 10;
    await call('create_model', { ...line(2 * L, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }, { id: 3, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: udl([1, 2], -q) });
    await call('solve', { self_weight: false });
    const r = (await call('node_results', { supported: true, case: 1 })).result.reactions;
    const fz = (n: number) => r.find((x: any) => x.node === n).fz_kN;
    expect(rel(fz(2), (5 * q * L) / 4)).toBeLessThan(TOL.reported);
    expect(rel(fz(1), (3 * q * L) / 8)).toBeLessThan(TOL.reported);
    const m = await call('member_results', { members: [1], case: 1 });
    expect(rel(Math.abs(m.result.members[0].ends.My_kNm[1]), (q * L * L) / 8)).toBeLessThan(TOL.reported);
  });

  it('4. plane truss: method of joints, bar forces ±50 and 40 kN', async () => {
    const { call } = session();
    const held = { tx: false, ty: true, tz: false, rx: false, ry: false, rz: false };
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 8, y: 0, z: 0 }, { id: 3, x: 4, y: 0, z: 3 }],
      elements: [[1, 1, 2], [2, 1, 3], [3, 2, 3]].map(([id, i, j]) => ({ id, type: 'truss', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'L 50x50x5' }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 2, type: 'custom3d', dofRestraints: { ...held, tz: true } }, { id: 3, nodeId: 3, type: 'custom3d', dofRestraints: held }],
      loads: [nodal(3, { fz: -60 })],
    });
    await call('solve', { self_weight: false });
    const f = (await call('member_results', { members: [1, 2, 3], case: 1 })).result.members;
    const n = (id: number) => f.find((x: any) => x.member === id).ends.N_kN[0];
    expect(rel(n(1), 40)).toBeLessThan(TOL.reported);
    expect(rel(n(2), -50)).toBeLessThan(TOL.reported);
    expect(rel(n(3), -50)).toBeLessThan(TOL.reported);
  });

  it('5. pinned-base portal under a pure sway load (H/2 at each knee): H/2 at each base, uplift Hh/L, knee moment Hh/2', async () => {
    const { call } = session();
    const L = 6, h = 4, H = 30;
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: h }, { id: 3, x: L, y: 0, z: h }, { id: 4, x: L, y: 0, z: 0 }],
      elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ id: 1, nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true } }, { id: 2, nodeId: 4, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true } }],
      loads: [nodal(2, { fx: H / 2 }), nodal(3, { fx: H / 2 })],
    });
    await call('solve', { self_weight: false });
    const r = (await call('node_results', { supported: true, case: 1 })).result.reactions;
    const at = (n: number) => r.find((x: any) => x.node === n);
    expect(rel(at(1).fx_kN, -H / 2)).toBeLessThan(TOL.reported);
    expect(rel(at(4).fx_kN, -H / 2)).toBeLessThan(TOL.reported);
    expect(rel(at(4).fz_kN, (H * h) / L)).toBeLessThan(TOL.reported);
    expect(rel(at(1).fz_kN, (-H * h) / L)).toBeLessThan(TOL.reported);
    const knee = (await call('member_results', { members: [1], case: 1 })).result.members[0];
    expect(rel(Math.max(Math.abs(knee.extremes.My_kNm.max), Math.abs(knee.extremes.My_kNm.min)), (H * h) / 2)).toBeLessThan(TOL.reported);
  });

  it('6. space frame (L-shaped cantilever): root moments from statics, tip deflection with bending and torsion', async () => {
    const { call } = session();
    const a = 3, b = 2, P = 5;
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: a, y: 0, z: 0 }, { id: 3, x: a, y: b, z: 0 }],
      elements: [[1, 1, 2], [2, 2, 3]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'CHS 127x6.35' }],
      supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }], loads: [nodal(3, { fz: -P })],
    });
    await call('solve', { self_weight: false });
    const s = sec();
    const I = s.iy!, J = s.j!, G = E / (2 * (1 + STEEL.nu));
    expect(s.iz).toBeCloseTo(I, 12);
    const r = (await call('node_results', { nodes: [1, 3], case: 1 })).result;
    expect(rel(r.reactions[0].mx_kNm, P * b)).toBeLessThan(TOL.reported);
    expect(rel(r.reactions[0].my_kNm, -P * a)).toBeLessThan(TOL.reported);
    const tip = (P * b ** 3) / (3 * E * I) + (P * a ** 3) / (3 * E * I) + (P * b * b * a) / (G * J);
    expect(rel(-r.displacements.find((d: any) => d.node === 3).uz_mm, tip * 1000)).toBeLessThan(TOL.reported);
  });

  it('7. footbridge girder (pin-jointed parallel-chord truss): midspan chord force M/h, reactions half the deck load', async () => {
    const { call, ws } = session();
    const span = 16, h = 2;
    const g = await call('generate_structure', { kind: 'truss', params: { kind: 'parallelChord', spanM: span, depthM: h, riseM: 0, panelsPerHalf: 4, webPattern: 'pratt', chordContinuity: 'truss', webContinuity: 'truss' } });
    expect(g.summary.extent_m.z[1] - g.summary.extent_m.z[0]).toBeCloseTo(h, 9);
    const bottom = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - g.summary.extent_m.z[0]) < 1e-9 && n.x > 1e-9 && n.x < span - 1e-9).map((n) => n.id);
    const P = 10;
    await call('edit_model', { add_load_cases: [{ name: 'Deck', type: 'D' }], add_nodal_loads: bottom.map((node) => ({ node, fz: -P, case: 'Deck' })) });
    await call('solve', { self_weight: false });
    const total = P * bottom.length;
    const s = (await call('solve', { self_weight: false })).cases[0];
    expect(rel(s.reactions_sum_kN.fz, total)).toBeLessThan(TOL.reported);
    const mid = (total / 2) * (span / 2) - P * bottom.filter((id) => modelStore.nodes.get(id)!.x < span / 2 - 1e-9).reduce((sum, id) => sum + (span / 2 - modelStore.nodes.get(id)!.x), 0);
    expect(Math.abs(s.governing_forces.N_kN.value)).toBeCloseTo(mid / h, 6);
    expect(ws.current).toBe('m1');
  });

  it('8. steel shed: generated, loaded on its purlins, in equilibrium; reactions symmetric', async () => {
    const { call } = session();
    const g = await call('generate_structure', { kind: 'shed', params: { spanM: 12, bayM: 5, frames: 4, clearHeightM: 5, columnKind: 'solid' } });
    expect(g.roles.purlin).toBeDefined();
    await call('edit_model', { add_load_cases: [{ name: 'Roof', type: 'D' }], add_member_loads: [{ section: g.roles.purlin.section, qz: -0.6, case: 'Roof' }] });
    const s = await call('solve', { self_weight: true });
    const kg = g.summary.weight_kg;
    const purlinLength = [...modelStore.elements.values()].filter((e) => e.sectionId === g.roles.purlin.section).reduce((sum, e) => {
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      return sum + Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    }, 0);
    const total = s.cases.reduce((sum: number, c: any) => sum + c.reactions_sum_kN.fz, 0);
    expect(rel(total, 0.6 * purlinLength + (kg * 9.80665) / 1000)).toBeLessThan(1e-3);
    expect(s.findings.errors).toBe(0);
  });

  it('9. self-weight alone: reaction ρAL (A from the section table, as the app weighs it), midspan moment wL²/8', async () => {
    const { call } = session();
    const L = 8;
    await call('create_model', { ...line(L, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [nodal(2, { fz: 0 })] });
    const s = await call('solve', { self_weight: true });
    const w = STEEL.rho * modelStore.sections.get(1)!.a;
    expect(rel(s.cases[0].reactions_sum_kN.fz, w * L)).toBeLessThan(TOL.reported);
    expect(rel(s.cases[0].governing_forces.My_kNm.value, (w * L * L) / 8)).toBeLessThan(TOL.reported);
  });

  it('10. point and distributed loads together: deflections superpose, PL³/48EI + 5qL⁴/384EI', async () => {
    const { call } = session();
    const L = 6, P = 25, q = 8;
    await call('create_model', { ...line(L, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [...udl([1, 2], -q), nodal(2, { fz: -P })] });
    await call('solve', { self_weight: false });
    const I = sec().iy!;
    const d = (await call('node_results', { nodes: [2], case: 1 })).result.displacements[0].uz_mm;
    expect(rel(-d, ((P * L ** 3) / (48 * E * I) + (5 * q * L ** 4) / (384 * E * I)) * 1000)).toBeLessThan(TOL.reported);
  });

  it('11. applied moment at a cantilever tip: rotation ML/EI, deflection ML²/2EI', async () => {
    const { call } = session();
    const L = 3, M = 15;
    await call('create_model', { ...line(L, 1), supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }], loads: [nodal(2, { my: M })] });
    await call('solve', { self_weight: false });
    const I = sec().iy!;
    const d = (await call('node_results', { nodes: [2], case: 1 })).result.displacements[0];
    expect(rel(Math.abs(d.ry_mrad), ((M * L) / (E * I)) * 1000)).toBeLessThan(TOL.reported);
    expect(rel(Math.abs(d.uz_mm), ((M * L * L) / (2 * E * I)) * 1000)).toBeLessThan(TOL.reported);
  });

  it('12. combinations are the factored sum of their cases, and are certified', async () => {
    const { call } = session();
    await call('create_model', { ...line(6, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [...udl([1, 2], -4, 1), ...udl([1, 2], -3, 2), nodal(2, { fz: -10 }, 2)] });
    await call('set_combinations', { combinations: [{ name: 'ULS', factors: { D: 1.2, L: 1.6 } }] });
    const s = await call('solve', { self_weight: false });
    const [d, l] = [1, 2].map((id) => s.cases.find((c: any) => c.id === id));
    const u = s.combinations[0];
    expect(rel(u.reactions_sum_kN.fz, 1.2 * d.reactions_sum_kN.fz + 1.6 * l.reactions_sum_kN.fz)).toBeLessThan(TOL.reported);
    const nd = async (scope: Record<string, unknown>) => (await call('node_results', { nodes: [2], ...scope })).result.displacements[0].uz_mm;
    expect(rel(await nd({ combination: 'ULS' }), 1.2 * (await nd({ case: 1 })) + 1.6 * (await nd({ case: 2 })))).toBeLessThan(1e-3);
    expect(u.verification.status).toBe('certified');
  });

  it('13. settlement of the middle support of a two-span beam: R = 6EIΔ/L³, M = 3EIΔ/L²', async () => {
    const { call } = session();
    const L = 5, D = 0.01;
    await call('create_model', { ...line(2 * L, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }, { id: 3, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [nodal(1, { fz: 0 })] });
    await call('edit_model', { add_settlements: [{ node: 2, dz: -D, case: 1 }] });
    await call('solve', { self_weight: false });
    const I = sec().iy!;
    const r = (await call('node_results', { supported: true, case: 1 })).result.reactions;
    expect(rel(r.find((x: any) => x.node === 2).fz_kN, (-6 * E * I * D) / L ** 3)).toBeLessThan(TOL.reported);
    const m = (await call('member_results', { members: [1], case: 1 })).result.members[0];
    expect(rel(Math.abs(m.ends.My_kNm[1]), (3 * E * I * D) / L ** 2)).toBeLessThan(TOL.reported);
  });

  it('14. internal hinge: the hung span is simply supported, the cantilever root takes qL²', async () => {
    const { call } = session();
    const L = 4, q = 6;
    await call('create_model', { ...line(2 * L, 2), supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: udl([1, 2], -q) });
    await call('edit_model', { set_releases: [{ members: [1], end: 'pinned' }] });
    await call('solve', { self_weight: false });
    const r = (await call('node_results', { supported: true, case: 1 })).result.reactions;
    expect(rel(r.find((x: any) => x.node === 3).fz_kN, (q * L) / 2)).toBeLessThan(TOL.reported);
    expect(rel(Math.abs(r.find((x: any) => x.node === 1).my_kNm), q * L * L)).toBeLessThan(TOL.reported);
  });

  it('15. tension-only bracing: the compressed diagonal goes slack, the other takes H/cosθ', async () => {
    const { call } = session();
    const H = 30;
    const yHeld = { tx: false, ty: true, tz: false, rx: false, ry: false, rz: false };
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }, { id: 3, x: 4, y: 0, z: 3 }, { id: 4, x: 0, y: 0, z: 3 }],
      elements: [[1, 1, 4], [2, 2, 3], [3, 4, 3], [4, 1, 3], [5, 2, 4]].map(([id, i, j]) => ({ id, type: 'truss', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'L 50x50x5' }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 2, type: 'pinned3d' }, { id: 3, nodeId: 3, type: 'custom3d', dofRestraints: yHeld }, { id: 4, nodeId: 4, type: 'custom3d', dofRestraints: yHeld }],
      loads: [nodal(4, { fx: H })],
    });
    await call('edit_model', { set_behaviour: [{ members: [4, 5], behaviour: 'tensionOnly' }] });
    const s = await call('solve', { self_weight: false });
    expect(s.cases[0].nonlinear.converged).toBe(true);
    const f = (await call('member_results', { members: [4, 5], case: 1 })).result.members;
    const n = (id: number) => f.find((x: any) => x.member === id).ends.N_kN[0];
    const active = Math.abs(n(4)) > Math.abs(n(5)) ? 4 : 5;
    expect(rel(n(active), H / 0.8)).toBeLessThan(TOL.reported);
    expect(Math.abs(n(active === 4 ? 5 : 4))).toBeLessThan(1e-9);
  });

  it('16. an unstable model is refused with the reason, and no result is reported for it', async () => {
    const { call, refusal } = session();
    await call('create_model', { ...line(6, 2), supports: [{ id: 1, nodeId: 1, type: 'custom3d', dofRestraints: ROLLER_X }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: udl([1, 2], -5) });
    const why = await refusal('solve', { self_weight: false });
    expect(why.length).toBeGreaterThan(20);
    expect(why).not.toMatch(/certified/);
    const check = await call('check_model');
    expect(check.solved).toBe(false);
    expect(check.solve_refused).toBe(why.split(' check_model')[0]);
  });

  it('17. modal: first bending frequency of a simply supported beam, (π/2L²)√(EI/m)', { timeout: 60_000 }, async () => {
    const { call } = session();
    const L = 8, n = 10;
    const pin = { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false };
    const roll = { ...pin, tx: false };
    await call('create_model', { ...line(L, n), supports: [{ id: 1, nodeId: 1, type: 'custom3d', dofRestraints: pin }, { id: 2, nodeId: n + 1, type: 'custom3d', dofRestraints: roll }], loads: [nodal(2, { fz: 0 })] });
    const out = await call('modal', { modes: 3 });
    const s = sec();
    const m = (STEEL.rho * s.a) / 9.80665;
    const f1 = (Math.PI / (2 * L * L)) * Math.sqrt((E * s.iy!) / m);
    expect(rel(out.first_global_mode.z.frequency_hz, f1)).toBeLessThan(TOL.eigen10);
    expect(['certified', 'not_certified', 'not_computed']).toContain(out.verification.status);
  });

  it('18. buckling of a pinned column under a named case: λP = π²EI/L² about the weak axis', async () => {
    const { call, refusal } = session();
    const L = 5, n = 10, P = 100;
    const nodes = Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: (L * i) / n }));
    const elements = Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 }));
    await call('create_model', {
      nodes, elements, materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ id: 1, nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } }, { id: 2, nodeId: n + 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } }],
      loads: [nodal(n + 1, { fz: -P })],
    });
    expect(await refusal('buckling', {})).toMatch(/load case or a combination/);
    const b = await call('buckling', { case: 1, modes: 1, self_weight: false });
    const Iweak = Math.min(sec().iy!, sec().iz);
    expect(rel(b.load_factors[0] * P, (Math.PI ** 2 * E * Iweak) / (L * L))).toBeLessThan(TOL.eigen10);
    expect(b.loads_of).toMatch(/case 1/);
  });

  it('19. second order under a named case: the sway of a cantilever column grows as the axial load nears critical', async () => {
    const { call, refusal } = session();
    const L = 4, n = 10, H = 2;
    const nodes = Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: (L * i) / n }));
    const elements = Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 }));
    await call('create_model', { nodes, elements, materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }], supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }], loads: [nodal(n + 1, { fx: H })] });
    const I = sec().iy!;
    const Pcr = (Math.PI ** 2 * E * I) / (4 * L * L);
    const P = 0.3 * Pcr;
    await call('edit_model', { add_nodal_loads: [{ node: n + 1, fz: -P, case: 1 }] });
    expect(await refusal('pdelta', {})).toMatch(/load case or a combination/);
    const out = await call('pdelta', { case: 1, self_weight: false });
    expect(out.converged).toBe(true);
    const k = Math.sqrt(P / (E * I));
    const exact = (H * (Math.tan(k * L) - k * L)) / (k * P);
    const linear = (H * L ** 3) / (3 * E * I);
    expect(rel(out.largest_displacement.linear.ux_mm, linear * 1000)).toBeLessThan(TOL.reported);
    expect(rel(out.largest_displacement.second_order.ux_mm, exact * 1000)).toBeLessThan(TOL.pdelta);
  });

  it('20. a change invalidates the results: the revision moves, the next answer is the new model\'s, undo brings the old one back', async () => {
    const { call } = session();
    await call('create_model', { ...line(6, 2), supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: udl([1, 2], -10) });
    const a = await call('solve', { self_weight: false });
    const e = await call('edit_model', { add_nodal_loads: [{ node: 2, fz: -20, case: 1 }] });
    expect(e.revision).toBe(1);
    const b = await call('solve', { self_weight: false });
    expect(b.revision).toBe(1);
    expect(b.cases[0].reactions_sum_kN.fz).toBeCloseTo(a.cases[0].reactions_sum_kN.fz + 20, 9);
    expect(b.provenance.model_sha256).not.toBe(a.provenance.model_sha256);
    await call('undo');
    const c = await call('solve', { self_weight: false });
    expect(c.revision).toBe(2);
    expect(c.cases[0].reactions_sum_kN.fz).toBeCloseTo(a.cases[0].reactions_sum_kN.fz, 12);
    expect(c.provenance.model_sha256).toBe(a.provenance.model_sha256);
  });
});
