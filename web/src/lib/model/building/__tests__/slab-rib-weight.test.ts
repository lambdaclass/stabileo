import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { physicalGroups } from '../../../store/physical';
import * as wasmSolver from '../../../engine/wasm-solver';
import { patchGroupData } from '../declare';
import { balanceRibWeights } from '../slab-rib-weight';
import { RIB_GROUP_KIND } from '../slab-ribs';
import { compositeConcrete, deckOf } from '../slab-catalogue';
import { DEFAULT_RIBS, seatSlabSystem } from '../slab-systems';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

interface Panel { x: number; y: number; type?: string; thickness?: number; direction?: number; outline?: Array<[number, number]> }

function draft({ x, y, type, thickness, direction, outline }: Panel): void {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const corners: Array<[number, number]> = [[0, 0], [x, 0], [x, y], [0, y]];
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, b: 0.2, h: 0.5 })),
    slabs: type ? [{ level: 'L1', ...(outline ? { outline } : { at: [x / 2, y / 2] }), thickness, type, ...(direction !== undefined ? { direction } : {}) }] : [],
  } as never));
}

/** What the columns bring down under self weight, kN. */
function solved(): number {
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis();
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  return res.reactions.reduce((t, r) => t + r.fz, 0);
}

/** The slab alone, kN/m²: the panel solved with it and without it. */
function weighs(p: Panel, area = p.x * p.y): number {
  draft({ x: p.x, y: p.y });
  const frame = solved();
  draft(p);
  return (solved() - frame) / area;
}

const slab = () => physicalGroups().find((g) => g.physical.kind === 'slab')!;
type Made = { precast?: { loadId?: number }; ribs?: { loadId?: number }; ribBalance?: { q: number; seat: number } };
const made = () => slab().data as Made;
const loadOf = (id: number) => (modelStore.model.groups.get(id)!.data as { q: number }).q;

const PLANK_20 = 2.8, PLANK_30 = 3.8, JOIST_30 = 25 * (0.05 + (0.12 * 0.25) / 0.6);
const SIZES = [[6, 4], [6, 4.8], [6, 5], [6, 5.5], [8, 8], [12, 10]] as const;

describe('a floor of planks or joists weighs what its sheet says, whatever fits in the panel', () => {
  it.each(SIZES)('on a %s × %s m panel', (x, y) => {
    expect(weighs({ x, y, type: 'hollowCore', thickness: 0.2 })).toBeCloseTo(PLANK_20, 3);
    expect(weighs({ x, y, type: 'hollowCore', thickness: 0.3 })).toBeCloseTo(PLANK_30, 3);
    expect(weighs({ x, y, type: 'joist', thickness: 0.3 })).toBeCloseTo(JOIST_30, 3);
  });

  it('running the other way, and with an outline that is not a rectangle', () => {
    expect(weighs({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2, direction: 90 })).toBeCloseTo(PLANK_20, 3);
    const outline: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [3, 5], [3, 2.5], [0, 2.5]];
    expect(weighs({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2, outline }, 6 * 5 - 3 * 2.5)).toBeCloseTo(PLANK_20, 3);
  });

  it('a composite deck too, with its sheet', () => {
    const deck = deckOf(undefined), sheet = compositeConcrete(deck, 0.13).area * 25 + deck.sheetWeight;
    for (const [x, y] of [[6, 4], [6, 5.5]] as const) {
      draft({ x, y });
      const frame = solved();
      draft({ x, y, type: 'hollowCore', thickness: 0.13 });
      patchGroupData(slab().id, { typology: 'composite' });
      seatSlabSystem(slab().id, 'composite', DEFAULT_RIBS, 0);
      expect((solved() - frame) / (x * y)).toBeCloseTo(sheet, 3);
      expect(Math.abs(made().ribBalance!.q - made().ribBalance!.seat) / sheet).toBeLessThan(0.03);
    }
  });

  it('a waffle too, within 1 %: its solid heads over the columns are as large as the mesh makes them', () => {
    const rib = 25 * (0.05 + 2 * ((0.12 * 0.25) / 0.6) - (0.12 * 0.12 * 0.25) / 0.36);
    for (const [x, y] of [[6, 4], [6, 5], [8, 8]] as const) expect(Math.abs(weighs({ x, y, type: 'waffle', thickness: 0.3 }) / ((8 * rib + 25 * 0.3) / 9) - 1)).toBeLessThan(0.01);
  });
});

describe('the load that makes up the weight', () => {
  it('is settled once: solving again, or opening the project and solving, leaves it as it is', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    const first = solved(), q = loadOf(made().precast!.loadId!);
    expect(balanceRibWeights()).toBe(0);
    expect(solved()).toBeCloseTo(first, 6);
    modelStore.restore(structuredClone(modelStore.snapshot()));
    expect(solved()).toBeCloseTo(first, 6);
    expect(loadOf(made().precast!.loadId!)).toBe(q);
  });

  it('is put right in a project saved with its planks placed and the load as it was', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    const right = solved(), { precast, ribBalance } = made();
    patchGroupData(precast!.loadId!, { q: ribBalance!.seat });
    patchGroupData(slab().id, { ribBalance: undefined });
    expect([...modelStore.model.groups.values()].some((g) => g.kind === RIB_GROUP_KIND)).toBe(true);
    expect(solved()).toBeCloseTo(right, 6);
  });

  it('keeps the value the engineer gives it afterwards, and stays out if it is removed', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    solved();
    const id = made().precast!.loadId!;
    patchGroupData(id, { q: -1 });
    solved();
    expect(loadOf(id)).toBe(-1);
    modelStore.removeGroup(id);
    solved();
    expect(modelStore.model.groups.has(made().precast!.loadId!)).toBe(false);
  });

  it('follows a slab whose size changes after it was solved', () => {
    draft({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2 });
    solved();
    const before = made().ribBalance!.q, edge = [...modelStore.nodes.values()].filter((n) => Math.abs(n.y - 5) < 1e-6);
    modelStore.batch(() => { for (const n of edge) modelStore.updateNode(n.id, n.x, 4.8, n.z); });
    const grown = solved(), after = made().ribBalance!;
    expect(after.q).not.toBeCloseTo(before, 3);
    draft({ x: 6, y: 4.8 });
    expect((grown - solved()) / (6 * 4.8)).toBeCloseTo(PLANK_20, 2);
  });

  it('is not put on a solid slab', () => {
    draft({ x: 6, y: 4, type: 'solid', thickness: 0.15 });
    solved();
    expect(made().ribBalance).toBeUndefined();
    expect(weighs({ x: 6, y: 4, type: 'solid', thickness: 0.15 })).toBeCloseTo(3.75, 3);
  });
});
