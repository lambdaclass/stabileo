/**
 * The equivalent seismic load example of a Toros University lecture (eşdeğer deprem yükü, 49
 * slides): a three-storey residential RC frame (BKS 3, I = 1.0), DD-2 spectrum from the AFAD map
 * with SDS = 0.683 and SD1 = 0.197, TA = 0.058 s, TB = 0.288 s, ductile RC frames with R = 8 and
 * D = 3, T = 0.47979 s, total mass 88.58 t, storeys of 3 m. It finds VtE = 44.60 kN (SAP2000
 * 44.68), ΔFN = 1.0035 kN and storey forces of 7.31, 14.62 and 22.65 kN.
 */
import { describe, expect, it } from 'vitest';
import { baseShear, saR, storeyForces, type Spectrum } from '../tbdy-spectrum';

const G = 9.81;
const S: Spectrum = { ss: 0, s1: 0, fs: 1, f1: 1, sds: 0.683, sd1: 0.197, ta: 0.2 * 0.197 / 0.683, tb: 0.197 / 0.683, tl: 6 };
const T = 0.47979;

describe('TBDY 2018 equivalent seismic load against a worked example', () => {
  it('TA = 0.2 SD1/SDS and TB = SD1/SDS: 0.058 and 0.288 s', () => {
    expect(S.ta).toBeCloseTo(0.058, 3);
    expect(S.tb).toBeCloseTo(0.288, 3);
  });

  it('SaR = (SD1/T)/(R/I) and VtE = mt SaR g = 44.60 kN, above 0.04 mt I SDS g = 23.74 kN', () => {
    const sar = saR(T, S, 8, 3, 1);
    expect(sar).toBeCloseTo(0.197 / T / 8, 12);
    const { vt, minimumGoverns } = baseShear(88.58 * G, sar, 1, 0.683);
    expect(minimumGoverns).toBe(false);
    expect(vt).toBeCloseTo(44.6, 2);
    expect(0.04 * 88.58 * G * 0.683).toBeCloseTo(23.74, 2);
  });

  it('ΔFN = 0.0075 N VtE at the top, the rest by wi Hi: 7.31, 14.62 and 22.65 kN', () => {
    const wh = [88.96, 177.92, 263.44];
    const levels = [3, 6, 9].map((h, i) => ({ h, w: wh[i]! / h }));
    const { forces, deltaFN } = storeyForces(levels, 44.6);
    expect(deltaFN).toBeCloseTo(1.0035, 10);
    [7.31, 14.62, 22.65].forEach((f, i) => expect(Math.abs(forces[i]! - f), `storey ${i + 1}, printed from rounded intermediate values`).toBeLessThanOrEqual(0.02));
  });
});
