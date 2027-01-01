import { describe, it, expect } from 'vitest';
import { barBounds, barWeight, boxAt, clipLeg, diameterTotals, pickBar, rayToLeg, setOf, WHOLE, type Box3 } from '../rebar-view';
import type { Rebar3d, V3 } from '../rebar-3d-geometry';

const bar = (a: V3, b: V3, over: Partial<Rebar3d> = {}): Rebar3d => ({ element: 'V1', rows: ['V1'], family: 'beam', kind: 'continuous', tone: 'continuous', dia: 20, mandrel: 0.12, segments: [[a, b]], ...over });
const near = (_: number) => 0.05;

describe('diameters and weight', () => {
  it('a metre of Ø16 weighs 1.578 kg and of Ø10 0.617 kg, the tabulated values', () => {
    expect(barWeight(bar([0, 0, 0], [1, 0, 0], { dia: 16 }))).toBeCloseTo(1.578, 3);
    expect(barWeight(bar([0, 0, 0], [1, 0, 0], { dia: 10 }))).toBeCloseTo(0.617, 3);
  });

  it('the totals add every bar once, thinnest first, and their weight is that of the bars', () => {
    const bars = [bar([0, 0, 0], [6, 0, 0]), bar([0, 1, 0], [6, 1, 0]), bar([0, 0, 0], [0, 0, 2], { dia: 8 })];
    const t = diameterTotals(bars);
    expect(t.map((d) => [d.dia, d.bars])).toEqual([[8, 1], [20, 2]]);
    expect(t.reduce((s, d) => s + d.weight, 0)).toBeCloseTo(bars.reduce((s, b) => s + barWeight(b), 0), 9);
  });
});

describe('the section box', () => {
  const bounds = barBounds([bar([0, 0, 0], [10, 4, 3])])!;

  it('whole, it holds every bar with room to spare; with no bars there is none', () => {
    const b = boxAt(bounds, WHOLE);
    for (let i = 0; i < 3; i++) { expect(b.min[i]!).toBeLessThan(bounds.min[i]!); expect(b.max[i]!).toBeGreaterThan(bounds.max[i]!); }
    expect(barBounds([])).toBeNull();
  });

  it('a leg through it keeps the part inside, one inside is kept whole, one outside or beside it is not', () => {
    const box: Box3 = { min: [0, 0, 0], max: [1, 1, 1] };
    expect(clipLeg([-1, 0.5, 0.5], [3, 0.5, 0.5], box)).toEqual([[0, 0.5, 0.5], [1, 0.5, 0.5]]);
    expect(clipLeg([0.2, 0.2, 0.2], [0.8, 0.2, 0.2], box)).toEqual([[0.2, 0.2, 0.2], [0.8, 0.2, 0.2]]);
    expect(clipLeg([2, 0, 0], [3, 0, 0], box)).toBeNull();
    expect(clipLeg([-1, 2, 0.5], [3, 2, 0.5], box)).toBeNull();
    expect(clipLeg([-1, 0.9, 0.5], [0.5, 2.4, 0.5], box)).toBeNull();
  });
});

describe('the bar under the pointer', () => {
  it('the distance from a ray to a leg is the one worked by hand: across, past its end, and behind the eye', () => {
    const ray = { o: [0, 0, 5] as V3, d: [0, 0, -1] as V3 };
    expect(rayToLeg(ray, [-1, 0.3, 0], [1, 0.3, 0])).toMatchObject({ dist: expect.closeTo(0.3, 9), along: expect.closeTo(5, 9) });
    expect(rayToLeg(ray, [3, 4, 0], [6, 8, 0]).dist).toBeCloseTo(5, 9);
    expect(rayToLeg(ray, [0, 3, 0], [0, 3, 2]).dist).toBeCloseTo(3, 9);
    expect(rayToLeg(ray, [-1, 0, 9], [1, 0, 9]).dist).toBeCloseTo(4, 9);
  });

  it('agrees with a dense search along both, for rays and legs in every direction', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 4 - 2;
    for (let n = 0; n < 60; n++) {
      const o: V3 = [rnd(), rnd(), rnd()], raw: V3 = [rnd(), rnd(), rnd()], l = Math.hypot(...raw), d = raw.map((x) => x / l) as V3;
      const a: V3 = [rnd(), rnd(), rnd()], b: V3 = [rnd(), rnd(), rnd()];
      let best = Infinity;
      for (let i = 0; i <= 400; i++) {
        const p = a.map((x, k) => x + (b[k]! - x) * (i / 400)) as V3, w = p.map((x, k) => x - o[k]!) as V3;
        const t = Math.max(0, w[0] * d[0] + w[1] * d[1] + w[2] * d[2]);
        best = Math.min(best, Math.hypot(w[0] - t * d[0], w[1] - t * d[1], w[2] - t * d[2]));
      }
      const { dist } = rayToLeg({ o, d }, a, b);
      expect(dist).toBeLessThanOrEqual(best + 1e-9);
      expect(best - dist).toBeLessThan(0.02);
    }
  });

  const ray = { o: [0, 0, 5] as V3, d: [0, 0, -1] as V3 };
  const front = bar([-1, 0, 1], [1, 0, 1]), back = bar([-1, 0, 0], [1, 0, 0]), beside = bar([-1, 0.03, 3], [1, 0.03, 3]), far = bar([-1, 1, 0], [1, 1, 0]);

  it('is the nearest of those crossed, before one merely close; the closest within reach with none crossed; none beyond it', () => {
    expect(pickBar([back, front, beside], ray, near)).toBe(front);
    expect(pickBar([beside, far], ray, near)).toBe(beside);
    expect(pickBar([far], ray, near)).toBeNull();
  });

  it('a bar the section box cuts away is not picked, and the one behind it is', () => {
    const box: Box3 = { min: [-2, -2, -0.5], max: [2, 2, 0.5] };
    expect(pickBar([back, front], ray, near, box)).toBe(back);
  });

  it('its set is the bars of its element with its mark, not those of another element, mark or diameter', () => {
    const a = bar([0, 0, 0], [1, 0, 0], { mark: '1' }), b = bar([0, 1, 0], [1, 1, 0], { mark: '1' });
    const others = [bar([0, 0, 0], [1, 0, 0], { mark: '2' }), bar([0, 0, 0], [1, 0, 0], { mark: '1', element: 'V2' }), bar([0, 0, 0], [1, 0, 0], { mark: '1', dia: 16 })];
    expect(setOf([a, ...others, b], a)).toEqual([a, b]);
  });
});
