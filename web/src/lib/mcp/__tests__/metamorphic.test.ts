/**
 * Answers checked against oracles that do not come from the engine: closed forms worked out here, the
 * bench's plane-frame solver (written apart, sharing no code with Stabileo), and relations any
 * correct linear analysis keeps (equilibrium, scaling, translation, renumbering, units, symmetry,
 * self-weight counted once). Each tolerance says why it is that size.
 */
import { describe, it, expect } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { session, STEEL, ROLLER_X } from './helpers';
import { solvedSections } from '../results';
// @ts-expect-error a plain .mjs module without types
import { solveFrame } from '../../../../mcp/bench/reference.mjs';

const E = 200e6;
/** Answers carry six significant figures: a rounding of up to 5e-6 on each side of a closed form the element reproduces exactly. */
const REPORTED = 1e-5;
/** Two exact linear solutions of the same equations in double precision, read through six-figure answers. */
const SAME = 1e-5;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
/** Near zero a relative error means nothing: an absolute floor in the quantity's unit, a millionth of the problem's largest value. */
const near = (a: number, b: number, scale: number) => Math.abs(a - b) <= SAME * Math.max(Math.abs(b), 1e-6 * scale);

type Model = Record<string, any>;
const nodal = (nodeId: number, f: Partial<Record<'fx' | 'fy' | 'fz' | 'mx' | 'my' | 'mz', number>>, caseId = 1) => ({ type: 'nodal3d', data: { nodeId, fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, ...f, caseId } });
const udl = (elementId: number, q: number, caseId = 1) => ({ type: 'distributed3d', data: { elementId, qYI: 0, qYJ: 0, qZI: q, qZJ: q, frame: 'global', caseId } });
const reactionsOf = async (call: any, nodes: number[], caseId = 1) => Object.fromEntries((await call('node_results', { nodes, case: caseId })).result.reactions.map((r: any) => [r.node, r]));
const dispOf = async (call: any, nodes: number[], caseId = 1) => Object.fromEntries((await call('node_results', { nodes, case: caseId })).result.displacements.map((d: any) => [d.node, d]));

describe('closed forms that tell the ends of a member apart', () => {
  const L = 6, a = 2, b = 4, P = 30;
  const beam = (reversed: boolean): Model => {
    const nodes = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, x: i, y: 0, z: 0 }));
    const pairs = Array.from({ length: 6 }, (_, i) => [i + 1, i + 2]);
    const elements = (reversed ? [...pairs].reverse().map(([i, j]) => [j, i]) : pairs).map(([i, j], k) => ({ id: k + 1, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 }));
    return { name: reversed ? 'reversed' : 'forward', nodes, elements, materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 7, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [nodal(a + 1, { fz: -P })] };
  };

  it('a point load at a third of the span: Pb/L at the near support, Pa/L at the far one, Pab/L under the load, deflection Pa²b²/(3EIL)', async () => {
    const { call } = session();
    await call('create_model', beam(false));
    await call('solve', { self_weight: false });
    const r = await reactionsOf(call, [1, 7]);
    expect(rel(r[1].fz_kN, (P * b) / L)).toBeLessThan(REPORTED);
    expect(rel(r[7].fz_kN, (P * a) / L)).toBeLessThan(REPORTED);
    const m = await call('member_results', { members: [2, 3], case: 1 });
    expect(rel(Math.max(...m.result.members.map((x: any) => Math.abs(x.extremes.My_kNm.max), Math.abs(m.result.members[0].extremes.My_kNm.min))), (P * a * b) / L)).toBeLessThan(REPORTED);
    const I = solvedSections().get(1)!.iy!;
    const d = await dispOf(call, [a + 1]);
    expect(rel(-d[a + 1].uz_mm, ((P * a * a * b * b) / (3 * E * I * L)) * 1000)).toBeLessThan(REPORTED);
  });

  it('every member written from its other end, and listed backwards, gives the same reactions at the same nodes and the same deflection', async () => {
    const f = session(); const g = session();
    await f.call('create_model', beam(false)); await g.call('create_model', beam(true));
    await f.call('solve', { self_weight: false }); await g.call('solve', { self_weight: false });
    const [rf, rg] = [await reactionsOf(f.call, [1, 7]), await reactionsOf(g.call, [1, 7])];
    for (const n of [1, 7]) expect(near(rg[n].fz_kN, rf[n].fz_kN, P)).toBe(true);
    const [df, dg] = [await dispOf(f.call, [a + 1]), await dispOf(g.call, [a + 1])];
    expect(near(dg[a + 1].uz_mm, df[a + 1].uz_mm, Math.abs(df[a + 1].uz_mm))).toBe(true);
  });
});

describe('the bench\'s independent plane-frame solver', () => {
  it('a two-bay portal under gravity on its beams and wind at a knee: every base reaction and the sway agree', async () => {
    const A = 0.012, I = 9e-5;
    const sectionBoth = { id: 1, name: 'equal inertia', a: A, iy: I, iz: I, j: 2 * I };
    const pts: Record<number, [number, number]> = { 1: [0, 0], 2: [0, 4], 3: [6, 0], 4: [6, 4], 5: [12, 0], 6: [12, 4] };
    const members = [[1, 1, 2], [2, 3, 4], [3, 5, 6], [4, 2, 4], [5, 4, 6]];
    const q = -15, H = 8;
    const { call } = session();
    await call('create_model', {
      name: 'portal', nodes: Object.entries(pts).map(([id, [x, z]]) => ({ id: Number(id), x, y: 0, z })),
      elements: members.map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [{ ...STEEL, rho: 0 }], sections: [sectionBoth],
      supports: [1, 3, 5].map((n, k) => ({ id: k + 1, nodeId: n, type: 'fixed3d' })),
      loads: [udl(4, q), udl(5, q), nodal(2, { fx: H })],
    });
    await call('solve', { self_weight: false });
    const ref = solveFrame({
      nodes: pts,
      members: members.map(([id, i, j]) => ({ id, i, j, E, A, I, q: id >= 4 ? [0, q] : [0, 0] })),
      fixed: { 1: [true, true, true], 3: [true, true, true], 5: [true, true, true] },
      loads: { 2: [H, 0, 0] },
    });
    const r = await reactionsOf(call, [1, 3, 5]);
    const scale = Math.abs(q) * 12;
    for (const n of [1, 3, 5]) {
      expect(near(r[n].fx_kN, ref.reactions[n][0], scale)).toBe(true);
      expect(near(r[n].fz_kN, ref.reactions[n][1], scale)).toBe(true);
      expect(near(-r[n].my_kNm, ref.reactions[n][2], scale * 4)).toBe(true);
    }
    const d = await dispOf(call, [2]);
    expect(near(d[2].ux_mm / 1000, ref.disp[2][0], Math.abs(ref.disp[2][0]))).toBe(true);
  });
});

describe('relations every correct linear analysis keeps', () => {
  const frame = (o: { dx?: number; dy?: number; dz?: number; k?: number; ids?: (n: number) => number; order?: 'forward' | 'backward' } = {}): Model => {
    const { dx = 0, dy = 0, dz = 0, k = 1, ids = (n: number) => n, order = 'forward' } = o;
    const P: Record<number, [number, number, number]> = { 1: [0, 0, 0], 2: [0, 0, 4], 3: [5, 0, 4], 4: [5, 0, 0], 5: [5, 3, 4], 6: [5, 3, 0] };
    const els = [[1, 1, 2], [2, 2, 3], [3, 3, 4], [4, 3, 5], [5, 5, 6]];
    const nodes = Object.entries(P).map(([id, [x, y, z]]) => ({ id: ids(Number(id)), x: x + dx, y: y + dy, z: z + dz }));
    const elements = (order === 'forward' ? els : [...els].reverse()).map(([id, i, j]) => ({ id: ids(id), type: 'frame', nodeI: ids(i), nodeJ: ids(j), sectionId: 1, materialId: 1 }));
    return {
      name: 'L frame', nodes, elements, materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [1, 4, 6].map((n, i) => ({ id: i + 1, nodeId: ids(n), type: 'fixed3d' })),
      loads: [udl(ids(2), -10 * k), udl(ids(4), -6 * k), nodal(ids(3), { fx: 5 * k, fy: -3 * k, mz: 2 * k }), nodal(ids(5), { fy: 4 * k })],
    };
  };
  const results = async (m: Model, ids = (n: number) => n) => {
    const { call } = session();
    await call('create_model', m);
    await call('solve', { self_weight: false });
    const r = await reactionsOf(call, [1, 4, 6].map(ids));
    const d = await dispOf(call, [2, 3, 5].map(ids));
    const f = (await call('member_results', { members: [1, 2, 3, 4, 5].map(ids), case: 1 })).result.members;
    return { r: [1, 4, 6].map((n) => r[ids(n)]), d: [2, 3, 5].map((n) => d[ids(n)]), f: [1, 2, 3, 4, 5].map((n) => f.find((x: any) => x.member === ids(n))) };
  };
  const R = ['fx_kN', 'fy_kN', 'fz_kN', 'mx_kNm', 'my_kNm', 'mz_kNm'];
  const D = ['ux_mm', 'uy_mm', 'uz_mm'];

  it('equilibrium worked out here from the input: the reactions balance every applied force and its moment about the origin', async () => {
    const m = frame();
    const { r } = await results(m);
    const at = (id: number) => m.nodes.find((n: any) => n.id === id);
    const F = [0, 0, 0], M = [0, 0, 0];
    const add = (p: number[], f: number[], c = [0, 0, 0]) => { for (let i = 0; i < 3; i++) F[i] += f[i]; M[0] += p[1] * f[2] - p[2] * f[1] + c[0]; M[1] += p[2] * f[0] - p[0] * f[2] + c[1]; M[2] += p[0] * f[1] - p[1] * f[0] + c[2]; };
    for (const l of m.loads) {
      if (l.type === 'nodal3d') { const n = at(l.data.nodeId); add([n.x, n.y, n.z], [l.data.fx, l.data.fy, l.data.fz], [l.data.mx, l.data.my, l.data.mz]); continue; }
      const e = m.elements.find((x: any) => x.id === l.data.elementId); const i = at(e.nodeI), j = at(e.nodeJ);
      const len = Math.hypot(j.x - i.x, j.y - i.y, j.z - i.z);
      add([(i.x + j.x) / 2, (i.y + j.y) / 2, (i.z + j.z) / 2], [0, 0, l.data.qZI * len]);
    }
    [1, 4, 6].forEach((n, k) => { const p = at(n); add([p.x, p.y, p.z], [r[k].fx_kN, r[k].fy_kN, r[k].fz_kN], [r[k].mx_kNm, r[k].my_kNm, r[k].mz_kNm]); });
    for (const v of [...F, ...M]) expect(Math.abs(v)).toBeLessThan(1e-3);
  });

  it('every load scaled by −3.5 and by 1000 scales every reaction, displacement and member force by the same factor', async () => {
    const base = await results(frame());
    for (const k of [-3.5, 1000]) {
      const s = await results(frame({ k }));
      base.r.forEach((x, i) => R.forEach((c) => expect(near(s.r[i][c], k * x[c], Math.abs(k) * 50), `${c} ×${k}`).toBe(true)));
      base.d.forEach((x, i) => D.forEach((c) => expect(near(s.d[i][c], k * x[c], Math.abs(k) * 10), `${c} ×${k}`).toBe(true)));
      base.f.forEach((x, i) => expect(near(s.f[i].extremes.N_kN.max, k > 0 ? k * x.extremes.N_kN.max : k * x.extremes.N_kN.min, Math.abs(k) * 50)).toBe(true));
    }
  });

  it('the whole model moved in space, its nodes and members renumbered and listed backwards: the same results at the same physical places', async () => {
    const base = await results(frame());
    const ids = (n: number) => 100 - 7 * n;
    const moved = await results(frame({ dx: 100, dy: -50, dz: 7, ids, order: 'backward' }), ids);
    base.r.forEach((x, i) => R.forEach((c) => expect(near(moved.r[i][c], x[c], 50), c).toBe(true)));
    base.d.forEach((x, i) => D.forEach((c) => expect(near(moved.d[i][c], x[c], 10), c).toBe(true)));
  });

  it('lengths in mm and cm and loads in N/m and N give the answers of m, kN/m and kN', async () => {
    const plain = session(); const units = session();
    const L = 6;
    const model = (lengths: (v: number) => number | string, q: number | string, P: number | string): Model => ({
      name: 'units', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: lengths(2), y: 0, z: 0 }, { id: 3, x: lengths(L), y: 0, z: 0 }],
      elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }],
      loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: q, qZJ: q, frame: 'global', caseId: 1 } }, { type: 'distributed3d', data: { elementId: 2, qZI: q, qZJ: q, frame: 'global', caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fz: P, caseId: 1 } }],
    });
    await plain.call('create_model', model((v) => v, -12, -20));
    await units.call('create_model', model((v) => (v === 2 ? '200 cm' : `${v * 1000} mm`), '-12000 N/m', '-20000 N'));
    await plain.call('solve', { self_weight: false }); await units.call('solve', { self_weight: false });
    const [a, b] = [await reactionsOf(plain.call, [1, 3]), await reactionsOf(units.call, [1, 3])];
    for (const n of [1, 3]) expect(near(b[n].fz_kN, a[n].fz_kN, 100)).toBe(true);
    const [da, db] = [await dispOf(plain.call, [2]), await dispOf(units.call, [2])];
    expect(near(db[2].uz_mm, da[2].uz_mm, 10)).toBe(true);
  });

  it('a frame symmetric about its middle under a symmetric load: mirrored reactions are equal and the middle does not sway', async () => {
    const { call } = session();
    await call('create_model', {
      name: 'symmetric', nodes: [[1, 0, 0], [2, 0, 4], [3, 4, 4], [4, 8, 4], [5, 8, 0]].map(([id, x, z]) => ({ id, x, y: 0, z })),
      elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4], [4, 4, 5]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 5, type: 'fixed3d' }],
      loads: [udl(2, -9), udl(3, -9), nodal(3, { fz: -25 })],
    });
    await call('solve', { self_weight: false });
    const r = await reactionsOf(call, [1, 5]);
    expect(near(r[5].fz_kN, r[1].fz_kN, 100)).toBe(true);
    expect(near(r[5].fx_kN, -r[1].fx_kN, 100)).toBe(true);
    expect(near(r[5].my_kNm, -r[1].my_kNm, 100)).toBe(true);
    const d = await dispOf(call, [3]);
    expect(Math.abs(d[3].ux_mm)).toBeLessThan(1e-6 * Math.max(1, Math.abs(d[3].uz_mm)));
  });

  it('the engine\'s self-weight equals the same load written by hand, and asked for both it is counted twice, never silently once', async () => {
    const L = 8;
    const make = async (selfWeight: boolean, byHand: boolean) => {
      const { call } = session();
      const m: Model = { name: 'sw', nodes: [0, 4, 8].map((x, i) => ({ id: i + 1, x, y: 0, z: 0 })), elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [] };
      await call('create_model', m);
      const w = STEEL.rho * modelStore.sections.get(1)!.a;
      if (byHand) await call('edit_model', { add_member_loads: [{ members: [1], qz: -w, case: 1 }, { members: [2], qz: -w, case: 1 }] });
      else await call('edit_model', { add_nodal_loads: [{ node: 2, fz: 0, case: 1 }] });
      const s = await call('solve', { self_weight: selfWeight });
      return { fz: s.cases[0].reactions_sum_kN.fz, w };
    };
    const engine = await make(true, false);
    const hand = await make(false, true);
    const both = await make(true, true);
    expect(rel(engine.fz, engine.w * L)).toBeLessThan(REPORTED);
    expect(rel(hand.fz, engine.fz)).toBeLessThan(REPORTED);
    expect(rel(both.fz, 2 * engine.fz)).toBeLessThan(REPORTED);
  });
});

describe('verify_result catches the usual errors of a reported number', () => {
  it('a wrong sign, a factor of a thousand, the value of another case, and a tolerance so wide it would accept zero', async () => {
    const { call } = session();
    const L = 6, q = 12;
    await call('create_model', { name: 'checks', nodes: [0, 3, 6].map((x, i) => ({ id: i + 1, x, y: 0, z: 0 })), elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ id: 1, nodeId: 1, type: 'pinned3d' }, { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [udl(1, -q), udl(2, -q), udl(1, -2 * q, 2), udl(2, -2 * q, 2)] });
    await call('set_combinations', { combinations: [{ name: 'D only', factors: { D: 1 } }] });
    await call('solve', { self_weight: false });
    const R = (q * L) / 2;
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'D only', value: -R },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'D only', value: R * 1000 },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'D only', value: 2 * R },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'D only', value: 0, tolerance_pct: 100 },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'D only', value: R },
    ] });
    const [sign, thousand, otherCase, wide, right] = v.checks;
    expect(sign.verdict).toBe('opposite_sign');
    expect(thousand.verdict).toBe('disagrees');
    expect(otherCase.verdict).toBe('disagrees');
    expect(wide.verdict).toBe('inconclusive');
    expect(wide.tolerance_admits_opposite_sign).toBe(true);
    expect(wide.note).toMatch(/would accept zero and the opposite sign too/);
    expect(right.verdict).toBe('agrees');
  });
});
