/**
 * ASCE/SEI 7-22 live load reduction and strength combinations against published sources:
 * - ENERCALC, "Live Load Reduction Verification Example" (2026), ASCE 7-22: an interior column,
 *   AT = 570 ft², L0 = 80 psf, KLL = 4: L = 45.13 psf.
 * - Missouri S&T, CE 5260 problem 2.12: a column of 240 ft², KLL AT = 960 ft², office L0 = 50 psf:
 *   L = 36.71 psf.
 * - ICC, "Demystifying Loads for Building Officials" (2024), slide 62: the strength combinations
 *   of §2.3.1 as ASCE 7-22 prints them, eqs. 1a to 7.
 */
import { describe, expect, it } from 'vitest';
import { reduceAsce7 } from '../live-loads';
import { FT, PSF } from '../refs';
import { loadCodeFor } from '../../families';
import type { CombinationCode } from '../../families/load-codes';
import type { CombinationInputs } from '../../cirsoc101/combinations';

const column = (atFt2: number, loPsf: number) => reduceAsce7({
  loKNm2: loPsf * PSF, tributaryAreaM2: atFt2 * FT * FT, elementKind: 'interiorColumn', floorsSupported: 1,
  noReduction: false, publicAssembly: false, passengerGarage: false,
}).lKNm2 / PSF;

describe('§4.7.2, L = L0 (0.25 + 15/√(KLL AT))', () => {
  it('ENERCALC: 570 ft², 80 psf → 45.13 psf', () => expect(Math.abs(column(570, 80) - 45.13)).toBeLessThanOrEqual(0.05));
  it('Missouri S&T: 240 ft², 50 psf → 36.71 psf', () => expect(Math.abs(column(240, 50) - 36.71)).toBeLessThanOrEqual(0.05));
});

describe('§2.3.1 as printed by the ICC (Lo above 100 psf, so L keeps 1.0 in eqs. 3 to 6)', () => {
  const basis = loadCodeFor('asce7-22-basis') as CombinationCode;
  const labels = (lo: number) => {
    const ci: CombinationInputs = { present: { L: true, Lr: true, S: true, R: false, W: true, E: true, F: false, H: false }, maxLoKNm2: lo };
    return basis.strength(ci).combinations.map((c) => c.label);
  };

  it('eqs. 1a to 7, every alternative of each', () => {
    expect(labels(6)).toEqual(expect.arrayContaining([
      '1.4 D',
      '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 L + 0.3 S',
      '1.2 D + 1.6 Lr + 1.0 L', '1.2 D + 1.6 Lr + 0.5 W', '1.2 D + 1.0 S + 1.0 L', '1.2 D + 1.0 S + 0.5 W',
      '1.2 D + 1.0 W + 1.0 L + 0.5 Lr', '1.2 D + 1.0 W + 1.0 L + 0.3 S',
      '0.9 D + 1.0 W',
      '1.2 D + 1.0 E + 1.0 L + 0.15 S',
      '0.9 D + 1.0 E',
    ]));
  });

  it('exception 1: L at 0.5 in eqs. 3, 4 and 6 where L0 is 100 psf or less', () => {
    expect(labels(2.4)).toEqual(expect.arrayContaining(['1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.0 S + 0.5 L', '1.2 D + 1.0 W + 0.5 L + 0.5 Lr', '1.2 D + 1.0 E + 0.5 L + 0.15 S']));
    expect(labels(2.4)).not.toContain('1.2 D + 1.0 W + 1.0 L + 0.5 Lr');
  });
});
