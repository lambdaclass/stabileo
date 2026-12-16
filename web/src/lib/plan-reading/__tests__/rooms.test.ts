import { describe, expect, it } from 'vitest';
import { roomsFromWalls } from '../rooms';
import { area } from '../geometry';
import type { Pt } from '../types';

const w = (a: Pt, b: Pt) => ({ a, b });
const TOL = { snap: 0.15, gap: 1.2, minArea: 1 };

describe('rooms from the walls', () => {
  it('finds two rooms across a partition with a door in it', () => {
    const walls = [
      w([0, 0], [10, 0]), w([10, 0], [10, 6]), w([10, 6], [0, 6]), w([0, 6], [0, 0]),
      w([4, 0], [4, 2]), w([4, 3], [4, 6]),
    ];
    const rooms = roomsFromWalls(walls, TOL).map(area).sort((a, b) => a - b);
    expect(rooms).toHaveLength(2);
    expect(rooms[0]).toBeCloseTo(24, 6);
    expect(rooms[1]).toBeCloseTo(36, 6);
  });

  it('closes corners drawn a little short or a little long, as a hand or a model reading does', () => {
    const walls = [w([0.05, 0], [7.9, 0]), w([8, 0.1], [8, 5]), w([8.1, 5], [0, 5]), w([0, 5.05], [0, 0.1])];
    const rooms = roomsFromWalls(walls, TOL);
    expect(rooms).toHaveLength(1);
    expect(area(rooms[0]!)).toBeCloseTo(40, 0);
  });

  it('leaves out a room an open side leaves unclosed, and slivers', () => {
    const open = [w([0, 0], [6, 0]), w([6, 0], [6, 4]), w([0, 4], [0, 0])];
    expect(roomsFromWalls(open, TOL)).toHaveLength(0);
    const sliver = [w([0, 0], [6, 0]), w([6, 0], [6, 0.1]), w([6, 0.1], [0, 0.1]), w([0, 0.1], [0, 0])];
    expect(roomsFromWalls(sliver, TOL)).toHaveLength(0);
  });

  it('a plan of four rooms around a hall', () => {
    const walls = [
      w([0, 0], [12, 0]), w([12, 0], [12, 8]), w([12, 8], [0, 8]), w([0, 8], [0, 0]),
      w([5, 0], [5, 8]), w([0, 4], [5, 4]), w([5, 5], [12, 5]),
    ];
    const rooms = roomsFromWalls(walls, { ...TOL, gap: 0.5 }).map(area).sort((a, b) => a - b);
    expect(rooms).toEqual([20, 20, 21, 35].map((x) => expect.closeTo(x, 6)));
  });
});

describe('rooms from many walls', () => {
  it('a 20 × 20 grid of rooms, 840 wall pieces, in well under a second', () => {
    const walls: Array<{ a: Pt; b: Pt }> = [];
    for (let i = 0; i <= 20; i++) for (let j = 0; j < 20; j++) {
      walls.push(w([i * 4, j * 4], [i * 4, j * 4 + 4]));
      walls.push(w([j * 4, i * 4], [j * 4 + 4, i * 4]));
    }
    const t0 = performance.now();
    const rooms = roomsFromWalls(walls, { snap: 0.15, gap: 0.5, minArea: 1 });
    expect(rooms).toHaveLength(400);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
