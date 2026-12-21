/**
 * The bench's hard tasks done through the tools with fixed calls (an API rehearsal: no assistant, no
 * model call), against the answers the bench works out with its own plane-frame solver
 * (mcp/bench/reference.mjs, written apart from Stabileo). Sections are given by the properties the
 * prompts state, with equal inertia about both axes so a member's orientation cannot matter; out of
 * the plane every node is held, which changes no force in it.
 */
import { describe, it, expect } from 'vitest';
import { session, STEEL } from './helpers';
// @ts-expect-error a plain .mjs module without types
import { TASKS } from '../../../../mcp/bench/tasks.mjs';

/** Two exact linear solutions of the same equations (Euler-Bernoulli members, no shear deformation), read through six-figure answers. */
const SAME = 1e-5;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-9);
const answers = (id: string) => TASKS.find((t: any) => t.id === id).answers;
const section = (id: number, I: number, A: number) => ({ id, name: `as stated ${id}`, a: A, iy: I, iz: I, j: 2 * I });
const IPE300 = { I: 8356e-8, A: 53.8e-4 }, HEB200 = { I: 5696e-8, A: 78.1e-4 }, HEB300 = { I: 25170e-8, A: 149e-4 };
const material = { ...STEEL, rho: 0 };
const OUT_OF_PLANE = { tx: false, ty: true, tz: false, rx: true, ry: false, rz: true };
const bending = (end: any, k: 0 | 1) => Math.hypot(end.My_kNm[k], end.Mz_kNm[k]);
const udl = (elementId: number, q: number) => ({ type: 'distributed3d', data: { elementId, qZI: q, qZJ: q, frame: 'global', caseId: 1 } });

describe('the bench\'s hard tasks, by fixed tool calls', () => {
  it('continuous beam over four supports (4, 6, 5 m): support moments at B and C and their reactions', async () => {
    const want = answers('continuous-3-spans');
    const { call } = session();
    const xs = [0, 4, 10, 12.5, 15];
    await call('create_model', {
      name: 'continuous', nodes: xs.map((x, i) => ({ id: i + 1, x, y: 0, z: 0 })),
      elements: [1, 2, 3, 4].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
      materials: [material], sections: [section(1, IPE300.I, IPE300.A)],
      supports: [{ id: 1, nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true } }, ...[2, 3, 5].map((n, k) => ({ id: k + 2, nodeId: n, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: true } }))],
      loads: [udl(1, -18), udl(2, -18), { type: 'nodal3d', data: { nodeId: 4, fz: -40, caseId: 1 } }],
    });
    await call('solve', { self_weight: false });
    const m = Object.fromEntries((await call('member_results', { members: [1, 2], case: 1 })).result.members.map((x: any) => [x.member, x]));
    const r = Object.fromEntries((await call('node_results', { nodes: [2, 3], case: 1 })).result.reactions.map((x: any) => [x.node, x]));
    expect(rel(bending(m[1].ends, 1), want.moment_at_B_kNm)).toBeLessThan(SAME);
    expect(rel(bending(m[2].ends, 1), want.moment_at_C_kNm)).toBeLessThan(SAME);
    expect(rel(r[2].fz_kN, want.reaction_B_kN)).toBeLessThan(SAME);
    expect(rel(r[3].fz_kN, want.reaction_C_kN)).toBeLessThan(SAME);
  });

  it('two-storey, two-bay frame under gravity and sway: base moment, roof sway and the middle ground column\'s axial force', async () => {
    const want = answers('two-storey-frame');
    const xs = [0, 5, 10], zs = [0, 3.5, 6.5];
    const id = (x: number, z: number) => zs.indexOf(z) * 3 + xs.indexOf(x) + 1;
    const nodes = zs.flatMap((z) => xs.map((x) => ({ id: id(x, z), x, y: 0, z })));
    const elements: any[] = [];
    for (const x of xs) for (let k = 0; k < 2; k++) elements.push({ id: elements.length + 1, type: 'frame', nodeI: id(x, zs[k]!), nodeJ: id(x, zs[k + 1]!), sectionId: 1, materialId: 1 });
    for (const z of zs.slice(1)) for (let k = 0; k < 2; k++) elements.push({ id: elements.length + 1, type: 'frame', nodeI: id(xs[k]!, z), nodeJ: id(xs[k + 1]!, z), sectionId: 2, materialId: 1 });
    const { call } = session();
    await call('create_model', {
      name: 'two storeys', nodes, elements, materials: [material], sections: [section(1, HEB200.I, HEB200.A), section(2, IPE300.I, IPE300.A)],
      supports: [...xs.map((x, k) => ({ id: k + 1, nodeId: id(x, 0), type: 'fixed3d' })), ...nodes.filter((n) => n.z > 0).map((n, k) => ({ id: 10 + k, nodeId: n.id, type: 'custom3d', dofRestraints: OUT_OF_PLANE }))],
      loads: [7, 8, 9, 10].map((e) => udl(e, -25)).concat([{ type: 'nodal3d', data: { nodeId: id(0, 3.5), fx: 20, caseId: 1 } } as any, { type: 'nodal3d', data: { nodeId: id(0, 6.5), fx: 15, caseId: 1 } } as any]),
    });
    await call('solve', { self_weight: false });
    const base = (await call('node_results', { nodes: [id(0, 0)], case: 1 })).result.reactions[0];
    const sway = (await call('node_results', { nodes: [id(0, 6.5)], case: 1 })).result.displacements[0];
    const col = (await call('member_results', { members: [3], case: 1 })).result.members[0];
    expect(rel(Math.hypot(base.mx_kNm, base.my_kNm), want.left_base_moment_kNm)).toBeLessThan(SAME);
    expect(rel(Math.abs(sway.ux_mm), want.roof_sway_mm)).toBeLessThan(SAME);
    expect(rel(Math.abs(col.ends.N_kN[0]), want.middle_ground_column_axial_kN)).toBeLessThan(SAME);
  });

  it('Pratt truss of six panels: mid bottom chord and first diagonal, tension positive', async () => {
    const want = answers('pratt-truss');
    const bot = (k: number) => k + 1, top = (k: number) => k + 8;
    const nodes = Array.from({ length: 7 }, (_, k) => [{ id: bot(k), x: 3 * k, y: 0, z: 0 }, { id: top(k), x: 3 * k, y: 0, z: 2.5 }]).flat();
    const elements: any[] = [];
    const bar = (i: number, j: number) => elements.push({ id: elements.length + 1, type: 'truss', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 });
    for (let k = 0; k < 6; k++) { bar(bot(k), bot(k + 1)); bar(top(k), top(k + 1)); }
    for (let k = 0; k <= 6; k++) bar(bot(k), top(k));
    for (let k = 0; k < 3; k++) bar(top(k), bot(k + 1));
    for (let k = 3; k < 6; k++) bar(bot(k), top(k + 1));
    const { call } = session();
    await call('create_model', {
      name: 'pratt', nodes, elements, materials: [material], sections: [{ id: 1, name: 'bar', a: 20e-4, iy: 1e-6, iz: 1e-6, j: 1e-6 }],
      supports: [{ id: 1, nodeId: bot(0), type: 'pinned3d' }, { id: 2, nodeId: bot(6), type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } }, ...nodes.filter((n) => n.id !== bot(0) && n.id !== bot(6)).map((n, k) => ({ id: 3 + k, nodeId: n.id, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: false, rx: false, ry: false, rz: false } }))],
      loads: [1, 2, 3, 4, 5].map((k) => ({ type: 'nodal3d', data: { nodeId: bot(k), fz: -30, caseId: 1 } })),
    });
    await call('solve', { self_weight: false });
    const m = Object.fromEntries((await call('member_results', { members: [5, 20], case: 1 })).result.members.map((x: any) => [x.member, x]));
    expect(rel(m[5].ends.N_kN[0], want.mid_bottom_chord_kN)).toBeLessThan(SAME);
    expect(rel(m[20].ends.N_kN[0], want.end_diagonal_kN)).toBeLessThan(SAME);
  });

  it('gable frame with loads per metre of rafter: thrust, eaves moment and base moment', async () => {
    const want = answers('gable-frame');
    const pts = [[1, 0, 0], [2, 0, 5], [3, 10, 7], [4, 20, 5], [5, 20, 0]];
    const { call } = session();
    await call('create_model', {
      name: 'gable', nodes: pts.map(([id, x, z]) => ({ id, x, y: 0, z })),
      elements: [[1, 1, 2, 1], [2, 2, 3, 2], [3, 3, 4, 2], [4, 4, 5, 1]].map(([id, i, j, s]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: s, materialId: 1 })),
      materials: [material], sections: [section(1, HEB300.I, HEB300.A), section(2, IPE300.I, IPE300.A)],
      supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 5, type: 'fixed3d' }, ...[2, 3, 4].map((n, k) => ({ id: 3 + k, nodeId: n, type: 'custom3d', dofRestraints: OUT_OF_PLANE }))],
      loads: [udl(2, -8), udl(3, -8)],
    });
    await call('solve', { self_weight: false });
    const base = (await call('node_results', { nodes: [1], case: 1 })).result.reactions[0];
    const col = (await call('member_results', { members: [1], case: 1 })).result.members[0];
    expect(rel(Math.abs(base.fx_kN), want.base_horizontal_reaction_kN)).toBeLessThan(SAME);
    expect(rel(bending(col.ends, 1), want.eaves_moment_kNm)).toBeLessThan(SAME);
    expect(rel(Math.hypot(base.mx_kNm, base.my_kNm), want.base_moment_kNm)).toBeLessThan(SAME);
  });
});
