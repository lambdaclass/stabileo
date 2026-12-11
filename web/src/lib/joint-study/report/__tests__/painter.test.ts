import { describe, expect, it } from 'vitest';
import { paintOrder } from '../painter';
import type { Vec3 } from '../../../connection/fe/types';

/** Looking down from above: z towards the eye, the picture is x and y. */
const toward: Vec3 = [0, 0, 1];
const toScreen = (p: Vec3): [number, number] => [p[0] * 100, -p[1] * 100];
const square = (x0: number, y0: number, size: number, z: number): Vec3[] => [[x0, y0, z], [x0 + size, y0, z], [x0 + size, y0 + size, z], [x0, y0 + size, z]];

describe('the order a figure paints its faces in', () => {
  it('paints a long face in front after a small one behind it, though its middle lies farther', () => {
    const behind = { points: square(0, 0, 0.1, 0.5) };
    const rise = (x: number) => (0.7 * (x + 5)) / 5.2;
    const front = { points: [[-5, 0.04, rise(-5)], [0.2, 0.04, rise(0.2)], [0.2, 0.06, rise(0.2)], [-5, 0.06, rise(-5)]] as Vec3[] };
    const depthOf = (f: { points: Vec3[] }) => f.points.reduce((s, p) => s + p[2], 0) / f.points.length;
    expect(depthOf(front)).toBeLessThan(depthOf(behind));
    const order = paintOrder([front, behind], toward, toScreen);
    expect(order).toEqual([1, 0]);
  });

  it('leaves out the faces of a solid that look away from the eye', () => {
    const top = { points: square(0, 0, 1, 0.01), normal: [0, 0, 1] as Vec3 };
    const bottom = { points: square(0, 0, 1, -0.01), normal: [0, 0, -1] as Vec3 };
    const sheet = { points: square(2, 0, 1, 0) };
    expect(paintOrder([top, bottom, sheet], toward, toScreen).sort()).toEqual([0, 2]);
  });

  it('keeps the order of the middles for faces that do not overlap, and for a face crossing the other\'s plane', () => {
    const a = { points: square(0, 0, 1, 0) }, b = { points: square(3, 0, 1, 1) };
    expect(paintOrder([b, a], toward, toScreen)).toEqual([1, 0]);
    const tilted = { points: [[0, 0, -1], [1, 0, 1], [1, 1, 1], [0, 1, -1]] as Vec3[] };
    const flat = { points: square(0.2, 0.2, 0.6, 0.1) };
    expect(paintOrder([flat, tilted], toward, toScreen)).toHaveLength(2);
  });

  it('paints a stack of plates bottom up whatever order they come in', () => {
    const plates = [0.3, 0.1, 0.2, 0].map((z, k) => ({ points: square(k * 0.05, 0, 1, z), normal: [0, 0, 1] as Vec3 }));
    expect(paintOrder(plates, toward, toScreen)).toEqual([3, 1, 2, 0]);
  });
});
