import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { chosenAt, chosenPlots, axialPlots, extent, roundTicks, tickDecimals, type InteractionSource } from '../interaction-view';
import type { Capacity } from '../interaction';
import type { ForceState } from '../types';

/** A section whose capacity is known: M(N) = 100·(1 − N/1000) in every direction, freed once per reading. */
function circular(kind: InteractionSource['kind'], states: Array<ForceState | undefined>, signed?: true) {
  let open = 0;
  const source: InteractionSource = {
    kind, combos: states.map((state, i) => ({ combo: `U${i}`, ...(state ? { state } : {}) })),
    open: (): Capacity => { open++; return { limits: { max: 1000, min: 0 }, along: (n) => (n < 0 || n > 1000 ? null : 100 * (1 - n / 1000)), free: () => { open--; }, ...(signed ? { signed } : {}) }; },
  };
  return { source, held: () => open };
}
const st = (n: number, mx: number, my: number): ForceState => ({ n, mx, my, ratio: Math.hypot(mx, my) / (100 * (1 - n / 1000)) });

describe('the plots of an interaction diagram', () => {
  it('a column: N–Mx and N–My with every combination, and the contour at the chosen one', () => {
    const { source, held } = circular('column', [st(100, -30, 40), undefined, st(500, 60, 0)]);
    const [x, y] = axialPlots(source);
    expect([x!.key, y!.key]).toEqual(['mx', 'my']);
    expect(x!.points).toEqual([{ x: 30, y: 100, at: 0, ok: true }, { x: 60, y: 500, at: 2, ok: false }]);
    expect(y!.points.map((p) => p.x)).toEqual([40, 0]);
    const [ring] = chosenPlots(source, 2);
    for (const p of ring!.line) expect(Math.hypot(p.x, p.y)).toBeCloseTo(50, 9);
    expect(ring!.points[0]).toMatchObject({ x: 30, y: 40, at: 0 });
    expect(held()).toBe(0);
  });

  it('a wall has its one plane, and no contour', () => {
    const { source } = circular('wall', [st(100, 0, 40)]);
    expect(axialPlots(source).map((p) => p.key)).toEqual(['m']);
    expect(chosenPlots(source, 0)).toEqual([]);
  });

  it('a pier: the curve in the direction of the chosen moment, and all four quadrants with their signs', () => {
    const { source, held } = circular('pier', [st(200, -30, -40), st(100, 10, 5)], true);
    expect(axialPlots(source)).toEqual([]);
    const [m, ring] = chosenPlots(source, 0);
    expect(m!.points).toEqual([{ x: 50, y: 200, at: 0, ok: true }]);
    expect(ring!.points[0]).toMatchObject({ x: -30, y: -40 });
    expect(Math.min(...ring!.line.map((p) => p.x))).toBeCloseTo(-80, 6);
    expect(held()).toBe(0);
  });

  it('nothing is drawn for a combination without forces', () => {
    const { source, held } = circular('column', [undefined]);
    expect(chosenPlots(source, 0)).toEqual([]);
    expect(chosenPlots(source, 7)).toEqual([]);
    expect(held()).toBe(0);
  });

  it('the frame holds the curve and every point, the ones that fail outside it too', () => {
    const { source } = circular('column', [st(100, 900, 40), st(-300, 1, 1)]);
    for (const p of [...axialPlots(source), ...chosenPlots(source, 0)]) {
      const e = extent(p);
      for (const q of [p.line, p.points].flat()) { expect(q.x).toBeGreaterThanOrEqual(e.x0); expect(q.x).toBeLessThanOrEqual(e.x1); expect(q.y).toBeGreaterThanOrEqual(e.y0); expect(q.y).toBeLessThanOrEqual(e.y1); }
    }
  });
});

describe('round ticks', () => {
  it('are few, inside the range, evenly spaced and pass through zero', () => {
    fc.assert(fc.property(fc.integer({ min: -9_000_000, max: 0 }), fc.integer({ min: 1, max: 9_000_000 }), fc.integer({ min: 3, max: 6 }), (a, b, count) => {
      const lo = a / 1000, hi = b / 1000, ts = roundTicks(lo, hi, count);
      expect(ts).toContain(0);
      expect(ts.length).toBeLessThanOrEqual(count + 2);
      const tol = (hi - lo) * 1e-6;
      for (const t of ts) { expect(t).toBeGreaterThanOrEqual(lo - tol); expect(t).toBeLessThanOrEqual(hi + tol); }
      for (let i = 2; i < ts.length; i++) expect(ts[i]! - ts[i - 1]!).toBeCloseTo(ts[1]! - ts[0]!, 3);
    }));
  });

  it('an empty range gives only zero', () => {
    expect(roundTicks(0, 0)).toEqual([0]);
    expect(roundTicks(0, Infinity)).toEqual([0]);
  });
});

describe('the combination on show', () => {
  const of = (...combos: string[]) => ({ combos: combos.map((combo, i) => ({ combo, state: st(100, 10 * (i + 1), 0) })) });

  it('is the worst until one is picked, and the one picked follows its name to where a new design leaves it', () => {
    expect(chosenAt(of('A', 'B', 'C'), null)).toBe(2);
    expect(chosenAt(of('A', 'B', 'C'), { at: 0, combo: 'A' })).toBe(0);
    expect(chosenAt(of('X', 'A', 'B', 'C'), { at: 0, combo: 'A' })).toBe(1);
    expect(chosenAt(of('X', 'Y'), { at: 0, combo: 'A' })).toBe(1);
  });

  it('of two with one name, is the one that was picked', () => {
    expect(chosenAt(of('A', 'A', 'B'), { at: 1, combo: 'A' })).toBe(1);
  });
});

describe('the numbers on the axes', () => {
  it('take the decimals that tell them apart, whatever the range', () => {
    expect([[0, 50, 100], [0, 2.5, 5], [0, 0.25, 0.5], [0, 0.025, 0.05]].map(tickDecimals)).toEqual([0, 1, 2, 3]);
    fc.assert(fc.property(fc.double({ min: 1e-3, max: 1e6, noNaN: true }), fc.integer({ min: 2, max: 8 }), (max, count) => {
      const ticks = roundTicks(0, max, count), d = tickDecimals(ticks);
      expect(new Set(ticks.map((v) => v.toFixed(d))).size).toBe(ticks.length);
    }), { numRuns: 300, seed: 20261228 });
  });
});
