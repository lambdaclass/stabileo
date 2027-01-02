/** What only PRO's solve reads (stated self-weight, rigid diaphragms, connectors), judged by its results. */
import { describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { resultsStore } from '../../store/results.svelte';
import { serializeProject } from '../../store/file';
import { runGlobalSolve } from '../../engine/live-calc';
import { openLink, session, STEEL } from './helpers';

const H = 3;
/** One storey, four corners, the frame at y = 0 stiffer than the one at y = 6. */
const storey = {
  name: 'storey',
  nodes: [0, 1].flatMap((k) => [[0, 0], [5, 0], [5, 6], [0, 6]].map(([x, y], i) => ({ id: 4 * k + i + 1, x, y, z: k * H }))),
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 300' }, { id: 2, name: 'HEB 160' }, { id: 3, name: 'IPE 200' }],
  elements: [
    ...[1, 2, 3, 4].map((i) => ({ id: i, type: 'frame', nodeI: i, nodeJ: i + 4, materialId: 1, sectionId: i <= 2 ? 1 : 2 })),
    ...[[5, 6], [6, 7], [7, 8], [8, 5]].map(([a, b], k) => ({ id: 5 + k, type: 'frame', nodeI: a, nodeJ: b, materialId: 1, sectionId: 3 })),
  ],
  supports: [1, 2, 3, 4].map((nodeId) => ({ nodeId, type: 'fixed3d' })),
  load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'W', type: 'W' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 5, fx: 30, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 2 } }, { type: 'nodal3d', data: { nodeId: 7, fx: 0, fy: 0, fz: -40, mx: 0, my: 0, mz: 0, caseId: 1 } }],
};
const at = (r: any, n: number) => r.result.displacements.find((d: any) => d.node === n);

describe('rigid diaphragms', () => {
  it('move the floor as one plate, certified, with the same results as the app in PRO', async () => {
    const s = session();
    await s.call('create_model', storey);
    const loose = await s.call('node_results', { nodes: [5, 6, 7, 8], case: 'W' });
    expect(Math.abs(at(loose, 5).ux_mm - at(loose, 6).ux_mm)).toBeGreaterThan(1e-3);
    const edited = await s.call('set_project_rules', { add_diaphragms: [{ z: H }] });
    expect(edited.summary.rigid_diaphragms).toEqual([{ z_m: H, nodes: 4 }]);
    const floor = await s.call('node_results', { nodes: [5, 6, 7, 8], case: 'W' });
    const [a, b, c, d] = [5, 6, 7, 8].map((n) => at(floor, n));
    expect(a.ux_mm).toBeCloseTo(b.ux_mm, 9);
    expect(c.ux_mm).toBeCloseTo(d.ux_mm, 9);
    expect(a.uy_mm).toBeCloseTo(d.uy_mm, 9);
    expect(a.rz_mrad).toBeCloseTo(c.rz_mrad, 9);
    expect(c.ux_mm - a.ux_mm).toBeCloseTo(-a.rz_mrad * 6, 4);
    expect(floor.differs_from_project).toBeUndefined();
    const reactions = (resultsStore.perCase3D.get(2) as any).reactions as Array<{ fx: number; fy: number }>;
    expect(reactions.reduce((q, r) => q + r.fx, 0)).toBeCloseTo(-30, 10);
    expect(reactions.reduce((q, r) => q + r.fy, 0)).toBeCloseTo(0, 10);
    await s.call('set_combinations', { combinations: [{ name: 'W', factors: { W: 1 } }] });
    const pro = modelStore.solveCombinations3D(false, false, true) as any;
    const mine = pro.perCase.get(2).displacements.find((q: any) => q.nodeId === 5);
    expect(a.ux_mm / (mine.ux * 1000)).toBeCloseTo(1, 5);
  });

  it('refuses a supported, sloped, repeated or empty floor, and undo takes it off', async () => {
    const s = session();
    await s.call('create_model', storey);
    expect(await s.refusal('set_project_rules', { add_diaphragms: [{ z: 0 }] })).toMatch(/have a support/);
    expect(await s.refusal('set_project_rules', { add_diaphragms: [{ nodes: [5, 6, 1] }] })).toMatch(/not all at one level/);
    expect(await s.refusal('set_project_rules', { add_diaphragms: [{ z: 9 }] })).toMatch(/levels are 0, 3 m/);
    expect(await s.refusal('set_project_rules', { add_diaphragms: [{ z: H }, { nodes: [5, 6] }] })).toMatch(/already in a diaphragm/);
    await s.call('set_project_rules', { add_diaphragms: [{ z: H }] });
    await s.call('undo', {});
    expect(uiStore.analysisMode).toBe('3d');
    expect((await s.call('get_model', {})).summary.rigid_diaphragms).toBeUndefined();
  });

  it('buckling, second order and modes take the floor as rigid', async () => {
    const s = session();
    const load = { ...storey, loads: [5, 6, 7, 8].map((nodeId) => ({ type: 'nodal3d', data: { nodeId, fx: nodeId === 5 ? 10 : 0, fy: 0, fz: -300, mx: 0, my: 0, mz: 0, caseId: 1 } })) };
    await s.call('create_model', load);
    const free = { b: await s.call('buckling', { case: 'D', modes: 1 }), p: await s.call('pdelta', { case: 'D' }), m: await s.call('modal', { modes: 3 }), all: await s.call('modal', { modes: 3, until_mass: true }) };
    await s.call('set_project_rules', { add_diaphragms: [{ z: H }] });
    const rigid = { b: await s.call('buckling', { case: 'D', modes: 1 }), p: await s.call('pdelta', { case: 'D' }), m: await s.call('modal', { modes: 3 }), all: await s.call('modal', { modes: 3, until_mass: true }) };
    expect(rigid.b.load_factors[0]).toBeGreaterThan(free.b.load_factors[0] * 1.02);
    expect(rigid.b.verification.status).toBe('certified');
    expect(rigid.m.first_global_mode.x.frequency_hz).toBeGreaterThan(free.m.first_global_mode.x.frequency_hz * 1.2);
    expect(rigid.m.total_mass_t).toBe(free.m.total_mass_t);
    for (const d of ['x', 'y'] as const) {
      expect(Math.abs(rigid.all.mass_captured[d] - free.all.mass_captured[d])).toBeLessThan(0.01);
    }
    expect(rigid.p.converged).toBe(true);
    expect(rigid.p.verification).toMatchObject({ status: 'not_certified', reason: 'unsupported: constraints' });
    const linear = await s.call('node_results', { nodes: [rigid.p.largest_displacement.node], case: 'D' });
    expect(rigid.p.largest_displacement.linear.ux_mm).toBeCloseTo(linear.result.displacements[0].ux_mm, 5);
  });

  it('are not explained by the step by step nor written for OpenSees, and a bundle repeats them', async () => {
    const s = session();
    await s.call('create_model', storey);
    await s.call('set_project_rules', { add_diaphragms: [{ z: H }] });
    expect(await s.refusal('explain_stiffness_method', { case: 'W' })).toMatch(/rigid diaphragms, other constraints or connectors/);
    const text = serializeProject();
    const again = await s.call('import_model', { text });
    expect(again.analysable).toBe('yes, as the project');
    expect(again.summary.rigid_diaphragms).toEqual([{ z_m: H, nodes: 4 }]);
    const [a, b] = (await s.call('node_results', { nodes: [5, 6], case: 'W' })).result.displacements;
    expect(a.ux_mm).toBeCloseTo(b.ux_mm, 9);
  });
});

describe('self-weight stated by the model', () => {
  it('goes in the cases it states, with its factor and members, and the answers say so', async () => {
    const s = session();
    await s.call('create_model', storey);
    const plain = await s.call('solve', {});
    const fz = (r: any, name: string) => r.cases.find((c: any) => c.name === name).reactions_sum_kN.fz;
    const weight = fz(plain, 'D') - 40;
    expect(weight).toBeGreaterThan(1);
    await s.call('set_project_rules', { self_weight: [{ case: 'D', factor: 1.1 }, { case: 'W', factor: 0.5, members: [1, 2, 3, 4, 5, 6, 7, 8] }] });
    const stated = await s.call('solve', {});
    expect(fz(stated, 'D')).toBeCloseTo(40 + 1.1 * weight, 4);
    expect(fz(stated, 'W')).toBeCloseTo(0.5 * weight, 4);
    expect(stated.self_weight.rule).toContain('case 1: 1.1 × weight of the whole structure, down');
    expect(await s.refusal('solve', { self_weight: false })).toMatch(/states its own self-weight/);
    await s.call('set_project_rules', { self_weight: [] });
    expect(fz(await s.call('solve', {}), 'D')).toBeCloseTo(40, 6);
    await s.call('undo', {});
    await s.call('undo', {});
    expect(fz(await s.call('solve', {}), 'D')).toBeCloseTo(40 + weight, 6);
  });

  it('refuses the same weight counted twice', async () => {
    const s = session();
    await s.call('create_model', storey);
    expect(await s.refusal('set_project_rules', { self_weight: [{ case: 'D' }, { case: 'D', members: [1] }] })).toMatch(/count twice/);
  });
});

describe('connectors', () => {
  it('carry load with their own stiffness', async () => {
    const s = session();
    const twins = (n: number) => ({
      name: 'twins', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 2, y: 0, z: 0 }, { id: 4, x: 2, y: 0, z: 4 }].slice(0, 2 * n),
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }, { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, materialId: 1, sectionId: 1 }].slice(0, n),
      supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 3, type: 'fixed3d' }].slice(0, n), load_cases: [{ id: 1, name: 'W', type: 'W' }],
      loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 10, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } }],
    });
    await s.call('create_model', twins(1));
    const alone = (await s.call('node_results', { nodes: [2], case: 'W' })).result.displacements[0].ux_mm;
    await s.call('create_model', twins(2));
    const k = 10 / (alone / 1000), kc = 2 * k;
    modelStore.model.connectors = new Map([[1, { id: 1, nodeI: 2, nodeJ: 4, kAxial: kc }]]) as never;
    const m = await s.call('import_model', { text: serializeProject() });
    expect(m.summary.connectors).toBe(1);
    const both = (await s.call('node_results', { nodes: [2, 4], case: 'W' })).result.displacements;
    const force = 10 / (1 + (k + kc) / kc);
    expect(both[1].ux_mm).toBeCloseTo((1000 * force) / k, 3);
    expect(both[0].ux_mm).toBeCloseTo((1000 * (10 - force)) / k, 3);
  });
});

describe('response-spectrum cases', () => {
  const Sa = 3, MASS = 10;
  async function column(source: object, edit: () => void = () => {}) {
    const s = session();
    await s.call('create_model', {
      name: 'c', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }], materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], supports: [{ nodeId: 1, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'EX', type: 'E' }],
      loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 0, fy: 0, fz: -100, mx: 0, my: 0, mz: 0, caseId: 1 } }],
      combinations: [{ name: 'S', factors: { 1: 1, 2: 1 } }, { name: 'U', factors: { 1: 1.4 } }],
    });
    modelStore.model.dynamics = { spectra: [{ id: 1, name: 'flat', points: [[0, Sa], [4, Sa]], ordinate: 'Sa', unit: 'm/s2', interpolation: 'linear' }] } as never;
    modelStore.updateLoadCaseFields(2, { spectral: { source, factors: { x: 1, y: 0, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 } as never });
    edit();
    uiStore.analysisMode = 'pro';
    return { s, text: serializeProject() };
  }
  const own = { kind: 'user', spectrumId: 1 };

  it('on a spectrum the project carries, give mass × acceleration at the base', async () => {
    const { s, text } = await column(own, () => { modelStore.model.massSource = { kind: 'custom', factors: [], points: [{ nodeId: 2, m: MASS }] } as never; });
    const m = await s.call('import_model', { text });
    expect(m.analysable).toBe('yes, as the project');
    const r = await s.call('solve', {});
    const ex = r.cases.find((c: any) => c.name === 'EX');
    expect(Math.abs(ex.reactions_sum_kN.fx) / (MASS * Sa)).toBeGreaterThan(0.99);
    expect(Math.abs(ex.reactions_sum_kN.fx) / (MASS * Sa)).toBeLessThan(1.03);
    expect(ex.verification.status).toBe('not_computed');
    expect(r.solve_notes ?? []).not.toContainEqual(expect.stringMatching(/loads on nodes/));
    const modal = await s.call('modal', {});
    const w = 2 * Math.PI * modal.first_global_mode.x.frequency_hz;
    expect(Math.abs(ex.largest_displacement.ux_mm) / (1000 * Sa / w ** 2)).toBeCloseTo(1, 1);
    const S = r.combinations.find((c: any) => c.name === 'S');
    expect(S.reactions_sum_kN.fx).toBeCloseTo(ex.reactions_sum_kN.fx, 4);
    expect(r.differs_from_project.differences[0]).toMatchObject({ feature: 'spectral_cases', kind: 'kept' });
    expect(await s.refusal('pdelta', { case: 'EX' })).toMatch(/not a static load state/);
  });

  it('say which loads on nodes are not mass, and modal takes masses at nodes', async () => {
    const { s, text } = await column(own, () => { modelStore.model.massSource = { kind: 'custom', factors: [{ caseId: 1, factor: 1 }] } as never; });
    await s.call('import_model', { text });
    const r = await s.call('solve', {});
    expect(r.solve_notes).toContainEqual(expect.stringMatching(/do not count 100 kN of loads on nodes as mass/));
    expect((await s.call('member_results', { members: [1], case: 'EX' })).solve_notes).toEqual(r.solve_notes);
    const bare = await s.call('modal', {});
    expect(bare.mass_left_out.nodal_loads_kN).toBe(100);
    const heavy = await s.call('modal', { node_masses: [{ node: 2, t: MASS }] });
    expect(heavy.total_mass_t - bare.total_mass_t).toBeCloseTo(MASS, 3);
    expect(heavy.first_global_mode.x.frequency_hz).toBeLessThan(bare.first_global_mode.x.frequency_hz / 5);
    expect(await s.refusal('modal', { node_masses: [{ node: 9, t: 1 }] })).toMatch(/no node 9/);
    expect(modelStore.model.massSource).toEqual({ kind: 'custom', factors: [{ caseId: 1, factor: 1 }] });
  });

  it('written by the assistant on the spectrum given give the same as the project, undo and all', async () => {
    const { s } = await column(own);
    await s.call('create_model', {
      name: 'c2', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }], materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], supports: [{ nodeId: 1, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'D', type: 'D' }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 0, fy: 0, fz: -100, mx: 0, my: 0, mz: 0, caseId: 1 } }],
    });
    const spectrum = [[4, Sa], [0, Sa]];
    const add = { spectral_cases: [{ case: 'EX', spectrum, unit: 'm/s2', directions: { x: 1 } }] };
    await s.call('set_project_rules', add);
    expect((await s.call('solve', {})).solve_notes).toContainEqual(expect.stringMatching(/states no mass source/));
    const e = await s.call('set_project_rules', { mass_source: { node_masses: [{ node: 2, t: MASS }] } });
    expect(e.summary.mass_source).toEqual({ kind: 'custom', cases: {}, nodes_with_mass: 1 });
    expect(e.summary.spectral_cases[0]).toMatchObject({ name: 'EX', directions: { x: 1, y: 0, z: 0 }, rule: 'cqc', scale: 1 });
    const base = async () => Math.abs((await s.call('solve', {})).cases.find((c: any) => c.name === 'EX').reactions_sum_kN.fx);
    const one = await base();
    expect(one / (MASS * Sa)).toBeCloseTo(1, 1);
    await s.call('set_project_rules', { spectral_cases: [{ case: 'EX', spectrum, unit: 'm/s2', directions: { x: 1 }, scale: 0.25 }] });
    expect(await base()).toBeCloseTo(one / 4, 3);
    await s.call('undo', {});
    expect(await base()).toBeCloseTo(one, 9);
    await s.call('set_project_rules', { mass_source: {} });
    expect(await base()).toBeLessThan(one / 20);
  });

  it('refuse a case with loads, a bad table, and mass on no node', async () => {
    const { s } = await column(own);
    await s.call('create_model', storey);
    const bad = (c: object) => s.refusal('set_project_rules', { spectral_cases: [{ case: 'EX', spectrum: [[0, 1], [1, 1]], unit: 'g', directions: { x: 1 }, ...c }] });
    expect(await bad({ case: 'W' })).toMatch(/carries loads/);
    expect(await bad({ spectrum: [[0, 1], [0, 2]] })).toMatch(/written twice/);
    expect(await bad({ spectrum: [[0, 1], [1, -2]] })).toMatch(/cannot be negative/);
    expect(await bad({ directions: {} })).toMatch(/at least one direction/);
    expect(await bad({ damping: 5 })).toMatch(/ratio between 0 and 1/);
    expect(await s.refusal('set_project_rules', { mass_source: { node_masses: [{ node: 77, t: 1 }] } })).toMatch(/no node 77/);
    expect((await s.call('get_model', {})).summary.spectral_cases).toBeUndefined();
  });

  it('on the spectrum of a code are not computed: accepted first, then left out by name', async () => {
    const { s, text } = await column({ kind: 'code' });
    expect((await s.call('import_model', { text })).analysable).toMatch(/^not yet/);
    expect(await s.refusal('solve', {})).toMatch(/spectrum of a seismic code/);
    await s.call('import_model', { text, accept_simplifications: true });
    const r = await s.call('solve', {});
    expect(r.cases.map((c: any) => c.name)).toEqual(['D']);
    expect(r.combinations.map((c: any) => c.name)).toEqual(['U']);
    expect(await s.refusal('member_results', { members: [1], combination: 'S' })).toMatch(/takes a response-spectrum case, which is not computed here/);
  });
});

describe('a project saved in PRO and one saved in Basic', () => {
  it('states its self-weight only when saved in PRO', async () => {
    const s = session();
    await s.call('create_model', storey);
    const fz = async () => (await s.call('solve', {})).cases.find((c: any) => c.name === 'D').reactions_sum_kN.fz;
    const basic = await fz();
    modelStore.model.analysis = { selfWeight: [{ caseId: 1, direction: 'Z', factor: -2 }] } as never;
    uiStore.analysisMode = '3d';
    const saved3d = serializeProject();
    uiStore.analysisMode = 'pro';
    const savedPro = serializeProject();
    await s.call('import_model', { text: saved3d });
    expect(await fz()).toBeCloseTo(basic, 6);
    await s.call('import_model', { text: savedPro });
    expect(await fz()).toBeCloseTo(40 + 2 * (basic - 40), 3);
  });
});

describe('the engineer sees the same numbers', () => {
  const values = () => new Map<string, number>([...resultsStore.perCase3D].flatMap(([id, r]) => (r as any).displacements.flatMap((d: any) => ['ux', 'uy', 'uz', 'rx', 'ry', 'rz'].map((k) => [`${id}:${d.nodeId}:${k}`, d[k] as number] as const))));
  const spectrum = [[0, 2], [0.5, 4], [4, 1]];

  it.each<[string, Record<string, unknown>]>([
    ['rigid floor and stated self-weight', { add_diaphragms: [{ z: H }], self_weight: [{ case: 'D', factor: 1.1 }] }],
    ['response spectrum and masses at nodes', { mass_source: { cases: { D: 1 }, node_masses: [5, 6, 7, 8].map((node) => ({ node, t: 3 })) }, spectral_cases: [{ case: 'EX', spectrum, unit: 'm/s2', directions: { x: 1, y: 0.3 } }] }],
  ])('opening the link and pressing Solve: %s', async (_name, rules) => {
    const s = session();
    await s.call('create_model', storey);
    await s.call('set_project_rules', rules);
    await s.call('set_combinations', { combinations: [{ name: 'S', factors: { D: 1.2, W: 1 } }] });
    const { url } = await s.call('open_in_stabileo', {});
    await s.call('solve', {});
    const mine = values();
    expect(mine.size).toBeGreaterThan(90);
    modelStore.clear();
    await openLink(url);
    expect(uiStore.analysisMode).toBe('pro');
    uiStore.loadCasesEnabled = true;
    expect((await runGlobalSolve()).ok).toBe(true);
    const theirs = values();
    expect(theirs.size).toBe(mine.size);
    const scale = Math.max(...[...mine.values()].map(Math.abs));
    for (const [k, v] of mine) expect(Math.abs(theirs.get(k)! - v) / scale, k).toBeLessThan(1e-9);
  });
});
