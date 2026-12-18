/**
 * FEMA P-2192-V1 (2020 NEHRP Provisions Design Examples, on ASCE/SEI 7-22), example 7.5: a
 * six-storey steel building with special concentrically braced frames, R = 6, Ie = 1.0,
 * SDS = 1.2, SD1 = 0.70, storeys of 12 ft, 828 kips at the roof and 1,570 at each floor. Step 2
 * takes Ta = 0.020 (72)^0.75 = 0.49 s and V = 0.200 (8,678) = 1,736 kips; Table 7-6 distributes it.
 */
import { describe, expect, it } from 'vitest';
import { PERIOD_PARAMETERS, distributionExponent, responseCoefficient, verticalDistribution } from '../seismic';

const FT = 0.3048;
const LEVELS = [12, 24, 36, 48, 60, 72].map((h, i) => ({ h, w: i === 5 ? 828 : 1570 }));
const CVX = [0.055, 0.110, 0.165, 0.220, 0.275, 0.174];
const FX = [96, 191, 287, 382, 478, 302];

describe('ASCE/SEI 7-22 equivalent lateral force procedure against FEMA P-2192-V1 example 7.5', () => {
  const { ct, x } = PERIOD_PARAMETERS.other!;
  const ta = ct * Math.pow(72 * FT, x);
  const w = LEVELS.reduce((s, l) => s + l.w, 0);

  it('Ta = Ct hn^x of Table 12.8-2, in SI: 0.49 s', () => {
    expect(ta).toBeCloseTo(0.02 * Math.pow(72, 0.75), 3);
    expect(Math.round(ta * 100) / 100).toBe(0.49);
  });

  it('Cs = SDS/(R/Ie) = 0.200 governs, and V = 1,736 kips on W = 8,678', () => {
    const cs = responseCoefficient({ sds: 1.2, sd1: 0.7, r: 6, ie: 1, t: ta, tl: 8 });
    expect(w).toBe(8678);
    expect(cs.governs).toBe('sds');
    expect(cs.cs).toBeCloseTo(0.2, 12);
    expect(Math.round(cs.cs * w)).toBe(1736);
  });

  it('Table 7-6: k = 1, Cvx and Fx at each level', () => {
    const k = distributionExponent(ta);
    expect(k).toBe(1);
    const v = responseCoefficient({ sds: 1.2, sd1: 0.7, r: 6, ie: 1, t: ta, tl: 8 }).cs * w;
    const f = verticalDistribution(LEVELS, v, k);
    f.forEach((fx, i) => {
      expect(Math.abs(fx - FX[i]!), `level ${i + 2}: ${fx.toFixed(1)} kips`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(fx / v - CVX[i]!), `Cvx at level ${i + 2}`).toBeLessThanOrEqual(0.0005);
    });
  });
});
