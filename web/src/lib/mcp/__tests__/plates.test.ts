import { describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { resultsStore } from '../../store/results.svelte';
import { inflateRawSync } from 'node:zlib';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openLink, session } from './helpers';

const CONCRETE = { id: 1, name: 'C30', e: 30000, nu: 0.2, rho: 0 };
const rect = (a: number, b: number, z = 0) => [[0, 0], [a, 0], [a, b], [0, b]].map(([x, y]) => ({ x: x!, y: y!, z }));
const slab = (extra: Record<string, unknown> = {}) => ({ corners: rect(4, 4, 3), thickness_m: 0.15, name: 'S', ...extra });
const near = (value: number, exact: number, by: number) => expect(Math.abs(value / exact - 1)).toBeLessThan(by);
const D = (30e6 * 0.15 ** 3) / 12 / (1 - 0.2 ** 2);

async function plate(p: Record<string, unknown>, loads: Array<Record<string, unknown>> = [{ q: 10 }], material: Record<string, unknown> = CONCRETE) {
  const s = session();
  await s.call('create_model', { nodes: [], materials: [material], supports: [], load_cases: [{ id: 1, name: 'Dead', type: 'D' }], plates: [p], plate_loads: loads });
  return s;
}

it('a simply supported square slab gives Navier\'s deflection and moments, sagging positive, and its reactions carry the load', async () => {
  const { call } = await plate(slab({ mesh_m: 0.25, hold: [{ type: 'pinned' }] }));
  const r = await call('plate_results', {});
  const e = r.plates[0].extremes;
  near(e.w_mm.min.value, (-0.00406 * 10 * 4 ** 4 / D) * 1000, 0.03);
  near(e.m_uu_kNm_per_m.max.value, 0.0442 * 160, 0.02);
  near(e.m_vv_kNm_per_m.max.value, 0.0442 * 160, 0.02);
  expect(e.m_uu_kNm_per_m.max.certified_within).toBeLessThan(1e-3);
  expect(e.w_mm.min.certified_within).toBeLessThan(1e-3);
  expect(r.plates[0].zero_everywhere).toEqual(['n_uu', 'n_vv', 'n_uv']);
  const s = await call('solve', {});
  near(s.cases[0].reactions_sum_kN.fz, 160, 1e-6);
});

it('a clamped slab hogs at its edges and sags at its centre', async () => {
  const { call } = await plate(slab({ mesh_m: 0.2, hold: [{ type: 'fixed' }] }));
  const r = await call('plate_results', { line: { from: { x: 0, y: 2, z: 3 }, to: { x: 4, y: 2, z: 3 }, quantity: 'm_uu', points: 41 } });
  near(r.plates[0].extremes.m_uu_kNm_per_m.max.value, 0.0231 * 160 * (1.2 / 1.3), 0.05);
  near(r.plates[0].extremes.w_mm.min.value, (-0.00126 * 10 * 4 ** 4 / D) * 1000, 0.04);
  expect(r.plates[0].extremes.m_uu_kNm_per_m.min.value).toBeLessThan(-0.0513 * 160 * 0.8);
  expect(r.line.values[0].value).toBeLessThan(0);
  expect(r.line.values[20].value).toBeGreaterThan(0);
});

it('a cantilever strip has its tension on top, and its moment by hand', async () => {
  const { call } = await plate({ corners: rect(3, 1), thickness_m: 0.2, name: 'S', mesh_m: 0.1, hold: [{ sides: [4], type: 'fixed' }] }, [{ q: 5 }], { ...CONCRETE, nu: 0 });
  const p = (await call('plate_results', {})).plates[0];
  near(p.extremes.m_uu_kNm_per_m.min.value, -5 * 2.95 ** 2 / 2, 0.01);
  near(p.extremes.w_mm.min.value, -(5 * 81) / (8 * 30e6 * (0.2 ** 3 / 12)) * 1000, 0.01);
  near(p.extremes.q_u_kN_per_m.max.value === 0 ? 0 : Math.max(Math.abs(p.extremes.q_u_kN_per_m.max.value), Math.abs(p.extremes.q_u_kN_per_m.min.value)), 5 * 2.95, 0.02);
});

it('the plate\'s axes do not depend on the order its corners were given in beyond their first side', async () => {
  const one = await plate(slab({ hold: [{ type: 'pinned' }] }));
  const two = await plate(slab({ corners: rect(4, 4, 3).reverse(), hold: [{ type: 'pinned' }] }));
  const [a, b] = [(await one.call('plate_results', {})).plates[0], (await two.call('plate_results', {})).plates[0]];
  expect(b.axes.n).toEqual([0, 0, 1]);
  near(b.extremes.m_uu_kNm_per_m.max.value, a.extremes.m_uu_kNm_per_m.max.value, 1e-6);
  near(b.extremes.w_mm.min.value, a.extremes.w_mm.min.value, 1e-6);
});

it('a shear wall under a horizontal pressure of its top edge\'s beam carries shear and overturning to its base', async () => {
  const corners = [{ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, { x: 3, y: 0, z: 6 }, { x: 0, y: 0, z: 6 }];
  const { call } = await plate({ corners, thickness_m: 0.2, name: 'W', hold: [{ sides: [1], type: 'fixed' }] }, [{ q: 10, direction: '+x' }]);
  const g = await call('get_model', {});
  expect(g.summary.plates[0]).toMatchObject({ name: 'W', kind: 'wall', area_m2: 18, loads: [{ case: 1, q_kN_m2: 10, direction: '+x' }] });
  const s = await call('solve', {});
  near(s.cases[0].reactions_sum_kN.fx, -180, 1e-6);
  const p = (await call('plate_results', {})).plates[0];
  expect(p.extremes.n_vv_kN_per_m.max.value).toBeGreaterThan(100);
  near(p.extremes.n_vv_kN_per_m.max.value, -p.extremes.n_vv_kN_per_m.min.value, 0.02);
});

it('a slab on soil settles q / ks', async () => {
  const { call } = await plate(slab({ soil: { ks: 20000 } }));
  const p = (await call('plate_results', {})).plates[0];
  near(p.extremes.w_mm.min.value, -(10 / 20000) * 1000, 1e-4);
  near(p.extremes.w_mm.max.value, -(10 / 20000) * 1000, 1e-4);
});

it('an opening takes its load away, and a finer mesh keeps the load', async () => {
  const { call } = await plate(slab({ hold: [{ type: 'pinned' }], openings: [{ corners: [{ x: 1, y: 1, z: 3 }, { x: 2, y: 1, z: 3 }, { x: 2, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }] }] }));
  near((await call('solve', {})).cases[0].reactions_sum_kN.fz, 150, 1e-6);
  const e = await call('edit_plates', { set: [{ plate: 'S', mesh_m: '20 cm' }] });
  expect(e.plates_meshed).toBe(1);
  near((await call('solve', {})).cases[0].reactions_sum_kN.fz, 150, 1e-6);
});

const FRAME = {
  nodes: [[0, 0, 0], [6, 0, 0], [6, 5, 0], [0, 5, 0], [0, 0, 3], [6, 0, 3], [6, 5, 3], [0, 5, 3]].map(([x, y, z], i) => ({ id: i + 1, x, y, z })),
  materials: [{ ...CONCRETE, rho: 25 }],
  sections: [{ id: 1, name: 'C', shape: 'rectangle', b: 0.4, h: 0.4 }, { id: 2, name: 'B', shape: 'rectangle', b: 0.3, h: 0.5 }],
  elements: [
    ...[1, 2, 3, 4].map((i) => ({ id: i, type: 'frame', nodeI: i, nodeJ: i + 4, sectionId: 1, materialId: 1 })),
    ...[[5, 6], [6, 7], [7, 8], [8, 5]].map(([i, j], k) => ({ id: 5 + k, type: 'frame', nodeI: i, nodeJ: j, sectionId: 2, materialId: 1 })),
  ],
  load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }],
  supports: [1, 2, 3, 4].map((n, i) => ({ id: i + 1, nodeId: n, type: 'fixed3d' })),
};

async function flat() {
  const s = session();
  await s.call('create_model', FRAME);
  const edit = await s.call('edit_plates', { add: [{ nodes: [5, 6, 7, 8], thickness_m: 0.18 }], add_loads: [{ q: '2 kPa', case: 'L' }] });
  await s.call('set_combinations', { combinations: [{ name: 'ULS', factors: { D: 1.2, L: 1.6 } }, { name: 'SLS', factors: { D: 1, L: 1 } }] });
  return { ...s, edit };
}

it('a slab on a frame cuts its beams, says into which members, and its weight and load reach the columns', async () => {
  const { call, edit } = await flat();
  expect(edit.changed[0]).toContain('"L1" added');
  const cut = edit.members_cut_by_mesh as Array<{ member: number; into: number[] }>;
  expect(cut.map((c) => c.member)).toEqual([5, 6, 7, 8]);
  for (const c of cut) {
    const pieces = c.into.map((id) => modelStore.getElementLength(id));
    near(pieces.reduce((a, b) => a + b, 0), c.member % 2 ? 6 : 5, 1e-9);
  }
  const weight = (4 * 3 * 0.16 + 22 * 0.15 + 30 * 0.18) * 25;
  near(edit.summary.weight_kg, (weight / 9.80665) * 1000, 1e-3);
  const s = await call('solve', {});
  near(s.combinations.find((c: any) => c.name === 'ULS').reactions_sum_kN.fz, 1.2 * weight + 1.6 * 60, 1e-6);
});

it('cases and combinations carry the engine\'s certificate, the plates\' forces included', async () => {
  const { call } = await flat();
  const s = await call('solve', {});
  for (const x of [...s.cases, ...s.combinations]) expect(x.verification.status, x.name).toBe('certified');
  const one = (await call('plate_results', { case: 'L' })).plates[0], uls = (await call('plate_results', { combination: 'ULS' })).plates[0];
  for (const p of [one, uls]) for (const x of Object.values(p.extremes) as any[]) expect(x.max.certified_within).toBeGreaterThan(0);
  expect(uls.extremes.m_uu_kNm_per_m.max.certified_within).toBeLessThan(1e-3);
  const env = await call('plate_results', { envelope: true });
  expect(env.envelope_of).toEqual(['ULS', 'SLS']);
  expect(env.plates[0].extremes.m_uu_kNm_per_m.max).toMatchObject({ value: uls.extremes.m_uu_kNm_per_m.max.value, result: 'ULS' });
});

it('the solve finds the plates meshed as they are kept, and the app\'s Solve of the shared link gives the same', async () => {
  const { call, ws } = await flat();
  const kept = JSON.parse(JSON.stringify(ws.use().snapshot));
  await call('solve', {});
  const now = JSON.parse(JSON.stringify(modelStore.snapshot()));
  delete kept.solvedWith; delete now.solvedWith;
  expect(now).toEqual(kept);
  const mine = resultsStore.perCombo3D.get(1)!.quadStresses!.map((q) => q.mx);
  const { url } = await call('open_in_stabileo', {});
  modelStore.clear();
  await openLink(url);
  expect((await runGlobalSolve()).ok).toBe(true);
  expect(resultsStore.perCombo3D.get(1)!.quadStresses!.map((q) => q.mx)).toEqual(mine);
});

it('loads taken off a plate stay off, by plate, by case and by undo', async () => {
  const { call, refusal } = await flat();
  const loads = () => modelStore.loads.filter((l) => l.type === 'surface3d').length;
  expect(loads()).toBeGreaterThan(0);
  const id = modelStore.loads.find((l) => l.type === 'surface3d')!.data.id;
  expect(await refusal('edit_model', { remove_loads: [id] })).toContain('edit_plates');
  await call('edit_model', { clear_loads: ['L'] });
  expect(loads()).toBe(0);
  await call('undo', {});
  expect(loads()).toBeGreaterThan(0);
  await call('edit_plates', { remove_loads: [{ plate: 'L1' }] });
  await call('solve', {});
  expect(loads()).toBe(0);
});

it('a plate removed takes its mesh and its load with it', async () => {
  const { call } = await flat();
  const e = await call('edit_plates', { remove: ['L1'] });
  expect(e.summary.plates).toBeUndefined();
  expect(modelStore.quads.size + modelStore.plates.size).toBe(0);
  expect(modelStore.loads.filter((l) => l.type === 'surface3d')).toEqual([]);
});

it('the mesh error falls as the mesh is refined, and is said apart from the certificate', async () => {
  const { call } = await plate(slab({ mesh_m: 1, hold: [{ type: 'pinned' }] }));
  const coarse = (await call('plate_results', { mesh_error: true })).mesh_error;
  await call('edit_plates', { set: [{ plate: 'S', mesh_m: 0.25 }] });
  const fine = (await call('plate_results', { mesh_error: true })).mesh_error;
  expect(coarse).toMatchObject({ status: 'estimated' });
  expect(fine.percent).toBeLessThan(coarse.percent / 2);
  expect(fine.reading).toContain('not a bound');
});

it('modal, buckling and P-Delta take the plates', async () => {
  const { call } = await plate(slab({ mesh_m: 0.25, hold: [{ type: 'pinned' }] }), [{ q: 10 }], { ...CONCRETE, rho: 25 });
  const omega = 2 * Math.PI ** 2 / 16 * Math.sqrt(D / ((25 * 0.15 + 10) / 9.80665));
  const m = await call('modal', {});
  near(m.global_modes[0].frequency_hz, omega / (2 * Math.PI), 0.02);
  const wall = await plate({ corners: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 0, z: 4 }, { x: 0, y: 0, z: 4 }], thickness_m: 0.1, name: 'W', mesh_m: 0.25, hold: [{ sides: [1], type: 'fixed' }] }, [{ q: 25 }], { ...CONCRETE, nu: 0 });
  const b = await wall.call('buckling', { case: 'D' });
  near(b.load_factors[0], (7.837 * 30e6 * (0.1 ** 3 / 12)) / 16 / 100, 0.03);
  const p = await wall.call('pdelta', { case: 'D' });
  expect(p).toMatchObject({ converged: true, stable: true });
});

it('refuses what makes no plate, saying what is wrong, and leaves the model as it was', async () => {
  const { call, refusal } = await plate(slab({ hold: [{ type: 'pinned' }] }));
  const before = await call('get_model', {});
  const add = (p: Record<string, unknown>) => refusal('edit_plates', { add: [{ thickness_m: 0.2, ...p }] });
  expect(await add({ corners: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0.5 }, { x: 0, y: 1, z: 0 }] })).toContain('one plane');
  expect(await add({ corners: [{ x: 9, y: 0, z: 0 }, { x: 10, y: 1, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 9, y: 1, z: 0 }] })).toContain('crosses itself');
  expect(await add({ corners: rect(2, 2, 9), thickness_m: 200 })).toContain('200 mm');
  expect(await add({ corners: rect(2, 2, 9), hold: [{ sides: [5], type: 'fixed' }] })).toContain('sides 1 to 4');
  expect(await add({ corners: rect(2, 2, 9), nodes: [1, 2, 3] })).toContain('one of the two');
  expect(await refusal('edit_plates', { set: [{ plate: 'nope', mesh_m: 1 }] })).toContain('"S"');
  expect(await refusal('edit_plates', { add_loads: [{ q: -3, plates: ['S'] }] })).toContain('above zero');
  expect(await refusal('edit_plates', { set: [{ plate: 'S', mesh_m: 0.01 }] })).toMatch(/mesh|malla/i);
  const after = await call('get_model', {});
  expect(after.provenance.model_sha256).toBe(before.provenance.model_sha256);
  expect(after.revision).toBe(before.revision);
});

const svgOf = (packed: string) => inflateRawSync(Buffer.from(packed.slice(2), 'base64')).toString('utf8');

it('the viewer gets the mesh, its movement and the map of the plates, in units of moment', async () => {
  const { call } = await flat();
  const v = (await call('solve', {})).view;
  expect(v.shells).toHaveLength(modelStore.quads.size + modelStore.plates.size);
  expect(v.kinds[0]).toBe('plates');
  const c = v.scopes.find((x: any) => x.name === 'ULS');
  expect(c.moves).toHaveLength(3 * v.shellNodes.length);
  const largest = Math.max(...v.shellNodes.map((_: number, k: number) => Math.hypot(c.moves[3 * k], c.moves[3 * k + 1], c.moves[3 * k + 2])));
  near(c.maxDisplacementMm, largest * 1000, 1e-3);
  expect(svgOf(c.figures.plates)).toContain('kN·m/m');
  const modes = (await call('buckling', { combination: 'ULS' })).view;
  expect(modes.modes.items[0].moves.some((x: number) => x !== 0)).toBe(true);
});

it('the figure tool draws the map asked for, and the report carries the plates', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stabileo-plates-'));
  process.env.STABILEO_MCP_DIR = dir;
  try {
    const { call, refusal } = await flat();
    const f = await call('figure', { content: 'plates', combination: 'ULS', plate_map: 'von_mises' });
    expect(readFileSync(join(dir, f.saved), 'utf8')).toContain('kN/m²');
    const r = await call('report', { file: 'plates.pdf' });
    expect(existsSync(join(dir, r.saved))).toBe(true);
    expect(r.bytes).toBeGreaterThan(20_000);
    await call('edit_plates', { remove: ['L1'] });
    expect(await refusal('figure', { content: 'plates', combination: 'ULS' })).toContain('no plates');
  } finally { rmSync(dir, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; }
});

it('get_model reads the plates and their loads as they were given, not the loads their mesh carries', async () => {
  const { call } = await flat();
  const p = await call('get_model', { part: 'plates' });
  expect(p.entries).toEqual([expect.objectContaining({ name: 'L1', kind: 'slab', corners: [5, 6, 7, 8], area_m2: 30, thickness_m: 0.18, loads: [{ case: 2, q_kN_m2: 2 }] })]);
  expect((await call('get_model', { part: 'loads' })).total).toBe(0);
});

it('a mesh that came with an imported model is made a plate, weighed, read and meshed again', async () => {
  const own = await plate(slab({ mesh_m: 0.5, hold: [{ type: 'pinned' }] }), [{ q: 10 }], { ...CONCRETE, rho: 25 });
  const read = (await own.call('plate_results', {})).plates[0];
  const dir = mkdtempSync(join(tmpdir(), 'stabileo-loose-'));
  process.env.STABILEO_MCP_DIR = dir;
  try {
    const { file } = { file: 'loose.s2k' };
    await own.call('export_model', { format: 'sap2000', file });
    const other = session();
    const got = await other.call('import_model', { file });
    expect(got.analysable).toMatch(/^yes/);
    expect(got.summary.plates[0]).toMatchObject({ elements: 64, area_m2: 16 });
    expect(got.summary.shells_in_no_plate).toBeUndefined();
    near(got.summary.weight_kg, (16 * 0.15 * 25 / 9.80665) * 1000, 1e-3);
    const p = (await other.call('plate_results', { case: '1' })).plates;
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ elements: 64, axes: { n: [0, 0, 1] } });
    near(p[0].extremes.m_uu_kNm_per_m.max.value, read.extremes.m_uu_kNm_per_m.max.value, 1e-3);
    near(p[0].extremes.w_mm.min.value, read.extremes.w_mm.min.value, 1e-3);
    const e = await other.call('edit_plates', { set: [{ plate: p[0].name, mesh_m: 0.25 }] });
    expect(e.summary.plates[0]).toMatchObject({ elements: 256, loads: [{ case: 1, q_kN_m2: 10 }] });
    near((await other.call('solve', {})).cases[0].reactions_sum_kN.fz, 160 + 16 * 0.15 * 25, 1e-6);
  } finally { rmSync(dir, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; }
});

it('create_model names the field a plate got wrong, and the step by step refuses plates', async () => {
  const s = session();
  expect(await s.refusal('create_model', { nodes: [], materials: [CONCRETE], supports: [], plates: [slab({ thicknes: 0.1 })] })).toContain('did you mean "thickness_m"');
  const { refusal } = await plate({ corners: rect(1, 1), thickness_m: 0.1, mesh_m: 1, hold: [{ sides: [1], type: 'fixed' }] });
  expect(await refusal('explain_stiffness_method', {})).toContain('plates');
});

it('soil that only pushes lets a loaded edge lift the other, and still carries the whole load', async () => {
  const strip = (uplift_free: boolean) => plate({ corners: rect(6, 1), thickness_m: 0.5, name: 'R', soil: { ks: 5000, uplift_free } }, [{ q: 1 }]);
  const push = async (uplift: boolean) => {
    const s = await strip(uplift);
    await s.call('edit_plates', { add: [{ corners: rect(1, 1).map((c) => ({ ...c, x: c.x + 6 })), thickness_m: 0.5, name: 'T' }], add_loads: [{ q: 10, plates: ['T'] }] });
    const solved = await s.call('solve', {});
    near(solved.cases[0].reactions_sum_kN.fz, 16, 1e-3);
    return (await s.call('plate_results', { plates: ['R'] })).plates[0].extremes.w_mm.max.value;
  };
  const [both, only] = [await push(false), await push(true)];
  expect(both).toBeGreaterThan(0);
  expect(only).toBeGreaterThan(both * 1.2);
});

describe('a STAAD.Pro model with elements', () => {
  const E = ['DEFINE MATERIAL START', 'ISOTROPIC CONC', 'E 3e+007', 'POISSON 0.2', 'DENSITY 0', 'END DEFINE MATERIAL'];

  it('a one-element wall beside a loaded slab is meshed to meet it, and the slab keeps its load', async () => {
    const { call } = session();
    const at = (i: number, j: number) => 1 + i + 9 * j;
    const joints: string[] = [], elements: string[] = [];
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) joints.push(`${at(i, j)} ${i / 2} 3 ${j / 2};`);
    joints.push('101 0 0 0;', '102 4 0 0;', '103 0 0 4;', '104 4 0 4;');
    let id = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) elements.push(`${++id} ${at(i, j)} ${at(i, j + 1)} ${at(i + 1, j + 1)} ${at(i + 1, j)};`);
    elements.push(`65 101 102 ${at(8, 0)} ${at(0, 0)};`, `66 103 104 ${at(8, 8)} ${at(0, 8)};`);
    const text = ['STAAD SPACE', 'UNIT METER KN', 'JOINT COORDINATES', ...joints, 'ELEMENT INCIDENCES SHELL', ...elements, 'ELEMENT PROPERTY', '1 TO 66 THICKNESS 0.15', ...E,
      'CONSTANTS', 'MATERIAL CONC ALL', 'SUPPORTS', '101 TO 104 FIXED', 'LOAD 1 LOADTYPE Live TITLE L', 'ELEMENT LOAD', '1 TO 64 PR -5', 'PERFORM ANALYSIS', 'FINISH'].join('\n');
    const m = await call('import_model', { text: text });
    const slab = m.summary.plates.find((p: { kind: string }) => p.kind === 'slab');
    expect(Math.abs(slab.loads[0].q_kN_m2)).toBe(5);
    expect(m.summary.shell_elements).toBeGreaterThan(66);
    near(Math.abs((await call('solve', {})).cases[0].reactions_sum_kN.fz), 80, 1e-6);
    const bare = await call('edit_plates', { remove_loads: [{ plate: slab.name }], add_loads: [{ plates: [slab.name], q: 2 }] });
    expect(bare.summary.plates.find((p: { id: number }) => p.id === slab.id).loads).toEqual([{ case: 1, q_kN_m2: 2 }]);
    near((await call('solve', {})).cases[0].reactions_sum_kN.fz, 32, 1e-6);
  });

  it('elements too distorted to trust are refused with the way out, which solves', async () => {
    const { call, raw } = session();
    const text = ['STAAD SPACE', 'UNIT METER KN', 'JOINT COORDINATES', '1 0 0 0;', '2 1 0 0;', '3 2 0 0;', '4 0 2 0;', '5 1.6 1.2 0;', '6 2 2 0;', '7 0 4 0;', '8 0.5 4 0;', '9 2 4 0;',
      'ELEMENT INCIDENCES SHELL', '1 1 2 5 4;', '2 2 3 6 5;', '3 4 5 8 7;', '4 5 6 9 8;', 'ELEMENT PROPERTY', '1 TO 4 THICKNESS 0.2', ...E,
      'CONSTANTS', 'MATERIAL CONC ALL', 'SUPPORTS', '1 TO 3 FIXED', 'LOAD 1 LOADTYPE Wind TITLE W', 'JOINT LOAD', '7 FX 50', 'PERFORM ANALYSIS', 'FINISH'].join('\n');
    const m = await call('import_model', { text: text });
    const refused = await raw('solve', {});
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toContain('edit_plates with set and mesh_m');
    await call('edit_plates', { set: [{ plate: m.summary.plates[0].name, mesh_m: 0.5 }] });
    near((await call('solve', {})).cases[0].reactions_sum_kN.fx, -50, 1e-6);
  });
});
