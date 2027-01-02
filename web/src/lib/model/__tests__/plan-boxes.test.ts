import { describe, expect, it } from 'vitest';
import { coverBoxes, type PlanRect } from '../plan-boxes';

/** The cells of a grid `at` keeps, by their middles. */
const cells = (nx: number, ny: number, size: number, at: (x: number, y: number) => boolean): PlanRect[] =>
  Array.from({ length: nx * ny }, (_, k) => ({ x0: (k % nx) * size, x1: (k % nx + 1) * size, y0: Math.floor(k / nx) * size, y1: (Math.floor(k / nx) + 1) * size }))
    .filter((b) => at((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2));
const area = (b: readonly PlanRect[]) => b.reduce((t, r) => t + (r.x1 - r.x0) * (r.y1 - r.y0), 0);

describe('the boxes that cover a mesh\'s elements', () => {
  it('make one of a drop meshed in many, and one each of two apart', () => {
    const two = cells(10, 4, 0.5, (x) => x < 1.5 || x > 3);
    expect(coverBoxes(two).map(({ from, ...b }) => [b, from.length])).toEqual([[{ x0: 0, x1: 1.5, y0: 0, y1: 2 }, 12], [{ x0: 3, x1: 5, y0: 0, y1: 2 }, 16]]);
  });

  it('make a ring of its sides, never of the panel inside it, and keep a drop inside the ring apart', () => {
    const ring = cells(12, 10, 0.5, (x, y) => x < 0.5 || x > 5.5 || y < 0.5 || y > 4.5), drop = { x0: 2, x1: 4, y0: 2, y1: 3 };
    const out = coverBoxes([...ring, drop]);
    expect(out).toHaveLength(5);
    expect(area(out)).toBeCloseTo(area(ring) + 2, 9);
    expect(out.flatMap((b) => b.from).sort((a, b) => a - b)).toEqual([...ring, drop].map((_, i) => i));
  });

  it('cover the same ground whatever the order of the elements', () => {
    const shape = cells(8, 8, 0.25, (x, y) => x < 0.5 || (y < 0.5 && x < 1.5));
    for (const list of [shape, [...shape].reverse()]) expect(area(coverBoxes(list))).toBeCloseTo(area(shape), 9);
  });
});
