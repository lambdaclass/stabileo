import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { physicalGroups } from '../../../store/physical';
import * as wasmSolver from '../../../engine/wasm-solver';
import { copyToLevels } from '../copy-levels';
import { seatSlabSystem, syncSolidStrips, type Ribs } from '../slab-systems';
import { outlineArea, type Outline } from '../solid-strips';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const X = 6, Y = 5, B = 0.2, SIDE = 0.3, EDGE = B / 2 + SIDE;
const RIBS: Ribs = { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 };
const JOIST = 25 * (RIBS.c + (RIBS.rib * (RIBS.h - RIBS.c)) / RIBS.spacing);

function frame(type?: string, mid = false): void {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const corners: Array<[number, number]> = [[0, 0], [X, 0], [X, Y], [0, Y]];
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }, { name: 'L2', elevation: 6 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: [...corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, b: B, h: 0.5 })), ...(mid ? [{ level: 'L1', from: [X / 2, 0], to: [X / 2, Y], b: B, h: 0.5 }] : [])],
    slabs: type ? [{ level: 'L1', outline: corners, thickness: RIBS.h, type }] : [],
  } as never));
}

const slab = () => physicalGroups().find((g) => g.physical.kind === 'slab')!;
const withStrips = (type: string, solid: number | undefined, mid = false) => {
  frame(type, mid);
  seatSlabSystem(slab().id, type, { ...RIBS, ...(solid !== undefined ? { solid } : {}) }, 0);
};

function analysed() {
  expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
  syncDefinedLoadsForAnalysis();
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  return res;
}
const weight = () => analysed().reactions.reduce((t, r) => t + r.fz, 0);
const sag = () => -1000 * Math.min(...analysed().displacements.map((d) => d.uz));

type Zone = { outline: Outline; kind: string };
const zones = () => (slab().data as { surface: { zones?: Zone[] } }).surface.zones ?? [];
const strips = () => zones().filter((z) => z.kind === 'strip');
const areaOf = (z: readonly Zone[]) => z.reduce((t, { outline }) => t + outlineArea(outline), 0);

/** How much of the slab's mesh is as deep as the whole slab, m². */
function deep(): number {
  const shells = [...(slab().members.quads ?? []).map((q) => modelStore.quads.get(q)!), ...(slab().members.plates ?? []).map((p) => modelStore.plates.get(p)!)];
  return shells.filter((s) => Math.abs(s.thickness - RIBS.h) < 1e-9).reduce((t, s) => t + outlineArea(s.nodes.map((n) => { const p = modelStore.nodes.get(n)!; return [p.x, p.y] as const; })), 0);
}
const ribs = () => [...modelStore.elements.values()].filter((e) => e.slabRib === slab().id).map((e) => [modelStore.nodes.get(e.nodeI)!, modelStore.nodes.get(e.nodeJ)!] as const);

const RING = X * Y - (X - 2 * EDGE) * (Y - 2 * EDGE);

describe('a ribbed slab solid over its beams', () => {
  it('weighs its ribs where it has them and its whole depth over its beams', () => {
    frame();
    const bare = weight();
    withStrips('joist', SIDE);
    expect(weight() - bare).toBeCloseTo(JOIST * (X * Y - RING) + 25 * RIBS.h * RING, 2);
  });

  it('meshes the strips to their very sides, and its ribs stop there', () => {
    withStrips('joist', SIDE);
    analysed();
    expect(areaOf(strips())).toBeCloseTo(RING, 6);
    expect(deep()).toBeCloseTo(RING, 6);
    expect(ribs().length).toBeGreaterThan(0);
    for (const [a, b] of ribs()) {
      expect(Math.min(a.x, b.x)).toBeGreaterThan(EDGE - 1e-6);
      expect(Math.max(a.x, b.x)).toBeLessThan(X - EDGE + 1e-6);
      expect(a.y).toBeGreaterThan(EDGE - 1e-6);
      expect(a.y).toBeLessThan(Y - EDGE + 1e-6);
    }
  });

  it('keeps a waffle solid over its columns too, and the two never overlap', () => {
    withStrips('waffle', undefined);
    analysed();
    const heads = areaOf(zones());
    withStrips('waffle', SIDE);
    analysed();
    expect(areaOf(zones().filter((z) => z.kind === 'drop'))).toBeCloseTo(heads, 9);
    const corner = X / 6 * (Y / 6), inside = corner - (X / 6 - EDGE) * (Y / 6 - EDGE);
    expect(areaOf(strips())).toBeCloseTo(RING - 4 * inside, 6);
  });

  it('bends like a solid slab where the strips take it all', () => {
    withStrips('joist', X);
    const all = sag();
    expect(ribs()).toHaveLength(0);
    frame('solid');
    expect(all / sag()).toBeCloseTo(1, 1);
  });

  it('sags less than the same slab with its ribs to the beams', () => {
    withStrips('joist', undefined);
    const plain = sag();
    withStrips('joist', SIDE);
    expect(sag()).toBeLessThan(plain);
  });

  it('without a width is the slab it was', () => {
    withStrips('joist', undefined);
    const plain = analysed(), n = modelStore.nodes.size;
    withStrips('joist', 0);
    expect(analysed().displacements).toEqual(plain.displacements);
    expect(modelStore.nodes.size).toBe(n);
    expect(zones()).toEqual([]);
  });
});

describe('the strips follow what the slab rests on', () => {
  it('a beam added or taken away afterwards', () => {
    withStrips('joist', SIDE, true);
    analysed();
    expect(areaOf(strips())).toBeCloseTo(RING + 2 * EDGE * (Y - 2 * EDGE), 6);
    const mid = [...modelStore.elements.values()].filter((e) => e.slabRib === undefined && [e.nodeI, e.nodeJ].every((n) => { const p = modelStore.nodes.get(n)!; return Math.abs(p.x - X / 2) < 1e-6 && Math.abs(p.z! - 3) < 1e-6; }));
    modelStore.batch(() => { for (const e of mid) modelStore.removeElement(e.id); });
    analysed();
    expect(areaOf(strips())).toBeCloseTo(RING, 6);
    expect(deep()).toBeCloseTo(RING, 6);
  });

  it('and nothing is made again when nothing moved', () => {
    withStrips('joist', SIDE);
    const first = weight(), n = modelStore.nodes.size;
    expect(syncSolidStrips()).toBe(0);
    expect(weight()).toBeCloseTo(first, 9);
    expect(modelStore.nodes.size).toBe(n);
  });

  it('copied to another level, they go with the slab', () => {
    withStrips('joist', SIDE);
    weight();
    const g = modelStore.grid!, at = (z: number) => g.levels.find((l) => l.z === z)!.id;
    copyToLevels(g, { from: at(3), to: [at(6)], kinds: ['column', 'beam', 'slab'] });
    analysed();
    const all = physicalGroups().filter((g) => g.physical.kind === 'slab').map((g) => areaOf(((g.data as { surface: { zones?: Zone[] } }).surface.zones ?? []).filter((z) => z.kind === 'strip')));
    expect(all).toHaveLength(2);
    for (const a of all) expect(a).toBeCloseTo(RING, 6);
  });
});
