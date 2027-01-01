import { describe, expect, it } from 'vitest';
import { EDITIONS_103 } from '../basis';
import { LEAST_FACTOR_103, foundationFactor, pileNormalZone, pileRestHoops, pileRhoLeast } from '../foundation';

describe('INPRES-CIRSOC 103 Parte II, chapter 6', () => {
  it('takes the earthquake to the strength over it, up to an elastic response: R/1.5 in 2021, μ/1.25 in 2005', () => {
    expect(foundationFactor({ edition: '2021', r: 6 }, 3)).toEqual({ value: 3, capped: false });
    expect(foundationFactor({ edition: '2021', r: 6 }, 5)).toEqual({ value: 4, capped: true });
    expect(foundationFactor({ edition: '2005', r: 6 }, 5)).toEqual({ value: 4.8, capped: true });
    expect(foundationFactor({ edition: '2021' }, 7.5)).toEqual({ value: 7.5, capped: false });
    expect(foundationFactor({ edition: '2021', r: 1.5 }, 2)).toEqual({ value: 1, capped: true });
  });

  it('never lowers what the analysis reads', () => {
    for (const edition of EDITIONS_103) for (const r of [undefined, 1, 2, 7]) for (const phi of [0, 0.4, 1, 9]) expect(foundationFactor({ edition, r }, phi).value).toBeGreaterThanOrEqual(1);
    expect(LEAST_FACTOR_103).toBeCloseTo(1.5556, 4);
  });

  it('holds the least steel of a pile, between 2.4/fy up to half a square metre and 1.2/fy from two', () => {
    expect(pileRhoLeast(0.2, 420)).toBeCloseTo(0.005714, 6);
    expect(pileRhoLeast(1, 420)).toBeCloseTo(2400 / (420 * Math.sqrt(2e6)), 9);
    expect(pileRhoLeast(3, 420)).toBeCloseTo(0.002857, 6);
    for (const at of [0.5, 2]) expect(pileRhoLeast(at - 1e-9, 420)).toBeCloseTo(pileRhoLeast(at + 1e-9, 420), 7);
  });

  it('goes on as a column under the hinge zone for three diameters, or as long as that zone', () => {
    expect(pileNormalZone(0.6, 0.6)).toBeCloseTo(1.8, 9);
    expect(pileNormalZone(0.6, 2.4)).toBe(2.4);
  });

  it('spaces the hoops of the rest: D, twelve bars and 60 cm in 2021; the diameter alone in 2005', () => {
    expect(pileRestHoops('2021', 0.5, 16).value).toBeCloseTo(0.192, 9);
    expect(pileRestHoops('2021', 1.2, 32).value).toBeCloseTo(0.384, 9);
    expect(pileRestHoops('2021', 0.8, 60).value).toBe(0.6);
    expect(pileRestHoops('2005', 0.8, 16).value).toBe(0.8);
  });
});
