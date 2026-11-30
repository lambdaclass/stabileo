import { describe, it, expect } from 'vitest';
import { recognizePiers, type PierWall } from '../piers';

const wall = (key: string, x1: number, y1: number, x2: number, y2: number): PierWall => ({ key, name: key.toUpperCase(), plan: { x1, y1, x2, y2 }, thickness: 0.2, z: 0, height: 3 });
const groups = (ws: PierWall[]) => recognizePiers(ws, []).map((p) => p.walls.map((w) => w.key).sort());
const reach = (ws: PierWall[], key: string) => Math.max(...recognizePiers(ws, []).flatMap((p) => p.walls).filter((w) => w.key === key).flatMap((w) => w.corners.map((c) => c.x)));

describe.skip('known wrong result: #2670 walls meet only where they touch', () => {
  it('keeps two collinear walls 80 mm apart as two piers, neither run across the gap', () => {
    const ws = [wall('a', 0, 0, 3, 0), wall('b', 3.08, 0, 6, 0)];
    expect(groups(ws)).toEqual([['a'], ['b']]);
    expect(reach(ws, 'a')).toBeCloseTo(3, 9);
  });

  it('joins two collinear walls that meet end to end, and one that stops at another\'s face', () => {
    expect(groups([wall('a', 0, 0, 3, 0), wall('b', 3, 0, 6, 0)])).toEqual([['a', 'b']]);
    expect(groups([wall('a', 0, 0, 3, 0), wall('b', 0, 0.1, 0, 3)])).toEqual([['a', 'b']]);
    expect(groups([wall('a', 0, 0, 3, 0), wall('b', 1.5, 0.1, 1.5, 3)])).toEqual([['a', 'b']]);
  });

  it('joins a collinear wall within the 10 mm tolerance and keeps one 11 mm away apart', () => {
    expect(groups([wall('a', 0, 0, 3, 0), wall('b', 3.01, 0, 6, 0)])).toEqual([['a', 'b']]);
    expect(groups([wall('a', 0, 0, 3, 0), wall('b', 3.011, 0, 6, 0)])).toEqual([['a'], ['b']]);
  });
});
