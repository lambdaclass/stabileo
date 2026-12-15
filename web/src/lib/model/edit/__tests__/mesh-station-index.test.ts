import { expect, it } from 'vitest';
import { sameMeshNode, stationIndex, strictlyOrAt } from '../mesh-stations';
import type { Vec3 } from '../affine';

function building(): Vec3[] {
  const points: Vec3[] = [];
  for (let z = 0; z <= 21; z += 3) for (let x = 0; x <= 24; x += 0.5) for (let y = 0; y <= 15; y += 0.5) points.push([x, y, z]);
  points.push([3, 2, 3 + 5e-5], [3 + 9e-5, 2.25, 3], [7.25, 4.75, 6 - 9e-5], [12, 7.5 + 2e-4, 9], [6, 5, 3]);
  const shared = points[17]!;
  points.push(shared, [shared[0], shared[1], shared[2]]);
  return points;
}

const segments: Array<[Vec3, Vec3]> = [
  [[0, 0, 3], [24, 0, 3]], [[3, 0, 3], [3, 15, 3]], [[6, 5, 0], [6, 5, 21]], [[24, 15, 6], [0, 0, 6]],
  [[2.5, 2, 3], [3.5, 2, 3]], [[3, 2, 0], [3, 2, 6]], [[7, 4.5, 6], [7.5, 5, 6]], [[11.5, 7.5, 9], [12.5, 7.5, 9]],
  [[0, 0, 0], [24, 15, 21]], [[-5, -5, 30], [-1, -1, 30]], [[0, 0, 3], [0, 0, 3]], [[12, 7.5, 9.0001], [12, 7.5, 9.0001]],
];

it('finds the same stations on a segment as every point tested one by one, in the same order', () => {
  const points = building();
  const index = stationIndex(points);
  for (const [a, b] of segments) {
    const axis = [0, 1, 2].reduce((best, k) => Math.abs(b[k]! - a[k]!) > Math.abs(b[best]! - a[best]!) ? k : best);
    const expected = points.map((p, i) => [p, i] as const).filter(([p]) => strictlyOrAt(p, a, b, false))
      .sort(([p, i], [q, j]) => p[axis]! - q[axis]! || i - j).map(([p]) => p);
    const found = index.between(a, b);
    expect(found.length).toBe(expected.length);
    found.forEach((p, i) => expect(p).toBe(expected[i]));
  }
  expect(index.between([0, 0, 3], [24, 0, 3]).length).toBe(47);
  expect(index.between([6, 5, 0], [6, 5, 21])).toContain(points.at(-3));
});

it('knows a point is there exactly when one lies within the weld of it', () => {
  const points = building();
  const index = stationIndex(points);
  const probes: Vec3[] = [[3, 2, 3], [3.0004, 2, 3], [3, 2.25, 3], [12, 7.5, 9.0009], [12, 7.5, 9.002], [30, 30, 30], [7.25, 4.75, 6], [24, 15, 21]];
  for (const weld of [1e-6, 1e-4, 1e-3, 0.3]) {
    for (const probe of probes) expect(index.has(probe, weld)).toBe(points.some(p => sameMeshNode(p, probe, weld)));
  }
  expect(index.has([12, 7.5, 9.0009], 1e-3)).toBe(true);
  expect(index.has([12, 7.5, 9.002], 1e-3)).toBe(false);
});

it('answers on an empty set and on one point', () => {
  expect(stationIndex([]).between([0, 0, 0], [1, 0, 0])).toEqual([]);
  expect(stationIndex([]).has([0, 0, 0], 1)).toBe(false);
  const one: Vec3 = [0.5, 0, 0];
  expect(stationIndex([one]).between([0, 0, 0], [1, 0, 0])).toEqual([one]);
  expect(stationIndex([one]).has([0.5, 0, 0], 1e-6)).toBe(true);
});

it('keeps each repeated reference to a point at its own place among stations tied on the sort axis', () => {
  const p: Vec3 = [2, 0, 0], q: Vec3 = [2, 5e-5, 0];
  const few = stationIndex([p, q, p]);
  const found = few.between([0, 0, 0], [4, 0, 0]);
  expect(found).toHaveLength(3);
  expect(found[0]).toBe(p);
  expect(found[1]).toBe(q);
  expect(found[2]).toBe(p);
  const grid: Vec3[] = [];
  for (let x = 0; x <= 40; x += 1) for (let y = 0; y <= 40; y += 1) grid.push([x, y, 7]);
  const many = stationIndex([...grid, p, q, p]);
  const tied = many.between([0, 0, 0], [4, 0, 0]);
  expect(tied).toHaveLength(3);
  expect(tied[0]).toBe(p);
  expect(tied[1]).toBe(q);
  expect(tied[2]).toBe(p);
});
