import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import * as wasmSolver from '../../../engine/wasm-solver';
import { drawnSlabWeight } from '../slab-weight';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4.8], [0, 4.8]];

/** What the columns of a 6 × 4.8 m panel, four planks wide, bring down under its own weight, kN. */
function weighed(slab: { type: string; thickness: number } | null): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, b: 0.2, h: 0.5 })),
    slabs: slab ? [{ level: 'L1', at: [3, 2.4], ...slab }] : [],
  } as never));
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis();
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  return res.reactions.reduce((t, r) => t + r.fz, 0);
}

describe('what a slab weighs by its type', () => {
  it('is its concrete, worked by hand: a rib each 0.60 m, 0.12 m wide, under 0.05 m; a waffle solid over a ninth of it; a plank as its producers say', () => {
    expect(drawnSlabWeight('solid', 0.14)).toBeCloseTo(3.5, 9);
    expect(drawnSlabWeight('joist', 0.3)).toBeCloseTo(25 * (0.05 + (0.12 * 0.25) / 0.6), 9);
    const waffle = 25 * (0.05 + 2 * ((0.12 * 0.25) / 0.6) - (0.12 * 0.12 * 0.25) / 0.36);
    expect(drawnSlabWeight('waffle', 0.3)).toBeCloseTo((8 * waffle + 25 * 0.3) / 9, 9);
    expect(drawnSlabWeight('hollowCore', 0.4)).toBeCloseTo(5, 9);
  });

  it.each([['solid', 0.14], ['joist', 0.3], ['waffle', 0.3], ['hollowCore', 0.2]] as const)('is what the model brings down for a %s slab', (type, thickness) => {
    const slab = (weighed({ type, thickness }) - weighed(null)) / (6 * 4.8);
    expect(Math.abs(slab / drawnSlabWeight(type, thickness) - 1), `${slab} kN/m²`).toBeLessThan(0.02);
  });
});
