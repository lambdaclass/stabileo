import { describe, it, expect } from 'vitest';
import { hookedStraight, developedLength, type BarShape } from '../../shape';
import { lapped } from '../pieces';
import { STOCK } from '../../column-run';

const bar = (len: number): BarShape => hookedStraight(0, len, 0, 16, 0.096, [false, false], 1, 0);
const fits = (s: BarShape) => (developedLength(s) + s.laps!.count * s.laps!.length) / (s.laps!.count + 1) <= STOCK + 1e-9;

describe('#2670 a lapped run is cut into as many pieces as it takes to fit the stock bar', () => {
  it.skip('known wrong result: #2670 a 450 m run lapped 1 m needs 41 pieces of at most 12 m, not 40 of 12.225 m', () => {
    const s = lapped(bar(450), 1);
    expect(s.laps!.count + 1).toBe(41);
    expect(fits(s)).toBe(true);
  });

  it.skip('known wrong result: #2670 every length up to and past that run takes the fewest pieces that fit', () => {
    for (const L of [12.5, 23, 23.6, 24, 100, 449, 451, 1000]) {
      const s = lapped(bar(L), 0.6);
      const n = s.laps!.count + 1;
      expect(fits(s)).toBe(true);
      expect((developedLength(s) + (n - 2) * 0.6) / (n - 1)).toBeGreaterThan(STOCK + 1e-9);
    }
  });
});
