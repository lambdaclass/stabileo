/**
 * Two published ASCE/SEI 7-22 examples:
 * - ICC, "Demystifying Loads for Building Officials" (2024), slides 45-47, taken from example 5.12
 *   of D. Fanella, "Structural Load Determination: 2024 IBC and ASCE/SEI 7-22" (McGraw Hill): a
 *   building 142.5 ft tall, V = 105 mph, exposure B, Kzt = Ke = 1.0. Kz to two decimals and qz to
 *   the tenth of a psf from that Kz, at fifteen heights.
 * - NFBA, Frame Builder vol. 6 no. 4, "ASCE 7-16 vs. ASCE 7-22 snow load example": a ventilated
 *   flat roof with R-25 insulation (Ct = 1.2), Ce = 1.0, Risk Category II, in three cities.
 */
import { describe, expect, it } from 'vitest';
import { kz, velocityPressure } from '../wind';
import { roofSnow7 } from '../snow';
import { FT, MPH, PSF } from '../refs';

const TABLE: ReadonlyArray<[number, number, number]> = [
  [142.5, 1.04, 29.4], [133.0, 1.03, 29.1], [123.5, 1.01, 28.5], [114.0, 0.98, 27.7], [104.5, 0.96, 27.1],
  [95.0, 0.94, 26.5], [85.5, 0.91, 25.7], [76.0, 0.88, 24.8], [66.5, 0.85, 24.0], [57.0, 0.82, 23.1],
  [47.5, 0.78, 22.0], [38.0, 0.73, 20.6], [28.5, 0.68, 19.2], [19.0, 0.61, 17.2], [9.5, 0.57, 16.1],
];

describe('ASCE/SEI 7-22 velocity pressure against the ICC example (V = 105 mph, exposure B)', () => {
  it.each(TABLE)('z = %s ft: Kz = %s, qz = %s psf', (zFt, kzPrinted, qzPrinted) => {
    const k = kz(zFt * FT, 'B');
    expect(Math.abs(k - kzPrinted), `Kz ${k.toFixed(4)}`).toBeLessThanOrEqual(0.005);
    const q = velocityPressure(zFt * FT, { V: 105 * MPH, exposure: 'B', kzt: 1, ke: 1 }) / 1000 / PSF;
    expect(Math.abs(q - qzPrinted), `qz ${q.toFixed(2)} psf`).toBeLessThanOrEqual(0.00256 * 0.005 * 105 * 105 + 0.05);
  });
});

describe('ASCE/SEI 7-22 flat roof snow against the NFBA example (Ct = 1.2, Ce = 1.0)', () => {
  it.each([['Baltimore', 59, 49.6], ['Boston', 65, 54.6], ['Detroit', 37, 31.1]] as const)('%s: pg = %s psf gives pf = %s psf, above the minimum', (_city, pg, pf) => {
    const r = roofSnow7({ pg: pg * PSF, ce: 1, ct: 1.2, riskCategory: 'II', slopeDeg: 0, slippery: false });
    expect(Math.abs(r.pf / PSF - pf)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(r.balanced / PSF - pf)).toBeLessThanOrEqual(0.05);
  });
});
