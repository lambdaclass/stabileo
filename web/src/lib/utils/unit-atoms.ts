/**
 * The one source of conversion factors: each unit of length and of force from its exact
 * definition, and every other unit composed from its own label («kgf/cm²», «tf·m»).
 *
 * A factor is a ratio, so what an exact definition can state exactly is stored exactly:
 * 250 kgf/m is 250 × 9.80665 / 1000 kN/m, not 250 divided by a rounded inverse.
 *
 * Pure.
 */
export type Ratio = readonly [num: number, den: number];

export const LENGTH_UNITS = ['mm', 'cm', 'm', 'in', 'ft'] as const;
export const FORCE_UNITS = ['N', 'kN', 'MN', 'kgf', 'tf', 'lbf', 'kip'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];
export type ForceUnit = (typeof FORCE_UNITS)[number];

/** kN in a kilopound: 1 lbf = 4.4482216152605 N. */
export const KIP_KN = 4.4482216152605;
export const LBF_KN = 4.4482216152605e-3;
/** kN in a tonne-force: 1 kgf = 9.80665 N. */
export const TF_KN = 9.80665;
export const INCH_M = 0.0254;
export const FOOT_M = 0.3048;

/** How many of the unit make one metre. */
const PER_M: Record<LengthUnit, Ratio> = { mm: [1000, 1], cm: [100, 1], m: [1, 1], in: [1, INCH_M], ft: [1, FOOT_M] };
/** How many of the unit make one kilonewton. */
const PER_KN: Record<ForceUnit, Ratio> = { N: [1000, 1], kN: [1, 1], MN: [1, 1000], kgf: [1000, TF_KN], tf: [1, TF_KN], lbf: [1000, KIP_KN], kip: [1, KIP_KN] };

/** Units written with a name of their own, as the composition they stand for. */
const NAMED: Record<string, string> = { MPa: 'MN/m²', kPa: 'kN/m²', psi: 'lbf/in²', ksi: 'kip/in²', psf: 'lbf/ft²', ksf: 'kip/ft²', pcf: 'lbf/ft³' };
const POWERS: Record<string, number> = { '²': 2, '³': 3, '⁴': 4 };

export interface Dimension { force: number; length: number }

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function reduced(num: number, den: number): Ratio {
  if (num === den) return [1, 1];
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) return [num, den];
  const k = gcd(num, den);
  return [num / k, den / k];
}

/** How many of `label` make one of the same quantity in kN and metres, with its dimension; null for a label that is not one. */
export function composedUnit(label: string): { ratio: Ratio; dim: Dimension } | null {
  const [top, bottom, ...more] = (NAMED[label] ?? label).split('/');
  if (more.length) return null;
  let num = 1, den = 1;
  const dim: Dimension = { force: 0, length: 0 };
  for (const [part, sign] of [[top!, 1], [bottom, -1]] as const) {
    if (part === undefined || (sign < 0 && part === 'rad')) continue;
    for (const token of part.split('·')) {
      const power = POWERS[token.slice(-1)] ?? 1, name = power > 1 ? token.slice(0, -1) : token;
      const force = PER_KN[name as ForceUnit], length = PER_M[name as LengthUnit], r = Object.hasOwn(PER_KN, name) ? force : Object.hasOwn(PER_M, name) ? length : null;
      if (!r) return null;
      dim[Object.hasOwn(PER_KN, name) ? 'force' : 'length'] += sign * power;
      for (let k = 0; k < power; k++) { num *= sign > 0 ? r[0] : r[1]; den *= sign > 0 ? r[1] : r[0]; }
    }
  }
  return { ratio: reduced(num, den), dim };
}

/** `ratio` for a quantity stored in a unit `k` times the kN–metre one (stress is kept in MPa: 1000 kN/m²). */
export const scaled = ([num, den]: Ratio, k: number): Ratio => reduced(num * k, den);
