/**
 * What the stair decisions cost on a large building: run on demand, never in CI.
 *   npx vitest run --config vitest.measure.config.ts src/lib/pro/ai-building/__tests__/stairs-scale.measure.ts
 * STAIRS_STOREYS (default 20) and STAIRS_WELLS (default 4) set its size.
 */
import { describe, it, expect } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { confirmedReading, roofIntents, studyStairs } from '../../../plan-reading/stair-study';
import { structurePrompt } from '../../../plan-reading/to-structure';
import { cutWells, wellOfRings } from '../stair-wells';
import type { PlanItem, PlanReading, Pt, RegionItem } from '../../../plan-reading/types';

const STOREYS = Number(process.env.STAIRS_STOREYS ?? 20);
const WELLS = Number(process.env.STAIRS_WELLS ?? 4);
const TREAD = 0.27;
const treads = (x0: number, x1: number, y0: number, n: number) => Array.from({ length: n }, (_, i) => [x0, y0 + i * TREAD, x1, y0 + i * TREAD]).flat();

function time<T>(label: string, f: () => T, runs = 5): { value: T; ms: number } {
  let value!: T;
  const t0 = performance.now();
  for (let k = 0; k < runs; k++) value = f();
  const ms = (performance.now() - t0) / runs;
  console.log(`${label}: ${ms.toFixed(2)} ms`);
  return { value, ms };
}

/** A typical floor 40 × 30 m read from a DXF: its outline, a grid of rooms by partitions, `WELLS` U stairwells with their steps drawn. */
function bigReading(): PlanReading {
  const items: PlanItem[] = [];
  const wall = (a: Pt, b: Pt, id: string): PlanItem => ({ id, kind: 'wall', a, b, thicknessM: 0.2, bearing: 'unknown', certainty: 'read', source: 'code' });
  items.push(wall([0, 0], [40, 0], 'o1'), wall([40, 0], [40, 30], 'o2'), wall([40, 30], [0, 30], 'o3'), wall([0, 30], [0, 0], 'o4'));
  for (let x = 5; x < 40; x += 5) items.push(wall([x, 0], [x, 30], `vx${x}`));
  for (let y = 6; y < 30; y += 6) items.push(wall([0, y], [40, y], `hy${y}`));
  const lines: number[] = [];
  for (let k = 0; k < WELLS; k++) {
    const x0 = 1 + 9.5 * k, y0 = 20;
    const stair: RegionItem = { id: `st${k}`, kind: 'stair', outline: [[x0, y0 + 1.33], [x0 + 2.46, y0 + 1.33], [x0 + 2.46, y0 + 3.55], [x0, y0 + 3.55]], certainty: 'read', source: 'code' };
    items.push(stair);
    lines.push(...treads(x0, x0 + 1.14, y0 + 1.36, 9), ...treads(x0 + 1.32, x0 + 2.46, y0 + 1.36, 9));
  }
  return {
    version: 1, stage: 'confirmed', levels: [{ id: 'l', name: 'P', elevationM: 0, heightM: 3, sheetId: 's', repeats: STOREYS }],
    sheets: [{ id: 's', name: 'Tipo', role: 'plan', source: { kind: 'dxf', fileName: 'tipo.dxf', lines }, scale: { metresPerUnit: 1, by: 'dxf' }, items, flags: [] }],
  };
}

describe(`the stairs of a ${STOREYS}-storey building with ${WELLS} stairwells`, () => {
  it('reads, decides, writes and builds in a time a person does not wait for', () => {
    const r = bigReading();
    const study = time('studyStairs (whole reading)', () => studyStairs(r)).value;
    expect(study.flights).toHaveLength((STOREYS - 1) * WELLS);
    expect(study.top.every((t) => t.roof === 'arrives')).toBe(true);
    time('roofIntents (each stair selected on the card)', () => roofIntents(r));
    const prompt = time('structurePrompt', () => structurePrompt(r), 3).value;
    console.log(`structurePrompt: ${prompt.length} characters`);
    const reading = confirmedReading(r);

    const xs = [0, 5, 10, 15, 20, 25, 30, 35, 40], ys = [0, 6, 12, 18, 24, 30];
    const levels = [...Array.from({ length: STOREYS }, (_, k) => ({ name: `P ${k + 1}`, elevation: 3 * k })), { name: 'Techo', elevation: 3 * STOREYS }];
    const upper = levels.slice(1).map((l) => l.name);
    const spec = {
      levels,
      columns: xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.4, h: 0.4, from: levels[0]!.name, to: 'Techo' }))),
      beams: upper.flatMap((level) => [
        ...ys.flatMap((y) => xs.slice(1).map((x, i) => ({ level, from: [xs[i]!, y], to: [x, y], b: 0.2, h: 0.5 }))),
        ...xs.flatMap((x) => ys.slice(1).map((y, i) => ({ level, from: [x, ys[i]!], to: [x, y], b: 0.2, h: 0.5 }))),
      ]),
      slabs: upper.flatMap((level) => xs.slice(1).flatMap((x, i) => ys.slice(1).map((y, j) => ({ level, outline: [[xs[i]!, ys[j]!], [x, ys[j]!], [x, y], [xs[i]!, y]], thickness: 0.15 })))),
      stairs: reading.flights.map((f) => ({ path: f.path, width: f.width, bottom: f.storey, top: f.toStorey ?? 'Techo', risers: f.risers, landing_run: f.landingRun })),
    };
    modelStore.clear(); historyStore.clear();
    const parsed = parsePlanBuildingSpec(spec);
    const placed = time('draftBuilding on the reading (place, cut, check)', () => { modelStore.clear(); historyStore.clear(); return draftBuilding(parsed, { reading }); }, 1).value as unknown as { refused: string[]; problems: string[]; slabs: number };
    console.log(`refused ${placed.refused.length}, problems ${placed.problems.length}; slabs ${placed.slabs ?? '?'}`);
    console.log(`refusal text: ${placed.refused.join('; ').length} characters`);
    expect(placed.problems).toEqual([]);
    time('draftBuilding without the reading (base path)', () => { modelStore.clear(); historyStore.clear(); return draftBuilding(parsed); }, 1);

    const slab: Array<[number, number]> = [[0, 18], [10, 18], [10, 24], [0, 24]];
    const well = wellOfRings([[[1, 21.33], [3.46, 21.33], [3.46, 24.84], [1, 24.84]]]);
    time('cutWells (one slab, one well) ×1000', () => { for (let k = 0; k < 1000; k++) cutWells(slab, [well]); }, 1);
  });
});
