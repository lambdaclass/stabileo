import { describe, it, expect } from 'vitest';
import { zeroMoments } from '../elevation-layout';

const span = { name: 'V1', x0: 0, x1: 6, b: 0.2, h: 0.5 };
const at = (x: number, pos: number, neg: number) => ({ x, pos, neg, phiPos: 1, phiNeg: 1 });

describe('zero-moment dimensions are only those the envelope establishes', () => {
  it.skip('known wrong result: #2670 gives none for a simply supported span sampled at its ends and middle', () => {
    expect(zeroMoments({ spans: [span], envelope: [at(0, 0, 0), at(3, 90, 0), at(6, 0, 0)] })).toEqual([]);
  });

  it.skip('known wrong result: #2670 places an unestablished zero at the station where the moment is known to vanish, not halfway to it', () => {
    const z = zeroMoments({ spans: [span], envelope: [at(0, 0, 0), at(1, 0, 0), at(3, 90, 0), at(6, 0, 0)] }).filter((k) => k.sign === 'pos');
    expect(z).toEqual([{ axis: 0, x: 1, sign: 'pos' }]);
  });

  it('keeps the zero the two stations on the loaded side extrapolate to', () => {
    const z = zeroMoments({ spans: [span], envelope: [at(0, 0, 100), at(1, 0, 30), at(2, 0, 0), at(6, 0, 0)] }).filter((k) => k.sign === 'neg');
    expect(z).toHaveLength(1);
    expect(z[0]!.x).toBeCloseTo(1 + 30 / 70, 12);
  });
});
