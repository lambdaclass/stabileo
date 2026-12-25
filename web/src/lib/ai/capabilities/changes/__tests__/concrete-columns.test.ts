import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../../store';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { initSolver } from '../../../../engine/wasm-solver';
import { setWorkingCountry } from '../../../../store/working-country';
import { compactSnapshotForAi } from '../../../build-model';
import { generatedAssumptions } from '../../../assumptions';
import { placeGenerated } from '../../../generated-place';
import { outcomeFromToolCall } from '../../build-model';
import { applyChanges } from '../apply';
import { columnParts } from '../columns';
import { DEFAULT_GRADES } from '../refs';

type Rows = Array<[number, Record<string, unknown>]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; materials: Rows; supports: Rows; loads: Array<{ type: string; data: Record<string, number> }> }

const SITE = { place: 'Córdoba, Argentina', wind_speed_m_s: 45, exposure: 'C', seismic_zone: 0 };
const SHED = { span_m: 24, bay_m: 6, frames: 11, clear_height_m: 6, columns: { kind: 'lattice' } };
const now = () => ({ ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: '3d' }) as unknown as Snap;

function build(input: Record<string, unknown>): void {
  uiStore.analysisMode = 'pro';
  setWorkingCountry('AR');
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall('create_shed', { ...input, interpretation: 'x' }, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
  placeGenerated(o.spec, '2026-12-25T00:00:00Z');
}
function edit(changes: unknown[], from = now()) {
  const o = outcomeFromToolCall('edit_model', { changes, interpretation: 'x' }, from as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`edit_model answered ${o?.kind}`);
  return { snap: o.snapshot as unknown as Snap, summary: o.changeSummary! };
}
const vertical = async () => {
  const r = await runGlobalSolve();
  expect(r, JSON.stringify((r as { error?: unknown }).error ?? '')).toMatchObject({ ok: true });
  return [...resultsStore.perCase3D].map(([id, c]) => [id, c.reactions.reduce((s, x) => s + x.fz, 0)] as const);
};
const lonely = (s: Snap) => { const used = new Set(s.elements.flatMap(([, e]) => [e.nodeI, e.nodeJ])); return s.nodes.filter(([id]) => !used.has(id)).map(([id]) => id); };

beforeAll(async () => { await initSolver(); }, 60_000);

describe('a 24 × 60 m steel shed on latticed columns whose columns are asked for in reinforced concrete', () => {
  beforeEach(() => build(SHED));

  it('knows its columns: chords and lacing, and none of the trusses\' posts', () => {
    const s = now(), c = columnParts(s as never, true);
    expect(c.latticed).toBe(22);
    const z = new Map(s.nodes.map(([id, d]) => [id, Number(d.z ?? 0)]));
    for (const [id, e] of s.elements) if (c.all.has(id)) expect(Math.max(z.get(e.nodeI as number)!, z.get(e.nodeJ as number)!)).toBeLessThanOrEqual(6 + 1e-9);
    expect(c.all.size).toBeGreaterThan(400);
  });

  it.each([
    ['the ready-made section by its name', 'H.A. Cuad 30 cm'],
    ['a shape and its sides', { shape: 'concrete-rect', b: 0.3, h: 0.5 }],
  ])('puts one concrete column in the place of each, from %s, and the shed solves with every load on it', async (_how, section) => {
    const before = await vertical(), was = now();
    const { snap, summary } = edit([{ do: 'replace', what: 'member', where: { part: 'column' }, data: { section } }]);
    expect(columnParts(snap as never, true).latticed).toBe(0);
    expect(lonely(snap)).toEqual([]);
    expect(snap.supports).toHaveLength(22);
    expect(snap.supports.every(([, x]) => x.type === 'fixed3d')).toBe(true);
    const made = snap.elements.filter(([id]) => !was.elements.some(([k]) => k === id));
    expect(made.length).toBeGreaterThanOrEqual(22);
    const concrete = snap.materials.find(([id]) => id === made[0]![1].materialId)![1];
    expect(concrete).toMatchObject({ name: 'H-25', fc: 25 });
    expect(new Set(made.map(([, e]) => e.sectionId)).size).toBe(1);
    const rest = snap.elements.filter(([id]) => !made.some(([k]) => k === id));
    expect(rest.map(([id, e]) => [id, e.materialId])).toEqual(was.elements.filter(([id]) => rest.some(([k]) => k === id)).map(([id, e]) => [id, e.materialId]));
    expect(summary).toMatch(/^Members \+22 −506 · Nodes −242 · Sections \+1 · Materials \+1 · Supports ~\d+ −22/);

    modelStore.restore(snap as never);
    const after = await vertical();
    const own = (rows: typeof before) => new Map(rows);
    for (const [id, fz] of own(after)) {
      const name = modelStore.model.loadCases.find((k) => k.id === id)!.type;
      if (name !== 'D') expect(fz, `case ${id}`).toBeCloseTo(own(before).get(id)!, 3);
      else expect(fz).toBeGreaterThan(own(before).get(id)!);
    }
  }, 60_000);

  it('says how to do it to a request that would give the concrete to each piece of the lattice', () => {
    expect(() => edit([{ do: 'set', what: 'member', where: { part: 'column' }, data: { section: 'H.A. Cuad 30 cm' } }])).toThrow(/"do": "replace"/);
    expect(() => edit([{ do: 'set', what: 'member', where: { section: 'IPE 140', orientation: 'vertical' }, data: { section: 'H.A. Cuad 30 cm' } }])).toThrow(/"do": "replace"/);
    expect(() => outcomeFromToolCall('change_section', { section: 'H.A. Cuad 30 cm', element_filter: 'column', interpretation: 'x' }, now() as never, true)).toThrow(/"do": "replace"/);
  });
});

it('a shed on solid columns takes the concrete on the columns it has', async () => {
  build({ ...SHED, columns: { kind: 'solid' } });
  const was = now();
  const o = outcomeFromToolCall('change_section', { section: 'H.A. Rect 30x50 cm', element_filter: 'column', interpretation: 'x' }, was as never, true);
  if (o?.kind !== 'snapshot') throw new Error('no edit');
  const s = o.snapshot as unknown as Snap, columns = columnParts(was as never, true).all;
  expect(s.elements).toHaveLength(was.elements.length);
  const material = (id: unknown) => s.materials.find(([k]) => k === id)![1];
  for (const [id, e] of s.elements) expect(material(e.materialId).fc !== undefined, `member ${id}`).toBe(columns.has(id));
  for (const [id, e] of s.elements) if (columns.has(id)) expect(e).not.toHaveProperty('tensionConnection');
  modelStore.restore(s as never);
  await vertical();
}, 60_000);

describe('a steel shed asked for on reinforced concrete columns from the start', () => {
  it.each([
    [{ kind: 'concrete' }, 0.3, 0.5, 'H-25'],
    [{ kind: 'concrete', b: 0.35, h: 0.6, concrete: 'H-30' }, 0.35, 0.6, 'H-30'],
  ])('%j: one concrete section and material for its columns, steel for the rest, and it solves', async (columns, b, h, grade) => {
    build({ ...SHED, columns });
    const s = now(), rows = (list: Rows) => new Map(list);
    const concrete = [...rows(s.materials)].filter(([, m]) => typeof m.fc === 'number');
    expect(concrete.map(([, m]) => m.name)).toEqual([grade]);
    const cast = s.elements.filter(([, e]) => e.materialId === concrete[0]![0]);
    expect(new Set(cast.map(([, e]) => e.sectionId)).size).toBe(1);
    expect(rows(s.sections).get(cast[0]![1].sectionId as number)).toMatchObject({ shape: 'rect', b, h });
    const z = new Map(s.nodes.map(([id, d]) => [id, { x: Number(d.x), y: Number(d.y), z: Number(d.z ?? 0) }]));
    for (const [, e] of cast) expect(z.get(e.nodeI as number)).toMatchObject({ x: z.get(e.nodeJ as number)!.x, y: z.get(e.nodeJ as number)!.y });
    expect(new Set(cast.map(([, e]) => { const n = z.get(e.nodeI as number)!; return `${n.x}:${n.y}`; })).size).toBe(22);
    expect([...rows(s.sections).values()].some((x) => String(x.name).startsWith('HEB'))).toBe(false);
    expect(cast.every(([id]) => modelStore.elements.get(id)!.tensionConnection === undefined)).toBe(true);
    const length = cast.reduce((sum, [, e]) => sum + Math.abs(z.get(e.nodeI as number)!.z - z.get(e.nodeJ as number)!.z), 0);
    expect(length).toBeCloseTo(22 * 6, 6);
    expect(Math.max(...(await vertical()).map(([, fz]) => fz))).toBeGreaterThan(length * b * h * 24);
  }, 60_000);

  it('bends about its strong axis in the frame\'s plane', async () => {
    build({ ...SHED, site: SITE, columns: { kind: 'concrete' } });
    await vertical();
    const cast = [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.shape === 'rect');
    const wind = modelStore.loadCases.find((c) => c.type === 'W')!, forces = resultsStore.perCase3D.get(wind.id)!.elementForces;
    const largest = (key: 'myStart' | 'mzStart') => Math.max(...forces.filter((f) => cast.some((e) => e.id === f.elementId)).map((f) => Math.abs(f[key])));
    expect(largest('myStart')).toBeGreaterThan(5 * largest('mzStart'));
    const sec = modelStore.sections.get(cast[0]!.sectionId)!;
    expect(sec.iy!).toBeGreaterThan(sec.iz);
  }, 60_000);

  it('takes a designation timber shares, C30, as the concrete it is asked for', () => {
    const o = outcomeFromToolCall('create_shed', { ...SHED, columns: { kind: 'concrete', concrete: 'C30' }, interpretation: 'x' }, undefined, true);
    if (o?.kind !== 'generated') throw new Error('not generated');
    expect(generatedAssumptions(o.spec, '', 'F-24').find((a) => a.key === 'columns')!.value).toContain('C30');
    build({ ...SHED, columns: { kind: 'concrete', concrete: 'C30' } });
    expect(now().materials.map(([, m]) => m).find((m) => String(m.name).includes('C30'))).toMatchObject({ nu: 0.2 });
  });

  it('says it in the answer and in its assumptions, and refuses sides that are no column', () => {
    const o = outcomeFromToolCall('create_shed', { ...SHED, columns: { kind: 'concrete' }, interpretation: 'x' }, undefined, true);
    if (o?.kind !== 'generated') throw new Error('not generated');
    expect(o.changeSummary).toContain('30 × 50 cm (H-25)');
    const said = generatedAssumptions(o.spec, '', 'F-24');
    expect(said.find((a) => a.key === 'columns')!.value).toContain('30 × 50 cm (H-25)');
    expect(said.find((a) => a.key === 'profiles')!.value).not.toContain('HEB');
    expect(() => outcomeFromToolCall('create_shed', { ...SHED, columns: { kind: 'concrete', b: 30 }, interpretation: 'x' }, undefined, true)).toThrow(/columns\.b/);
  });
});

it('says which loads went with a strut that closed up between the two chords replaced', () => {
  const at = [[1, 0, 0], [2, 0, 4], [3, 0.4, 0], [4, 0.4, 4]] as const, bars = [[1, 1, 2], [2, 3, 4], [3, 1, 3], [4, 2, 4]] as const;
  const model = {
    analysisMode: '3d',
    nodes: at.map(([id, x, z]) => [id, { id, x, y: 0, z }]),
    elements: bars.map(([id, nodeI, nodeJ]) => [id, { id, type: 'frame', nodeI, nodeJ, sectionId: 1, materialId: 1 }]),
    materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
    sections: [[1, { id: 1, name: 'HEB 200', a: 0.00781, iy: 5.696e-5, iz: 2.003e-5, shape: 'H', h: 0.2, b: 0.2 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'pinned3d' }], [2, { id: 2, nodeId: 3, type: 'pinned3d' }]],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }], combinations: [],
    loads: [{ type: 'distributed3d', data: { id: 1, elementId: 4, qYI: 0, qYJ: 0, qZI: -5, qZJ: -5, caseId: 1 } }],
    nextId: { node: 5, element: 5, material: 2, section: 2, support: 3, load: 2, loadCase: 2, combination: 1 },
  };
  const { snapshot, notes } = applyChanges(model as never, [{ do: 'replace', what: 'member', where: { ids: [1, 2, 3] }, data: { section: { shape: 'rect', b: 0.3, h: 0.5 } } }], DEFAULT_GRADES);
  expect((snapshot as unknown as Snap).elements).toHaveLength(1);
  expect(notes.lostLoads).toBe(1);
});
