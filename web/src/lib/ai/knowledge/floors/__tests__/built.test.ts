import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../../../store/index';
import { uiStore } from '../../../../store';
import { modelStore } from '../../../../store/model.svelte';
import { historyStore } from '../../../../store/history.svelte';
import { resultsStore } from '../../../../store/results.svelte';
import { initSolver } from '../../../../engine/wasm-solver';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { draftBuilding } from '../../../../pro/ai-building/draft';
import type { PlanBuildingPlaced } from '../../../../pro/ai-building/plan-draft';
import { parseFloorBrief } from '../brief';
import { floorOptions } from '../options';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

const CASES = [
  ['floor.solid.beams', { spans_x: [6, 5], spans_y: [5, 5] }],
  ['floor.joist.beams', { spans_x: [8, 8], spans_y: [6, 6] }],
  ['floor.flat.plate', { spans_x: [6, 6], spans_y: [5.5, 5.5] }],
  ['floor.waffle', { spans_x: [7.2], spans_y: [7.2], storeys: 1 }],
  ['floor.hollowcore.beams', { spans_x: [8, 8], spans_y: [6, 6] }],
] as const;

const sumOf = (type: string) => modelStore.model.loadCases.filter((c) => c.type === type).reduce((s, c) => s + (resultsStore.perCase3D.get(c.id)?.reactions.reduce((n, r) => n + r.fz, 0) ?? 0), 0);

describe('each floor the app proposes, built and solved', () => {
  it.each(CASES)('%s stands as proposed, and its bearings take the loads asked for and the weight told', { timeout: 120_000 }, async (id, spans) => {
    const b = parseFloorBrief({ storeys: 2, ...spans, storey_height_m: 3.2, dead_load: 1.5, live_load: 3 });
    const o = floorOptions(b, 'cirsoc-201-2025').options.find((x) => x.system.id === id)!;
    const placed = draftBuilding(o.spec) as PlanBuildingPlaced;
    expect([placed.refused, placed.problems]).toEqual([[], []]);
    expect(placed).toMatchObject({ columns: o.spec.columns.length, beams: o.spec.beams.length, slabs: o.spec.slabs.length });
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const area = b.spansX.reduce((s, v) => s + v, 0) * b.spansY.reduce((s, v) => s + v, 0) * b.storeys;
    expect(sumOf('L') / (3 * area), 'live').toBeCloseTo(1, 2);
    const own = sumOf('D') / area - 1.5;
    expect(own / o.ownKnM2, `weight in the model ${own.toFixed(2)} against ${o.ownKnM2} told, kN/m²`).toBeGreaterThan(0.9);
    expect(own / o.ownKnM2, `weight in the model ${own.toFixed(2)} against ${o.ownKnM2} told, kN/m²`).toBeLessThan(1.15);
    const drop = Math.min(...[...resultsStore.perCase3D.values()].flatMap((r) => r.displacements.map((d) => d.uz)));
    expect(-drop).toBeLessThan(Math.max(...b.spansX, ...b.spansY) / 250);
  });
});
