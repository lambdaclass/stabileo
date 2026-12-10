/**
 * A slip-critical bolt (CIRSOC 301 J.3.8 and J.3.9): pretensioned to the minimum of Table J.3.1,
 * and held to what keeps its plates from slipping, φ·μ·Du·hf·Tb per slip plane, with φ = 1.00
 * for standard holes, Du = 1.13 and hf = 1.0. A bolt that is not of a high-strength grade cannot
 * be pretensioned and is left as it is.
 */
import type { FeBoltInput } from './types';

/** Minimum bolt pretension Tb, kN, by diameter (mm), for A325 and A490 (Table J.3.1M). */
const PRETENSION: Record<'A325' | 'A490', Record<number, number>> = {
  A325: { 12: 49, 16: 91, 20: 142, 22: 176, 24: 205, 27: 267, 30: 326, 36: 475 },
  A490: { 12: 61, 16: 114, 20: 179, 22: 221, 24: 257, 27: 334, 30: 408, 36: 595 },
};
const MU = { A: 0.3, B: 0.5 } as const;
const DU = 1.13, HF = 1, PHI = 1;

/** The minimum pretension of a bolt, kN, or null for a grade that is not pretensioned. */
export function pretension(diameterMm: number, yieldKPa: number): number | null {
  const grade = yieldKPa >= 800e3 ? 'A490' : yieldKPa >= 600e3 ? 'A325' : null;
  return grade ? PRETENSION[grade][Math.round(diameterMm)] ?? null : null;
}

export function slipCritical(b: FeBoltInput, surface: 'A' | 'B'): FeBoltInput {
  if (b.anchored) return b;
  const tb = pretension(b.diameter * 1000, b.yieldStress);
  if (tb === null) return b;
  return { ...b, preload: tb, slip: { resistance: PHI * MU[surface] * DU * HF * tb, planes: 1, duTb: DU * tb } };
}
