/**
 * How a number someone reported is compared with Stabileo's. The tolerance belongs to the quantity
 * asked about: a relative one on its own value, an absolute one in its own unit given by the
 * caller, and the engine's proven bound on that very number when there is one. Nothing else in
 * the model widens it, so a large reaction elsewhere cannot hide an error in a small one.
 */

export type Verdict = 'agrees' | 'opposite_sign' | 'disagrees' | 'not_comparable';

export interface Judgement {
  verdict: Verdict;
  difference: number;
  relative_difference: number | null;
  allowed: { relative: number; absolute: number; numerical_bound: number; total: number };
  sign_differs: boolean;
  near_zero: boolean;
  note?: string;
}

export interface JudgeInput {
  claimed: number;
  value: number;
  /** Percent of |value|. */
  tolerancePct: number;
  /** In the quantity's unit; 0 when the caller gave none. */
  toleranceAbs: number;
  /** The engine's proven bound on |exact − value|, when certified. */
  bound: number | null;
  /** The largest quantity of the same kind in the same result: only the floor of floating-point noise is taken from it. */
  scale: number;
  /** The result is not an equilibrium (no convergence): nothing is compared. */
  invalid?: string;
}

const NOISE = 1e-9;

export function judge(i: JudgeInput): Judgement {
  const numerical = i.bound !== null && Number.isFinite(i.bound) ? i.bound : 0;
  const relative = (i.tolerancePct / 100) * Math.abs(i.value);
  const absolute = Math.max(0, i.toleranceAbs);
  const total = Math.max(relative, absolute) + numerical;
  const difference = i.claimed - i.value;
  const relDiff = i.value !== 0 ? difference / Math.abs(i.value) : null;
  const zero = Math.max(numerical, NOISE * i.scale);
  const nearZero = Math.abs(i.value) <= zero;
  const allowed = { relative, absolute, numerical_bound: numerical, total };
  const base = { difference, relative_difference: relDiff, allowed, near_zero: nearZero };
  if (i.invalid) return { ...base, verdict: 'not_comparable', sign_differs: false, note: i.invalid };
  const signDiffers = Math.sign(i.claimed) !== Math.sign(i.value) && Math.abs(i.claimed) > zero + absolute && Math.abs(i.value) > zero + absolute;
  if (nearZero) {
    if (Math.abs(i.claimed) <= zero + absolute) return { ...base, verdict: 'agrees', sign_differs: false, note: 'Stabileo\'s value is zero to within its precision; the claim is within the absolute tolerance of zero' };
    return { ...base, verdict: 'disagrees', sign_differs: false, note: absolute === 0 ? 'Stabileo\'s value is zero to within its precision, so a relative tolerance says nothing: give tolerance_abs to judge a small claim' : 'Stabileo\'s value is zero to within its precision and the claim is outside tolerance_abs' };
  }
  if (signDiffers) {
    const magnitudes = Math.abs(Math.abs(i.claimed) - Math.abs(i.value)) <= total;
    return { ...base, verdict: magnitudes ? 'opposite_sign' : 'disagrees', sign_differs: true, note: magnitudes ? 'The magnitudes match and the signs do not: check the sign convention of the program that gave the claim' : 'The signs differ and so do the magnitudes' };
  }
  return { ...base, verdict: Math.abs(difference) <= total ? 'agrees' : 'disagrees', sign_differs: false };
}
