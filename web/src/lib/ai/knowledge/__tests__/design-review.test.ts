import { describe, expect, it } from 'vitest';
import type { BuildingLevel, BuildingSpec, Cell, Run } from '../../../pro/ai-building/spec';
import { reviewBuilding } from '../design-review';
import { predimensionBuilding } from '../building-sizes';
import { RULES } from '../rules';

const grid = (nx: number, ny: number): Cell[] => Array.from({ length: nx * ny }, (_, k) => [k % nx, Math.floor(k / nx)] as Cell);
const beamsOf = (nx: number, ny: number): Run[] => [
  ...Array.from({ length: ny }, (_, j) => ({ from: [0, j] as Cell, to: [nx - 1, j] as Cell })),
  ...Array.from({ length: nx }, (_, i) => ({ from: [i, 0] as Cell, to: [i, ny - 1] as Cell })),
];
const bays = (nx: number, ny: number): Cell[] => grid(nx - 1, ny - 1);

function building(o: { axesX?: number[]; axesY?: number[]; heights?: number[]; walls?: Run[][]; column?: number; beam?: { b: number; h: number }; slab?: number } = {}): BuildingSpec {
  const axesX = o.axesX ?? [0, 5, 10, 15], axesY = o.axesY ?? [0, 5, 10];
  const nx = axesX.length, ny = axesY.length;
  const heights = o.heights ?? [3, 3, 3];
  let z = 0;
  const levels: BuildingLevel[] = [{ name: 'PB', z: 0, columns: [], beams: [], slabs: [], walls: [] }];
  heights.forEach((h, k) => {
    z += h;
    levels.push({ name: `N${k + 1}`, z, columns: grid(nx, ny), beams: beamsOf(nx, ny), slabs: bays(nx, ny), walls: o.walls?.[k] ?? [] });
  });
  return {
    axesX, axesY, levels,
    column: { b: o.column ?? 0.35, h: o.column ?? 0.35 }, beam: o.beam ?? { b: 0.2, h: 0.45 }, slabThickness: o.slab ?? 0.13,
    wallThickness: 0.2, deadLoad: 2, liveLoad: 2,
  };
}

const kinds = (s: BuildingSpec, seismic = false) => reviewBuilding(s, { seismic }).map((f) => f.kind);

describe('design review of a grid building', () => {
  it('a sound building on a 5 m grid gets no finding', () => {
    expect(reviewBuilding(building())).toEqual([]);
  });

  it('the predimensioned building passes its own review', () => {
    for (const axes of [[0, 4, 8], [0, 6, 12, 18], [0, 7.5, 15]]) {
      const s = building({ axesX: axes, axesY: [0, 5, 10], heights: [3.2, 2.9, 2.9, 2.9] });
      const sized = predimensionBuilding(s);
      expect(kinds({ ...s, column: sized.column, beam: sized.beam, slabThickness: sized.slabThickness }), axes.join(',')).toEqual([]);
    }
  });

  it('flags columns below the side that spares a slenderness check, and slender ones', () => {
    const f = reviewBuilding(building({ column: 0.2 }));
    expect(f.map((x) => x.kind)).toEqual(['columnSmall']);
    expect(f[0]!.params).toMatchObject({ n: 36, side: 0.2, need: 0.35 });
    expect(f[0]!.rule).toBe(RULES.rcColumnSimplified.id);
    const tall = reviewBuilding(building({ column: 0.2, heights: [4.2, 3, 3] }));
    expect(tall.map((x) => x.kind)).toEqual(['columnSlender', 'columnSmall']);
    expect(tall[0]!.params).toMatchObject({ ratio: 21, level: 'N1' });
    expect(reviewBuilding(building({ column: 0.25 }), { seismic: true })[0]!.params.need).toBe(0.35);
  });

  it('flags beams too shallow or narrow for their spans, and slabs too thin for their panels', () => {
    expect(kinds(building({ axesX: [0, 7, 14], beam: { b: 0.15, h: 0.4 } }))).toEqual(['beamShallow', 'beamNarrow']);
    const thin = reviewBuilding(building({ axesX: [0, 6, 12], axesY: [0, 6, 12], slab: 0.1, beam: { b: 0.2, h: 0.5 } }));
    expect(thin.map((x) => x.kind)).toEqual(['slabThin']);
    expect(thin[0]!.params).toMatchObject({ t: 0.1, a: 6, b: 6, need: 0.15 });
  });

  it('flags a span past the beam-and-slab range', () => {
    expect(kinds(building({ axesX: [0, 11], beam: { b: 0.35, h: 1 }, slab: 0.3 }))).toContain('spanLong');
  });

  it('flags walls on a single line and walls that stop above an open storey', () => {
    const along: Run = { from: [0, 0], to: [1, 0] };
    const across: Run = { from: [0, 0], to: [0, 1] };
    const far: Run = { from: [3, 0], to: [3, 1] };
    const one = reviewBuilding(building({ walls: [[along, across, far], [along, across, far], [along, across, far]] }));
    expect(one.map((f) => f.kind)).toEqual(['wallsOneLine']);
    expect(one[0]!.params).toEqual({ dir: 'X', axis: 'A' });
    const open = reviewBuilding(building({ walls: [[], [across, far], [across, far]] }));
    expect(open.map((f) => f.kind)).toEqual(['wallStopsAbove']);
    expect(open[0]!.params).toEqual({ n: 2, level: 'N1' });
  });

  it('flags a soft ground storey and the building\'s proportions', () => {
    expect(kinds(building({ heights: [4.5, 3, 3, 3], column: 0.55 }))).toEqual(['softStorey']);
    expect(kinds(building({ axesX: [0, 5], axesY: [0, 5], heights: Array(10).fill(3), column: 0.4 }))).toContain('buildingSlender');
    const long = building({ axesX: Array.from({ length: 23 }, (_, i) => i * 5), axesY: [0, 5, 10] });
    expect(kinds(long)).toEqual(['planElongated', 'needsJoints']);
  });
});
