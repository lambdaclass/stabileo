import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../../../store/index';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../../store';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { initSolver } from '../../../../engine/wasm-solver';
import { setWorkingCountry } from '../../../../store/working-country';
import { draftBuilding } from '../../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../../pro/ai-building/spec';
import { compactSnapshotForAi } from '../../../build-model';
import { footprintOf } from '../../../flow/footprint';
import { snapshotErrors } from '../../../flow/snapshot-checks';
import { placeGenerated } from '../../../generated-place';
import { outcomeFromToolCall } from '../../build-model';
import { columnParts } from '../columns';

type Row = Record<string, unknown>;
type Rows = Array<[number, Row]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; materials: Rows; supports: Rows; plates: Rows; quads: Rows; loads: Array<{ type: string; data: Record<string, number> }> }

const snapshot = () => ({ ...(JSON.parse(JSON.stringify(modelStore.snapshot())) as Row), analysisMode: '3d' }) as unknown as Snap;
const sent = () => ({ ...compactSnapshotForAi(modelStore.snapshot() as unknown as Row), analysisMode: '3d' });

function edit(changes: unknown[]): Snap {
  const o = outcomeFromToolCall('edit_model', { changes, interpretation: 'x' }, sent() as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`edit_model answered ${o?.kind}`);
  expect(snapshotErrors(o.snapshot as never)).toEqual([]);
  modelStore.restore(o.snapshot as never);
  return snapshot();
}

/** Per load case, what is applied straight down and what the supports take, from the solver's own results. */
async function vertical(): Promise<Map<string, number>> {
  const r = await runGlobalSolve();
  expect(r, JSON.stringify((r as { error?: unknown }).error ?? '')).toMatchObject({ ok: true });
  return new Map([...resultsStore.perCase3D].map(([id, c]) => [modelStore.model.loadCases.find((k) => k.id === id)!.type, c.reactions.reduce((s, x) => s + x.fz, 0)]));
}
const at = (s: Snap) => new Map(s.nodes.map(([id, n]) => [id, [Number(n.x), Number(n.y), Number(n.z ?? 0)] as const]));
const level = (s: Snap) => { const p = at(s); return ([, e]: [number, Row]) => p.get(e.nodeI as number)![2] === p.get(e.nodeJ as number)![2]; };
const length = (s: Snap, e: Row) => { const p = at(s), a = p.get(e.nodeI as number)!, b = p.get(e.nodeJ as number)!; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
/** Self-weight of the members picked, kN: area × length × unit weight. */
const weight = (s: Snap, pick: (row: [number, Row]) => boolean) => {
  const section = new Map(s.sections), material = new Map(s.materials);
  return s.elements.filter(pick).reduce((sum, [, e]) => sum + Number(section.get(e.sectionId as number)!.a) * length(s, e) * Number(material.get(e.materialId as number)!.rho), 0);
};
function untouched(before: Snap, after: Snap, changed: (id: number) => boolean) {
  const now = new Map(after.elements), nodes = new Map(after.nodes), sections = new Map(after.sections), materials = new Map(after.materials);
  const was = { nodes: new Map(before.nodes), sections: new Map(before.sections), materials: new Map(before.materials) };
  for (const [id, e] of before.elements) {
    if (changed(id)) continue;
    expect(now.get(id), `member ${id}`).toEqual(e);
    for (const n of [e.nodeI, e.nodeJ] as number[]) expect(nodes.get(n), `node ${n}`).toEqual(was.nodes.get(n));
    expect(sections.get(e.sectionId as number)).toEqual(was.sections.get(e.sectionId as number));
    expect(materials.get(e.materialId as number)).toEqual(was.materials.get(e.materialId as number));
  }
}

beforeAll(async () => { await initSolver(); }, 60_000);
beforeEach(() => { uiStore.analysisMode = 'pro'; setWorkingCountry('AR'); modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

function shed(input: Row) {
  const o = outcomeFromToolCall('create_shed', { span_m: 20, bay_m: 6, frames: 5, clear_height_m: 7, ...input, interpretation: 'x' }, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
  placeGenerated(o.spec, '2026-12-26T00:00:00Z');
}
function tower(storeys: number) {
  const columns = [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => [i, j]));
  const beams = [...[0, 1, 2].map((j) => ({ from: [0, j], to: [3, j] })), ...[0, 1, 2, 3].map((i) => ({ from: [i, 0], to: [i, 2] }))];
  const slabs = [0, 1, 2].flatMap((i) => [0, 1].map((j) => [i, j]));
  draftBuilding(parseBuildingSpec({
    axes_x: [0, 6, 12, 18], axes_y: [0, 5, 10],
    levels: [{ name: 'PB', elevation: 0 }, ...Array.from({ length: storeys }, (_, k) => ({ name: `P${k + 1}`, elevation: 3 * (k + 1), columns, beams, slabs }))],
    column_section: { b: 0.5, h: 0.5 }, beam_section: { b: 0.25, h: 0.55 }, slab_thickness: 0.15, dead_load: 1.5, live_load: 2,
  }));
}

describe('only what is asked changes, and the structure still carries everything', { timeout: 120_000 }, () => {
  it('the latticed columns of a shed in reinforced concrete: roof, bracing and loads as they were', async () => {
    shed({ columns: { kind: 'lattice' } });
    const before = snapshot(), loads = await vertical();
    const columns = columnParts(before as never, true);
    expect(columns.latticed).toBe(10);
    const after = edit([{ do: 'replace', what: 'member', where: { part: 'column' }, data: { section: { shape: 'concrete-rect', b: 0.3, h: 0.5 } } }]);
    const now = await vertical();

    untouched(before, after, (id) => columns.all.has(id));
    const kept = new Set(before.elements.map(([id]) => id)), cast = after.elements.filter(([id]) => !kept.has(id));
    expect(cast.every(([, e]) => (new Map(after.materials).get(e.materialId as number)!).fc !== undefined)).toBe(true);
    expect(cast.reduce((sum, [, e]) => sum + length(after, e), 0)).toBeCloseTo(10 * 7, 6);
    for (const [type, fz] of now) {
      const swap = type === 'D' ? weight(after, ([id]) => !kept.has(id)) - weight(before, ([id]) => columns.all.has(id)) : 0;
      expect(fz, type).toBeCloseTo(loads.get(type)! + swap, 2);
    }
    const mark = footprintOf(before as never, after as never);
    expect(mark).toMatchObject({ added: cast.length, removed: columns.all.size });
    expect(mark.same + mark.changed).toBe(before.elements.length - columns.all.size);
  });

  it('every concrete beam of a ten-storey tower in steel: columns, slabs and loads as they were', async () => {
    tower(10);
    await runGlobalSolve();
    const before = snapshot(), loads = await vertical(), beam = level(before);
    const beams = before.elements.filter(beam), ids = new Set(beams.map(([id]) => id));
    expect(beams.length).toBeGreaterThanOrEqual(10 * 17);
    const after = edit([{ do: 'set', what: 'member', where: { orientation: 'horizontal' }, data: { section: 'IPE 450' } }]);
    const now = await vertical();

    untouched(before, after, (id) => ids.has(id));
    expect(after.elements.map(([id]) => id)).toEqual(before.elements.map(([id]) => id));
    expect([after.nodes, after.supports, after.plates, after.quads, after.loads]).toEqual([before.nodes, before.supports, before.plates, before.quads, before.loads]);
    const section = new Map(after.sections), material = new Map(after.materials);
    for (const [id, e] of after.elements) {
      if (!ids.has(id)) continue;
      expect(section.get(e.sectionId as number)!.name).toBe('IPE 450');
      expect(material.get(e.materialId as number)).toMatchObject({ e: 200000 });
      expect(material.get(e.materialId as number)!.fc).toBeUndefined();
    }
    for (const [type, fz] of now) {
      const swap = type === 'D' ? weight(after, ([id]) => ids.has(id)) - weight(before, ([id]) => ids.has(id)) : 0;
      expect(fz, type).toBeCloseTo(loads.get(type)! + swap, 1);
    }
    expect(footprintOf(before as never, after as never)).toMatchObject({ added: 0, removed: 0, changed: beams.length });
  });

  it('a mezzanine in two bays of a shed that was there: its own load reaches the ground, the rest of the shed is the same', async () => {
    shed({ columns: { kind: 'solid' } });
    const before = snapshot(), loads = await vertical();
    const z = 3.5, x = [0, 5, 10], y = [0, 6, 12];
    const column = (cx: number, cy: number) => ({ do: 'add', what: 'member', data: { from: [cx, cy, 0], to: [cx, cy, z], section: 'HEB 200' } });
    const run = (from: number[], to: number[], section: string) => ({ do: 'add', what: 'member', data: { from, to, section } });
    const after = edit([
      ...x.slice(1).flatMap((cx) => y.map((cy) => column(cx, cy))),
      { do: 'add', what: 'support', where: { x: [4.9, 10.1], y: [0, 12], z: [0, 0] }, data: { type: 'pinned3d' } },
      ...y.flatMap((cy) => [run([0, cy, z], [5, cy, z], 'IPE 300'), run([5, cy, z], [10, cy, z], 'IPE 300')]),
      ...x.flatMap((cx) => [run([cx, 0, z], [cx, 6, z], 'IPE 240'), run([cx, 6, z], [cx, 12, z], 'IPE 240')]),
      { do: 'add', what: 'load_case', data: { name: 'Mezzanine', type: 'L' } },
      { do: 'add', what: 'load', where: { orientation: 'horizontal', x: [0, 10], y: [0, 12], z: [z, z] }, data: { type: 'distributed3d', case: 'Mezzanine', qYI: 0, qYJ: 0, qZI: -10, qZJ: -10 } },
    ]);
    const now = await vertical();

    const kept = new Set(before.elements.map(([id]) => id)), made = after.elements.filter(([id]) => !kept.has(id));
    const p = at(after);
    const floor = made.filter(([, e]) => p.get(e.nodeI as number)![2] === z && p.get(e.nodeJ as number)![2] === z);
    expect(floor.reduce((sum, [, e]) => sum + length(after, e), 0)).toBeCloseTo(3 * 10 + 3 * 12, 6);
    expect(now.get('L')! - (loads.get('L') ?? 0)).toBeCloseTo(10 * (3 * 10 + 3 * 12), 2);
    expect(now.get('D')! - loads.get('D')!).toBeCloseTo(weight(after, () => true) - weight(before, () => true), 2);
    const live = modelStore.loadCases.find((c) => c.name === 'Mezzanine')!.id, dead = modelStore.loadCases.find((c) => c.type === 'D')!.id;
    const factors = (c: { factors: Array<{ caseId: number; factor: number }> }) => new Map(c.factors.map((f) => [f.caseId, f.factor]));
    expect(modelStore.combinations.some((c) => factors(c).get(live) === 1.6 && factors(c).get(dead) === 1.2)).toBe(true);
    const joined = new Set(x.slice(0, 1).flatMap((cx) => y.map((cy) => `${cx}:${cy}`)));
    const cut = (id: number) => { const e = new Map(before.elements).get(id)!, a = at(before).get(e.nodeI as number)!; return joined.has(`${a[0]}:${a[1]}`); };
    untouched(before, after, cut);
  });
});
