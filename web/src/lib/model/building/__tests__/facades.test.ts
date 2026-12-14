import { describe, it, expect } from 'vitest';
import { wallLines } from '../facades';

describe('walls read off a template\'s layer', () => {
  it('pairs the two faces of a wall into its axis, as thick as they are apart, and keeps a lone line as a wall of the given thickness', () => {
    const walls = wallLines([
      [{ x: 0, y: 0 }, { x: 6, y: 0 }], [{ x: 0.5, y: 0.2 }, { x: 6, y: 0.2 }],
      [{ x: 0, y: 3 }, { x: 0, y: 6 }],
    ], 0.15);
    expect(walls).toHaveLength(2);
    const pair = walls.find((w) => Math.abs(w.width - 0.2) < 1e-9)!;
    expect(pair.a.y).toBeCloseTo(0.1, 9);
    expect(pair.a.x).toBeCloseTo(0.5, 9);
    expect(pair.b.x).toBeCloseTo(6, 9);
    expect(walls.find((w) => Math.abs(w.width - 0.15) < 1e-9)).toBeDefined();
  });

  it('reads a plan of thousands of lines at once, pairing the faces of each wall', () => {
    const segs: Array<[{ x: number; y: number }, { x: number; y: number }]> = [];
    for (let k = 0; k < 2000; k++) { const y = k * 1.5; segs.push([{ x: 0, y }, { x: 5, y }], [{ x: 5, y: y + 0.15 }, { x: 0, y: y + 0.15 }]); }
    const t0 = performance.now();
    const walls = wallLines(segs, 0.15);
    expect(performance.now() - t0, 'well under a second').toBeLessThan(800);
    expect(walls).toHaveLength(2000);
    expect(walls.every((w) => Math.abs(w.width - 0.15) < 1e-9)).toBe(true);
  });
});
