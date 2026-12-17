import { describe, expect, it } from 'vitest';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { predimensionPlanBuilding } from '../plan-sizes';
import { reviewBuilding } from '../design-review';

function plan(xs: number[], ys: number[], extra: Record<string, unknown> = {}) {
  const levels = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'P2', elevation: 6 }];
  const columns = xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.2, h: 0.2, from: 'PB', to: 'P2' })));
  const beams = ['P1', 'P2'].flatMap((level) => [
    ...ys.flatMap((y) => xs.slice(1).map((x, i) => ({ level, from: [xs[i], y], to: [x, y], b: 0.15, h: 0.3 }))),
    ...xs.flatMap((x) => ys.slice(1).map((y, i) => ({ level, from: [x, ys[i]], to: [x, y], b: 0.15, h: 0.3 }))),
  ]);
  const slabs = ['P1', 'P2'].flatMap((level) => xs.slice(1).flatMap((x, i) => ys.slice(1).map((y, j) => ({ level, at: [(xs[i]! + x) / 2, (ys[j]! + y) / 2], thickness: 0.08 }))));
  return parsePlanBuildingSpec({ levels, columns, beams, slabs, dead_load: 2, live_load: 2, ...extra });
}
const depthsAlong = (s: ReturnType<typeof plan>, y: number, level = 'P1') => s.beams.filter((b) => b.level === level && b.from[1] === y && b.to[1] === y).sort((a, b) => a.from[0] - b.from[0]).map((b) => b.h);

describe('a building on a plan predimensioned as it is built', () => {
  it('gives the spans of a line of like length one depth and one width', () => {
    const s = predimensionPlanBuilding(plan([0, 5, 10, 15.5], [0, 5])).spec;
    expect(new Set(depthsAlong(s, 0)).size).toBe(1);
    expect(new Set(s.beams.filter((b) => b.level === 'P1' && b.from[1] === 0 && b.to[1] === 0).map((b) => b.b)).size).toBe(1);
  });

  it('drops the depth once along a long light run beside a heavy span, and nowhere else', () => {
    const s = predimensionPlanBuilding(plan([0, 8, 12, 16, 20.5], [0, 4])).spec;
    expect(depthsAlong(s, 0)).toEqual([0.7, 0.4, 0.4, 0.4]);
  });

  it('sizes each slab panel by its own spans and keeps continuous panels within 2 cm', () => {
    const s = predimensionPlanBuilding(plan([0, 3, 9], [0, 6])).spec;
    const p1 = s.slabs.filter((x) => x.level === 'P1').sort((a, b) => a.at![0] - b.at![0]).map((x) => x.thickness);
    expect(p1[1]).toBeGreaterThan(p1[0]!);
    expect(p1[1]! - p1[0]!).toBeLessThanOrEqual(0.02 + 1e-9);
  });

  it('makes a corner column at least as big as an interior one carrying less, and passes its own review but for walls', () => {
    const s = predimensionPlanBuilding(plan([0, 5, 10], [0, 5, 10])).spec;
    const side = (x: number, y: number) => s.columns.find((c) => c.at[0] === x && c.at[1] === y)!.b;
    expect(side(0, 0)).toBeGreaterThanOrEqual(0.25);
    expect(side(5, 5)).toBeGreaterThanOrEqual(side(0, 0) - 0.05);
    expect(reviewBuilding(s).map((f) => f.kind)).toEqual([]);
  });

  it('takes the seismic minimums from the building\'s zone', () => {
    const s = predimensionPlanBuilding(plan([0, 6, 12], [0, 5], { seismic_zone: 3 })).spec;
    expect(Math.min(...s.beams.map((b) => b.b))).toBeGreaterThanOrEqual(0.25);
    expect(Math.min(...s.columns.map((c) => c.b))).toBeGreaterThanOrEqual(0.3);
    expect(reviewBuilding(s).map((f) => f.kind)).toEqual(['wallsSeismic']);
  });
});

describe('what the review says of sizes hard to build', () => {
  it('flags a beam line broken for too little, continuous slabs too far apart and a solid panel too large', () => {
    const s = plan([0, 6.5, 13, 19.5], [0, 7]);
    const beams = s.beams.map((b) => (b.level === 'P1' && b.from[1] === 0 && b.to[1] === 0 ? { ...b, h: b.from[0] === 6.5 ? 0.65 : 0.6 } : { ...b, h: 0.75 }));
    const slabs = s.slabs.map((x, i) => ({ ...x, thickness: i % 2 ? 0.12 : 0.18 }));
    const kinds = reviewBuilding({ ...s, beams, slabs }).map((f) => f.kind);
    expect(kinds).toEqual(expect.arrayContaining(['beamBreaks', 'slabStep', 'slabPanelLarge']));
    const sized = predimensionPlanBuilding(plan([0, 5, 10, 15], [0, 5])).spec;
    expect(reviewBuilding(sized).map((f) => f.kind).filter((k) => ['beamBreaks', 'slabStep', 'slabPanelLarge'].includes(k)), 'the predimensioned plan raises none').toEqual([]);
  });
});
