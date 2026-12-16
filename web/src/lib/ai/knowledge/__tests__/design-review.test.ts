import { describe, expect, it } from 'vitest';
import type { BuildingLevel, BuildingSpec, Cell, Run } from '../../../pro/ai-building/spec';
import type { PlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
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
    expect(f[0]!.params).toMatchObject({ n: 12, side: 0.2, need: 0.35 });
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

  it('reads the span between the columns that carry a beam, not between grid lines, and its continuity', () => {
    const s = building({ axesX: [0, 5, 10, 15], beam: { b: 0.2, h: 0.45 } });
    for (const l of s.levels.slice(1)) l.columns = l.columns.filter(([i, j]) => !(i === 1 && j === 1));
    const f = reviewBuilding(s).find((x) => x.kind === 'beamShallow');
    expect(f?.params).toMatchObject({ h: 0.45, span: 10, need: 0.95 });
    const one = building({ axesX: [0, 6], axesY: [0, 5], beam: { b: 0.2, h: 0.5 }, heights: [3] });
    expect(reviewBuilding(one).find((x) => x.kind === 'beamShallow')?.params).toMatchObject({ span: 6, need: 0.55 });
  });

  it('takes a column\'s position from the columns around it: the inner corner of an L is a corner', () => {
    const s = building({ axesX: [0, 5, 10], axesY: [0, 5, 10], heights: [3], column: 0.3, beam: { b: 0.2, h: 0.45 } });
    const l = s.levels[1]!;
    l.columns = l.columns.filter(([i, j]) => !(i === 2 && j === 2));
    l.beams = [{ from: [0, 0], to: [2, 0] }, { from: [0, 1], to: [2, 1] }, { from: [0, 2], to: [1, 2] }, { from: [0, 0], to: [0, 2] }, { from: [1, 0], to: [1, 2] }, { from: [2, 0], to: [2, 1] }];
    l.slabs = [[0, 0], [1, 0], [0, 1]];
    expect(reviewBuilding(s).find((x) => x.kind === 'columnSmall')?.params).toMatchObject({ n: 5, need: 0.35 });
  });

  it('reviews a building on a plan, with its own sizes per member', () => {
    const lv = [{ name: 'PB', z: 0 }, { name: 'P1', z: 3.2 }, { name: 'P2', z: 6.1 }];
    const col = (x: number, y: number, b = 0.3) => ({ at: [x, y] as [number, number], b, h: b, angle: 0, from: 'PB', to: 'P2' });
    const beam = (level: string, from: [number, number], to: [number, number], h = 0.5) => ({ level, from, to, b: 0.2, h, flat: false });
    const plan: PlanBuildingSpec = {
      kind: 'plan', levels: lv,
      columns: [col(0, 0, 0.35), col(6, 0), col(12, 0, 0.35), col(0, 5, 0.35), col(6, 5), col(12, 5, 0.35)],
      walls: [{ from: [0, 0], to: [0, 5], thickness: 0.2, bottom: 'P1', top: 'P2', type: 'concrete' }],
      beams: ['P1', 'P2'].flatMap((l) => [beam(l, [0, 0], [12, 0]), beam(l, [0, 5], [12, 5], 0.4), beam(l, [0, 0], [0, 5]), beam(l, [6, 0], [6, 5]), beam(l, [12, 0], [12, 5])]),
      slabs: [{ level: 'P1', outline: [[0, 0], [6, 0], [6, 5], [0, 5]], thickness: 0.1, type: 'solid' }],
      stairs: [], deadLoad: 2, liveLoad: 2,
    };
    const f = reviewBuilding(plan);
    expect(f.map((x) => x.kind)).toEqual(['beamShallow', 'slabThin', 'wallsOneLine', 'wallStopsAbove']);
    expect(f[0]!.params).toMatchObject({ h: 0.4, span: 6, need: 0.5 });
    expect(f[2]!.params).toEqual({ dir: 'Y', axis: 'x = 0 m' });
    expect(f[3]!.params).toEqual({ n: 1, level: 'P1' });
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
