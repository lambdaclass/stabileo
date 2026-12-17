import type { SteelProfile } from './steel-profiles';
import { FAMILY_CLASSIFICATION } from './section-catalog';

export type CatalogueKey = 'a' | 'iy' | 'iz';
export type CatalogueVerification = 'verified' | 'partial' | 'toVerify';

export const BASE_TOLERANCE = 0.01;

export const FAMILY_ALLOWANCE: Partial<Record<SteelProfile['family'], Partial<Record<CatalogueKey, number>>>> = {
  // IS 808:1989 computes its angles for a toe it leaves "reasonably square" (is-sections.ts).
  ISA: { a: 0.03, iy: 0.043, iz: 0.043 },
  // IRAM-IAS U 500-558 prints areas to three figures on 1–3 cm² legs, and its radii sit in merged cells (iram-angles.ts).
  L: { a: 0.021 },
  // IRAM-IAS U 500-561 likewise; the inertias were integrated with a toe the table does not give (iram-tees.ts).
  T: { a: 0.019, iy: 0.019, iz: 0.019 },
};

export const PRINTED_AS_IS: Readonly<Record<string, Partial<Record<CatalogueKey, number>>>> = {
  // GB/T 706: the b and c I-beams' weak-axis inertia steps by a constant (gb-sections.ts).
  I25b: { iz: 0.04 }, I28b: { iz: 0.042 }, I32b: { iz: 0.038 }, I32c: { iz: 0.065 },
  I56b: { iz: 0.046 }, I56c: { iz: 0.05 }, I63b: { iz: 0.024 }, I63c: { iz: 0.042 },
  // GB/T 706: [25b and [25c strong axis, [28c and [32c weak axis (gb-sections.ts).
  '[25b': { iy: 0.027 }, '[25c': { iy: 0.053 }, '[28c': { iz: 0.016 }, '[32c': { iz: 0.026 },
  // IS 808, 1989 and 2021 alike (is-sections.ts).
  'ISLB 250': { iz: 0.035 }, 'ISLB 275': { iz: 0.034 }, 'ISLB 300': { iz: 0.035 }, 'ISLB 325': { iz: 0.037 },
  'ISLB 350': { iz: 0.02 }, 'ISSC 250': { iz: 0.017 },
};

export const NOMINAL_CEILING: Partial<Record<SteelProfile['family'], number>> = {
  W: 0.056, C: 0.048, AISCPIPE: 0.035, AISCHP: 0.03, M: 0.022, AISCWT: 0.017, AISCW: 0.015, HP: 0.014,
};

export function printedPrecision(v: number): number {
  const text = String(v);
  if (v === 0 || !Number.isFinite(v) || /e/i.test(text)) return 0;
  if (text.includes('.')) return (0.5 * 10 ** -text.split('.')[1]!.length) / Math.abs(v);
  let n = Math.round(Math.abs(v)), zeros = 0;
  while (n > 0 && n % 10 === 0) { n /= 10; zeros++; }
  return (0.5 * 10 ** zeros) / Math.abs(v);
}

/** Checked by `catalogue-geometry.test.ts` against the engine's outline of every drawable profile. */
export function profileVerification(p: Pick<SteelProfile, 'family' | 'name'>): CatalogueVerification {
  const fidelity = FAMILY_CLASSIFICATION[p.family].fidelity;
  if (fidelity === 'propertiesOnly') return 'toVerify';
  if (fidelity === 'nominalDimensions' || p.name in PRINTED_AS_IS) return 'partial';
  return 'verified';
}
