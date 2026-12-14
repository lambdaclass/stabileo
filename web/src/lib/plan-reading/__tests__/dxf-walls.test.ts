import { describe, it, expect } from 'vitest';
import { wallsFromFaces, type FaceSeg } from '../dxf-walls';

const s = (ax: number, ay: number, bx: number, by: number): FaceSeg => ({ a: [ax, ay], b: [bx, by] });
const len = (w: { a: number[]; b: number[] }) => Math.hypot(w.b[0]! - w.a[0]!, w.b[1]! - w.a[1]!);

describe('walls drawn by their faces', () => {
  it('pairs a long face with every piece across it, cut at a junction and a door, on the axis and with its thickness', () => {
    const faces = [s(0, 0, 10, 0), s(0, 0.15, 3, 0.15), s(3.15, 0.15, 6, 0.15), s(7, 0.15, 10, 0.15)];
    const { walls, leftover, pairedShare } = wallsFromFaces(faces);
    expect(walls).toHaveLength(3);
    for (const w of walls) {
      expect(w.a[1]).toBeCloseTo(0.075, 9);
      expect(w.b[1]).toBeCloseTo(0.075, 9);
      expect(w.thicknessM).toBeCloseTo(0.15, 9);
    }
    expect(walls.reduce((t, w) => t + len(w), 0)).toBeCloseTo(8.85, 9);
    expect(leftover.map(len).reduce((t, l) => t + l, 0)).toBeCloseTo(1.15, 9);
    expect(pairedShare).toBeGreaterThan(0.85);
  });

  it('pairs each face with the nearest one across, not a farther wall', () => {
    const { walls } = wallsFromFaces([s(0, 0, 4, 0), s(0, 0.12, 4, 0.12), s(0, 0.45, 4, 0.45), s(0, 0.57, 4, 0.57)]);
    expect(walls.map((w) => +w.thicknessM.toFixed(2)).sort()).toEqual([0.12, 0.12]);
  });

  it('leaves the end caps and a lone line over, and reads faces drawn the other way round', () => {
    const { walls, leftover } = wallsFromFaces([s(0, 0, 5, 0), s(5, 0.2, 0, 0.2), s(0, 0, 0, 0.2), s(5, 0, 5, 0.2), s(0, 3, 4, 3)]);
    expect(walls).toHaveLength(1);
    expect(len(walls[0]!)).toBeCloseTo(5, 9);
    expect(leftover).toHaveLength(3);
  });

  it('finds the faces of a wall at any angle, across the wrap of the angle at a half turn', () => {
    const c = Math.cos(0.01), n = Math.sin(0.01);
    const { walls } = wallsFromFaces([s(0, 0, 5 * c, 5 * n), s(5 * c - 0.15 * n, 5 * n + 0.15 * c, -0.15 * n, 0.15 * c), s(0, 10, 5, 10 - 0.001), s(0, 10.15, 5, 10.15 + 0.001)]);
    expect(walls).toHaveLength(2);
  });
});
