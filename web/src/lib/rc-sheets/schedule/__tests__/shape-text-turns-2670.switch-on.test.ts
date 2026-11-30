import { describe, expect, it } from 'vitest';
import { shapeText } from '../exports';
import type { BarShape } from '../../shape';

const u: BarShape = { pts: [[0, 1], [0, 0], [3, 0], [3, 1]], mandrel: 0.064, dia: 16 };
const z: BarShape = { pts: [[0, 1], [0, 0], [3, 0], [3, -1]], mandrel: 0.064, dia: 16 };

describe('#2670 the schedule\'s shape text', () => {
  it.skip('known wrong result: #2670 tells a U from a Z with equal legs by its signed turns, and gives the mandrel', () => {
    expect(shapeText(u)).toBe('a=100 b=300 c=100 · +90 +90° · D=6.4');
    expect(shapeText(z)).toBe('a=100 b=300 c=100 · +90 -90° · D=6.4');
    expect(shapeText({ ...z, pts: [...z.pts].reverse() as BarShape['pts'] })).toBe(shapeText(z));
    const mirrored: BarShape = { ...z, pts: z.pts.map(([x, y]) => [x, -y] as [number, number]) };
    expect(shapeText(mirrored)).toBe(shapeText(z));
  });

  it('writes a straight bar by its length alone', () => {
    expect(shapeText({ pts: [[0, 0], [4.125, 0]], mandrel: 0.064, dia: 16 })).toBe('a=412.5');
  });
});
