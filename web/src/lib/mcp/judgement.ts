/**
 * How a number someone reported is compared with Stabileo's. The tolerance belongs to the quantity
 * asked about: a relative one on its own value, an absolute one in its own unit given by the
 * caller, and the engine's proven bound on that very number when there is one. `agrees` means
 * |claimed − value| ≤ allowed.total, with no exception; nothing else in the model widens it. A
 * relative tolerance of 100 % or more would accept zero and the opposite sign: what falls inside it
 * is `inconclusive`. An absolute tolerance as large as the value, and small against the largest
 * quantity of its kind, says the caller reads it as zero, and an agreement inside it is one, with a
 * note; one that is not small there would accept most of the results, and is `inconclusive` too.
 */

export type Verdict = 'agrees' | 'inconclusive' | 'opposite_sign' | 'disagrees' | 'not_comparable';

export interface Judgement {
  verdict: Verdict;
  difference: number;
  relative_difference: number | null;
  allowed: { relative: number; absolute: number; numerical_bound: number; total: number };
  /** Below this |value| the computation cannot tell the number from zero: the proven bound, or without one an estimate of floating-point noise. */
  resolution: { value: number; source: 'certificate' | 'floating_point_estimate' };
  sign_differs: boolean;
  near_zero: boolean;
  /** The tolerance reaches past zero: it would accept 0 and the opposite sign too, so an agreement says little about the sign. */
  tolerance_admits_opposite_sign: boolean;
  reason?: 'invalid_result' | 'below_resolution' | 'not_finite';
  /** For a disagreement caused only by the tolerance being smaller than the difference: the tolerance_abs that would accept the claim. */
  tolerance_abs_needed?: number;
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
  /** The largest quantity of the same kind in the same result: only the estimate of floating-point noise is taken from it. */
  scale: number;
  /** The result is not an equilibrium (no convergence): nothing is compared. */
  invalid?: string;
}

/** Relative floating-point noise of a solved result, against its largest quantity of the same kind. */
export const NOISE = 1e-12;
/** An absolute tolerance up to this share of the largest quantity of its kind can read a smaller value as zero. */
export const ZERO_SHARE = 0.01;
/** The smallest normal double: anything below is subnormal and carries no information. */
const TINY = 2.2250738585072014e-308;

export function judge(i: JudgeInput): Judgement {
  const certified = i.bound !== null && Number.isFinite(i.bound) && i.bound >= 0;
  const numerical = certified ? (i.bound as number) : 0;
  const relative = (i.tolerancePct / 100) * Math.abs(i.value);
  const absolute = Math.max(0, i.toleranceAbs);
  const total = Math.max(relative, absolute) + numerical;
  const difference = i.claimed - i.value;
  const relDiff = i.value !== 0 ? difference / Math.abs(i.value) : null;
  const scale = Math.max(Number.isFinite(i.scale) ? Math.abs(i.scale) : 0, Math.abs(i.value));
  const resolution = certified
    ? { value: Math.max(numerical, TINY), source: 'certificate' as const }
    : { value: Math.max(NOISE * scale, TINY), source: 'floating_point_estimate' as const };
  const zero = resolution.value;
  const nearZero = Math.abs(i.value) <= zero;
  const allowed = { relative, absolute, numerical_bound: numerical, total };
  const admits = total >= Math.abs(i.value) && Math.abs(i.value) > zero;
  const base = { difference, relative_difference: relDiff, allowed, resolution, near_zero: nearZero, tolerance_admits_opposite_sign: admits };
  const signDiffers = Math.abs(i.claimed) > zero && Math.abs(i.value) > zero && Math.sign(i.claimed) !== Math.sign(i.value);

  if (!Number.isFinite(i.value) || !Number.isFinite(i.claimed)) return { ...base, verdict: 'not_comparable', sign_differs: false, reason: 'not_finite', note: 'one of the numbers is not finite' };
  if (i.invalid) return { ...base, verdict: 'not_comparable', sign_differs: false, reason: 'invalid_result', note: i.invalid };
  if (Math.abs(difference) <= total) {
    const readAsZero = absolute + numerical >= Math.abs(i.value) && absolute <= ZERO_SHARE * scale;
    if ((signDiffers || admits) && !readAsZero) {
      return {
        ...base, verdict: 'inconclusive', sign_differs: signDiffers,
        note: signDiffers
          ? `Inside the tolerance only because it (±${total.toPrecision(3)}) is larger than the value itself: the claim has the OPPOSITE SIGN of Stabileo's ${i.value.toPrecision(6)}. Check the sign convention, or give a tolerance smaller than the value.`
          : `The tolerance given (±${total.toPrecision(3)}) is as large as the value itself (${i.value.toPrecision(6)}): it would accept zero and the opposite sign too, so the claim is neither confirmed nor refuted. Give a tolerance smaller than the value.`,
      };
    }
    const note = signDiffers
      ? `Agrees only because tolerance_abs (±${absolute.toPrecision(3)}) is larger than Stabileo's value: both read as zero to within it, and the claim has the OPPOSITE SIGN of Stabileo's ${i.value.toPrecision(6)}.`
      : admits ? `Both read as zero to within tolerance_abs (±${absolute.toPrecision(3)}), which is as large as Stabileo's value (${i.value.toPrecision(6)}): this agreement says nothing about the sign.` : undefined;
    return { ...base, verdict: 'agrees', sign_differs: signDiffers, ...(note ? { note } : {}) };
  }
  const needed = Math.abs(difference) - numerical;
  if (!certified && Math.abs(i.value) <= zero && Math.abs(i.claimed) <= zero) {
    return {
      ...base, verdict: 'not_comparable', sign_differs: false, reason: 'below_resolution', tolerance_abs_needed: needed,
      note: `Both numbers are below what this computation resolves (about ${zero.toPrecision(2)} for this result, with no certificate), so neither their sign nor their difference means anything; the tolerance given is smaller than that. A tolerance_abs of ${needed.toPrecision(2)} or more accepts the claim.`,
    };
  }
  if (signDiffers && Math.abs(Math.abs(i.claimed) - Math.abs(i.value)) <= total) {
    return { ...base, verdict: 'opposite_sign', sign_differs: true, note: 'The magnitudes match and the signs do not: check the sign convention of the program that gave the claim' };
  }
  if (nearZero) {
    return {
      ...base, verdict: 'disagrees', sign_differs: signDiffers, tolerance_abs_needed: needed,
      note: absolute === 0 ? 'Stabileo\'s value is zero to within its precision, so a relative tolerance says nothing: give tolerance_abs to judge a small claim' : 'Stabileo\'s value is zero to within its precision and the claim is outside tolerance_abs',
    };
  }
  return { ...base, verdict: 'disagrees', sign_differs: signDiffers, ...(signDiffers ? { note: 'The signs differ and so do the magnitudes' } : {}) };
}
