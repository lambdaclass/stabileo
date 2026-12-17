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

  it('the predimensioned building in a seismic zone passes its own review but for the walls it asks for', () => {
    for (const axes of [[0, 4, 8], [0, 6, 12, 18], [0, 7, 14, 21], [0, 7.5, 15]]) {
      const s = { ...building({ axesX: axes, axesY: [0, 6, 12], heights: [3, 3, 3] }), seismicZone: 3 as const };
      const sized = predimensionBuilding(s);
      expect(reviewBuilding({ ...s, column: sized.column, beam: sized.beam, slabThickness: sized.slabThickness }).map((f) => f.kind), axes.join(',')).toEqual(['wallsSeismic']);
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
    expect(kinds(building({ axesX: [0, 7, 14], beam: { b: 0.15, h: 0.4 } }))).toEqual(['beamShallow', 'beamNarrow', 'slabThin']);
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

describe('what the books add to the review', () => {
  it('flags a column that stands on no column or wall below: a transfer beam', () => {
    const s = building({ column: 0.35 });
    s.levels[1]!.columns = s.levels[1]!.columns.filter(([i, j]) => !(i === 1 && j === 1));
    const f = reviewBuilding(s).filter((x) => x.kind === 'columnTransfer');
    expect(f).toHaveLength(1);
    expect(f[0]!.params).toEqual({ n: 1, level: 'N1', at: '5, 5' });
    expect(f[0]!.rule).toBe(RULES.rcColumnTransfer.id);
    const onWall = building({ column: 0.35, walls: [[{ from: [0, 1], to: [2, 1] }], [], []] });
    onWall.levels[1]!.columns = onWall.levels[1]!.columns.filter(([i, j]) => !(i === 1 && j === 1));
    expect(kinds(onWall), 'a column on a wall below is carried').not.toContain('columnTransfer');
  });

  it('flags a concrete wall slenderer than clear height/20', () => {
    const s = { ...building({ walls: [[{ from: [0, 0], to: [0, 2] }, { from: [3, 0], to: [3, 2] }, { from: [0, 0], to: [3, 0] }, { from: [0, 2], to: [3, 2] }], [], []] }), wallThickness: 0.12 };
    const f = reviewBuilding(s).find((x) => x.kind === 'wallSlender');
    expect(f?.params).toEqual({ t: 0.12, ratio: 21, level: 'N1' });
    expect(kinds({ ...s, wallThickness: 0.15 })).not.toContain('wallSlender');
  });

  it('in a seismic zone of 2 or more, read off the building, holds beams to 0.25 m and 25 widths of span and asks for walls both ways', () => {
    const quiet = building({ axesX: [0, 7, 14], beam: { b: 0.25, h: 0.7 }, column: 0.4, slab: 0.18 });
    expect(kinds(quiet)).toEqual([]);
    const shaking = reviewBuilding({ ...quiet, seismicZone: 3 });
    expect(shaking.map((f) => f.kind)).toEqual(['beamSeismic', 'wallsSeismic']);
    expect(shaking[0]!.params).toMatchObject({ b: 0.25, h: 0.7, span: 7, ratio: 28, index: 78 });
    expect(shaking[1]!.params).toEqual({ dir: 'X/Y' });
    expect(kinds({ ...quiet, seismicZone: 1 })).toEqual([]);
    expect(reviewBuilding({ ...quiet, beam: { b: 0.2, h: 0.7 }, seismicZone: 2 }).find((f) => f.kind === 'beamNarrow')?.params).toEqual({ b: 0.2, need: 0.25 });
  });

  it('holds a one-way slab under masonry partitions to span/19 where it is continuous on both sides, span/14 where it stands alone', () => {
    const lv = [{ name: 'PB', z: 0 }, { name: 'P1', z: 3 }];
    const col = (x: number, y: number) => ({ at: [x, y] as [number, number], b: 0.3, h: 0.3, angle: 0, from: 'PB', to: 'P1' });
    const beam = (from: [number, number], to: [number, number]) => ({ level: 'P1', from, to, b: 0.25, h: 0.7, flat: false });
    const slab = (x0: number, t: number) => ({ level: 'P1', outline: [[x0, 0], [x0 + 3, 0], [x0 + 3, 7], [x0, 7]] as Array<[number, number]>, thickness: t, type: 'solid' as const });
    const partition = (x: number) => ({ from: [x, 0] as [number, number], to: [x, 7] as [number, number], thickness: 0.12, bottom: 'P1', top: 'P1', type: 'partition' as const });
    const xs = [0, 3, 6, 9];
    const row = (t: [number, number, number], walls: PlanBuildingSpec['walls']): PlanBuildingSpec => ({
      kind: 'plan', levels: lv, columns: xs.flatMap((x) => [col(x, 0), col(x, 7)]), walls,
      beams: [beam([0, 0], [9, 0]), beam([0, 7], [9, 7]), ...xs.map((x) => beam([x, 0], [x, 7]))],
      slabs: [slab(0, t[0]), slab(3, t[1]), slab(6, t[2])],
      stairs: [], deadLoad: 2, liveLoad: 2,
    });
    // Ends continuous on one side need 3/16 under partitions (0.19); the middle, continuous on both, 3/19 (0.16).
    expect(reviewBuilding(row([0.19, 0.17, 0.19], [partition(4.5)])).map((f) => f.kind)).toEqual([]);
    const f = reviewBuilding(row([0.19, 0.15, 0.19], [partition(4.5)])).find((x) => x.kind === 'slabThin')!;
    expect(f.rule).toBe(RULES.rcSlabPartitions.id);
    expect(f.params).toMatchObject({ t: 0.15, a: 3, b: 7, need: 0.16 });
    // Alone, the same 3 × 7 panel is simply supported: span/20 without partitions (0.15), span/14 under them (0.22).
    const alone = (t: number, walls: PlanBuildingSpec['walls']): PlanBuildingSpec => ({ ...row([t, t, t], walls), columns: [col(0, 0), col(3, 0), col(0, 7), col(3, 7)], beams: [beam([0, 0], [3, 0]), beam([0, 7], [3, 7]), beam([0, 0], [0, 7]), beam([3, 0], [3, 7])], slabs: [slab(0, t)] });
    expect(reviewBuilding(alone(0.15, [])).map((x) => x.kind)).toEqual([]);
    expect(reviewBuilding(alone(0.13, [])).find((x) => x.kind === 'slabThin')?.params).toMatchObject({ need: 0.15 });
    expect(reviewBuilding(alone(0.15, [partition(1.5)])).find((x) => x.kind === 'slabThin')?.params).toMatchObject({ need: 0.22 });
  });

  it('asks for expansion joints past 50 m of cast-in-place concrete', () => {
    const at = (n: number) => building({ axesX: Array.from({ length: n }, (_, i) => i * 5), axesY: [0, 5, 10, 15] });
    expect(reviewBuilding(at(13)).find((f) => f.kind === 'needsJoints')?.params).toEqual({ length: 60, limit: 50 });
    expect(kinds(at(10))).not.toContain('needsJoints');
  });

  it('sizes a building in a seismic zone with the seismic minimums', () => {
    const s = building({ axesX: [0, 4, 8], axesY: [0, 4, 8], heights: [2.8, 2.8] });
    const calm = predimensionBuilding(s), shaking = predimensionBuilding({ ...s, seismicZone: 4 });
    expect(calm.beam.b).toBe(0.2);
    expect(shaking.beam.b).toBe(0.25);
    expect(shaking.column.b).toBeGreaterThanOrEqual(0.3);
    expect(shaking.rules).toContain(RULES.rcBeamSeismic.id);
  });
});
