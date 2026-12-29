import { expect, it } from 'vitest';
import type { BuildingLevel, BuildingSpec, Cell, Run } from '../../../pro/ai-building/spec';
import { frameSpacing, rcBeam, rcColumn, rcSlab, roofProfiles, trussDepth } from '../predimension';
import { predimensionBuilding } from '../building-sizes';
import { knowledgeFor, optimizeAlternatives } from '../alternatives';
import { reviewBuilding } from '../design-review';
import { parseBrief } from '../brief';

function b(ax: number[], ay: number[], hs: number[], col: number, beam: [number, number], slab: number, opts: { walls?: Run[]; drop?: (k: number, c: Cell) => boolean } = {}): BuildingSpec {
  const nx = ax.length, ny = ay.length;
  const cells: Cell[] = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push([i, j]);
  const beams: Run[] = [...ay.map((_, j) => ({ from: [0, j] as Cell, to: [nx - 1, j] as Cell })), ...ax.map((_, i) => ({ from: [i, 0] as Cell, to: [i, ny - 1] as Cell }))];
  const bays: Cell[] = []; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) bays.push([i, j]);
  let z = 0; const levels: BuildingLevel[] = [{ name: 'PB', z: 0, columns: [], beams: [], slabs: [], walls: [] }];
  hs.forEach((h, k) => { z += h; levels.push({ name: `N${k + 1}`, z, columns: cells.filter((c) => !opts.drop?.(k, c)), beams, slabs: bays, walls: opts.walls ?? [] }); });
  return { axesX: ax, axesY: ay, levels, column: { b: col, h: col }, beam: { b: beam[0], h: beam[1] }, slabThickness: slab, wallThickness: 0.2, deadLoad: 2, liveLoad: 2 };
}
const core: Run[] = [{ from: [2, 2], to: [3, 2] }, { from: [2, 3], to: [3, 3] }, { from: [2, 2], to: [2, 3] }, { from: [3, 2], to: [3, 3] }];
const buildings: Array<[string, BuildingSpec, boolean]> = [
  ['vivienda 10x12', b([0, 5, 10], [0, 4, 8, 12], [2.8, 2.8], 0.2, [0.2, 0.4], 0.12), false],
  ['4 pisos 15x20', b([0, 5, 10, 15], [0, 5, 10, 15, 20], [3, 3, 3, 3], 0.3, [0.2, 0.5], 0.13), true],
  ['oficinas luz 8', b([0, 8, 16, 24], [0, 8, 16], Array(6).fill(3.5), 0.45, [0.25, 0.7], 0.2), false],
  ['medianeras', b([0, 8.66], [0, 5, 10, 15, 20, 25, 30], Array(5).fill(3), 0.3, [0.2, 0.7], 0.13, { walls: [{ from: [0, 0], to: [0, 6] }, { from: [1, 0], to: [1, 6] }] }), false],
  ['torre nucleo', b([0, 5, 10, 15, 20, 25], [0, 5, 10, 15, 20, 25], Array(15).fill(3), 0.6, [0.25, 0.55], 0.13, { walls: core }), false],
  ['PB comercial', b([0, 6, 12, 18], [0, 6, 12], [4.5, ...Array(6).fill(2.8)], 0.4, [0.2, 0.55], 0.15), false],
  ['living 7.5x9', b([0, 4, 11.5], [0, 4, 13], [2.8, 2.8], 0.25, [0.2, 0.6], 0.12), false],
  ['cocheras', b([0, 5, 10, 15], [0, 5, 10, 15], [3, 3, 3], 0.3, [0.25, 0.6], 0.13, { drop: (k, [i, j]) => k === 0 && i === 1 && (j === 1 || j === 2) }), false],
  ['largo 120', b(Array.from({ length: 21 }, (_, i) => i * 6), [0, 6, 12], [3, 3], 0.3, [0.2, 0.5], 0.12), false],
  ['esbelto', b([0, 4, 8], [0, 4, 8], Array(20).fill(3), 0.5, [0.25, 0.6], 0.15), false],
];
const briefs = [
  { kind: 'truss', span_m: 12 }, { kind: 'truss', span_m: 18 }, { kind: 'truss', span_m: 24, live_load: 0.96 }, { kind: 'truss', span_m: 36, max_depth_m: 2.5 },
  { kind: 'truss', span_m: 30, suction: 1.4 }, { kind: 'shed', span_m: 14, length_m: 36, spacing_m: 6, live_load: 0.5, dead_load: 0.35 },
  { kind: 'shed', span_m: 24, length_m: 150 }, { kind: 'shed', span_m: 30, length_m: 60, objective: 'fewestProfiles' }, { kind: 'shed', span_m: 45, length_m: 90 },
];

it('gives today, rule by rule, the very numbers it gave before the rules were data', async () => {
  const out = {
    trussDepth: [8, 12, 18, 24, 30, 36, 48, 60].map((s) => trussDepth(s)).concat([trussDepth(36, 2.5)]),
    roofProfiles: [12, 18, 24, 30].flatMap((spanM) => [5, 6, 7.5].flatMap((bayM) => (['flat', 'pitched', 'rolled'] as const).flatMap((truss) => [[0.3, 0.5], [0.5, 0.96]].map(([deadKnM2, liveKnM2]) => roofProfiles({ spanM, bayM, heightM: 6, deadKnM2: deadKnM2!, liveKnM2: liveKnM2! }, { truss }))))),
    frameSpacing: [10, 15, 20, 25, 30, 35, 40].map((s) => frameSpacing(s)),
    rcBeam: [3, 5, 7, 9].flatMap((spanM) => [true, false].map((continuous) => rcBeam({ spanM, continuous }))),
    rcSlab: [[3, 7], [4, 4], [5, 6], [6, 13]].flatMap(([a, c]) => [true, false].map((cont) => rcSlab(a!, c!, cont))),
    rcColumn: [10, 25, 40].flatMap((t) => [1, 4, 10].flatMap((n) => [{}, { corner: true }, { clearHeightM: 3, position: 'edge' as const }, { clearHeightM: 3.5, seismic: true, fcMPa: 30, fyMPa: 500 }].map((o) => rcColumn(t, n, o)))),
    buildings: buildings.map(([name, s, seismic]) => ({ name, sizes: predimensionBuilding(s), review: reviewBuilding(s, { seismic }) })),
    knowledge: briefs.map((x) => { const brief = parseBrief(x); const k = knowledgeFor(brief); return { x, k, optimized: optimizeAlternatives(brief, k) }; }),
  };
  await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/rules-no-regression.json');
});
