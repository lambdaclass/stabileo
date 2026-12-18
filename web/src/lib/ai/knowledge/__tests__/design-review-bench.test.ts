import { expect, it } from 'vitest';
import type { BuildingLevel, BuildingSpec, Cell, Run } from '../../../pro/ai-building/spec';
import { reviewBuilding } from '../design-review';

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
const cases: Array<[string, BuildingSpec, boolean, string[]]> = [
  ['B12 vivienda 2 plantas 10x12', b([0, 5, 10], [0, 4, 8, 12], [2.8, 2.8], 0.2, [0.2, 0.4], 0.12), false, ['columnSmall', 'beamShallow']],
  ['B13 4 pisos Mendoza 15x20', b([0, 5, 10, 15], [0, 5, 10, 15, 20], [3, 3, 3, 3], 0.3, [0.2, 0.5], 0.13), true, ['columnSmall', 'beamNarrow', 'wallsSeismic']],
  ['B14 oficinas 6 pisos luz 8', b([0, 8, 16, 24], [0, 8, 16], Array(6).fill(3.5), 0.45, [0.25, 0.7], 0.2), false, []],
  ['B15 medianeras 8.66x30 5 pisos', b([0, 8.66], [0, 5, 10, 15, 20, 25, 30], Array(5).fill(3), 0.3, [0.2, 0.7], 0.13, { walls: [{ from: [0, 0], to: [0, 6] }, { from: [1, 0], to: [1, 6] }] }), false, ['beamShallow', 'slabThin']],
  ['B16 torre 15 pisos 25x25 nucleo', b([0, 5, 10, 15, 20, 25], [0, 5, 10, 15, 20, 25], Array(15).fill(3), 0.6, [0.25, 0.55], 0.13, { walls: core }), false, []],
  ['B19 PB comercial + 6 vivienda', b([0, 6, 12, 18], [0, 6, 12], [4.5, ...Array(6).fill(2.8)], 0.4, [0.2, 0.55], 0.15), false, ['columnSmall', 'softStorey']],
  ['B20 living 7.5x9', b([0, 4, 11.5], [0, 4, 13], [2.8, 2.8], 0.25, [0.2, 0.6], 0.12), false, ['columnSmall', 'beamShallow', 'slabThin']],
  ['B38 cocheras sin columnas 10x15', b([0, 5, 10, 15], [0, 5, 10, 15], [3, 3, 3], 0.3, [0.25, 0.6], 0.13, { drop: (k, [i, j]) => k === 0 && i === 1 && (j === 1 || j === 2) }), false, ['columnTransfer', 'beamShallow', 'spanLong']],
];
it('on buildings as the AI drafts them for the bench, flags only what a reviewer would, and nothing on the sound ones', () => {
  for (const [name, s, seismic, kinds] of cases) expect(reviewBuilding(s, { seismic }).map((f) => f.kind), name).toEqual(kinds);
});
