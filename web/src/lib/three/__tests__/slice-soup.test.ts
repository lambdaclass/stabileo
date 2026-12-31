import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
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
    const cut = sliceTriangles(square, { at: 0, levels: evenLevels(4) });
    expect(area(cut)).toBeCloseTo(1, 12);
    for (let i = 0; i < cut.length; i += 3) {
      const xs = [cut[i]![0]!, cut[i + 1]![0]!, cut[i + 2]![0]!];
      expect(Math.floor(Math.min(...xs) * 4 + 1e-6)).toBe(Math.ceil(Math.max(...xs) * 4 - 1e-6) - 1);
      expect(area(cut.slice(i, i + 3))).toBeGreaterThan(0);
    }
  });

  it('carries every other component along', () => {
    const cut = sliceTriangles([[0, 0, 0], [1, 0, 10], [0, 1, 0]], { at: 0, levels: [0.5] });
    for (const [x, , c] of cut) expect(c).toBeCloseTo(10 * x!, 12);
  });

  it('cut both ways, leaves no flat triangle and no edge inside that two triangles do not share', () => {
    const c = fc.double({ min: 0.05, max: 0.95, noNaN: true });
    fc.assert(fc.property(c, c, fc.integer({ min: 1, max: 7 }), fc.integer({ min: 1, max: 7 }), (x, y, nx, ny) => {
      const m = [x, y], ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const cut = sliceTriangles(ring.flatMap((p, k) => [p, ring[(k + 1) % 4]!, m]), { at: 0, levels: evenLevels(nx) }, { at: 1, levels: evenLevels(ny) });
      expect(area(cut)).toBeCloseTo(1, 9);
      const edges = new Map<string, number>(), id = (p: number[]) => p.join();
      for (let i = 0; i < cut.length; i += 3) {
        const [p, q, s] = [cut[i]!, cut[i + 1]!, cut[i + 2]!];
        expect(2 * area([p, q, s]) / (Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!) * Math.hypot(s[0]! - p[0]!, s[1]! - p[1]!)), 'the sine of its first corner').toBeGreaterThan(1e-6);
        for (let k = 0; k < 3; k++) { const e = [id(cut[i + k]!), id(cut[i + (k + 1) % 3]!)].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); }
      }
      const rim = (e: string) => [0, 1].some((k) => ['0', '1'].some((v) => e.split('|').every((p) => p.split(',')[k] === v)));
      for (const [e, n] of edges) expect(n, e).toBe(rim(e) ? 1 : 2);
    }), { numRuns: 2000, seed: 20261230 });
  });

  it('cuts a line in order, whichever way it runs, and leaves one along the level whole', () => {
    expect(sliceSegments([[1, 5], [0, 5]], 0, evenLevels(2)).map((p) => p[0])).toEqual([1, 0.5, 0.5, 0]);
    expect(sliceSegments([[0.5, 0], [0.5, 1]], 0, evenLevels(2))).toHaveLength(2);
  });

  it('cuts nothing into one piece', () => { expect(evenLevels(1)).toEqual([]); });
});
