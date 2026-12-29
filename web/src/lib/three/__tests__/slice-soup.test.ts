import { describe, expect, it } from 'vitest';
import { evenLevels, sliceSegments, sliceTriangles } from '../slice-soup';

const area = (v: number[][]) => {
  let a = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [p, q, r] = [v[i]!, v[i + 1]!, v[i + 2]!];
    a += ((q[0]! - p[0]!) * (r[1]! - p[1]!) - (r[0]! - p[0]!) * (q[1]! - p[1]!)) / 2;
  }
  return a;
};

describe('cutting triangles and lines at even levels', () => {
  const square = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];

  it('keeps the area and the winding, and leaves no triangle across a level', () => {
    const cut = sliceTriangles(square, 0, evenLevels(4));
    expect(area(cut)).toBeCloseTo(1, 12);
    for (let i = 0; i < cut.length; i += 3) {
      const xs = [cut[i]![0]!, cut[i + 1]![0]!, cut[i + 2]![0]!];
      expect(Math.floor(Math.min(...xs) * 4 + 1e-6)).toBe(Math.ceil(Math.max(...xs) * 4 - 1e-6) - 1);
      expect(area(cut.slice(i, i + 3))).toBeGreaterThan(0);
    }
  });

  it('carries every other component along', () => {
    const cut = sliceTriangles([[0, 0, 0], [1, 0, 10], [0, 1, 0]], 0, [0.5]);
    for (const [x, , c] of cut) expect(c).toBeCloseTo(10 * x!, 12);
  });

  it('cuts a line in order, whichever way it runs, and leaves one along the level whole', () => {
    expect(sliceSegments([[1, 5], [0, 5]], 0, evenLevels(2)).map((p) => p[0])).toEqual([1, 0.5, 0.5, 0]);
    expect(sliceSegments([[0.5, 0], [0.5, 1]], 0, evenLevels(2))).toHaveLength(2);
  });

  it('cuts nothing into one piece', () => { expect(evenLevels(1)).toEqual([]); });
});
