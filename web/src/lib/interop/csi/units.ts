import { FOOT_M, INCH_M, KIP_KN, LBF_KN, TF_KN } from '../../utils/unit-atoms';

/** kN per force unit and metres per length unit, as SAP2000 and ETABS name them (`CurrUnits`, `UNITS`). */
const FORCE: Record<string, number> = {
  N: 1e-3, KN: 1, MN: 1e3, KGF: TF_KN / 1000, TONF: TF_KN, TON: TF_KN, LB: LBF_KN, LBF: LBF_KN, KIP: KIP_KN,
};
const LENGTH: Record<string, number> = { MM: 1e-3, CM: 1e-2, M: 1, IN: INCH_M, INCH: INCH_M, FT: FOOT_M };

export interface CsiUnits {
  /** kN per unit of force. */
  F: number;
  /** Metres per unit of length. */
  L: number;
  /** Fahrenheit, so a temperature difference is 5/9 of a kelvin. */
  fahrenheit: boolean;
  label: string;
}

export const SI_UNITS: CsiUnits = { F: 1, L: 1, fahrenheit: false, label: 'KN, m, C' };

/** `"Kip, in, F"` or the three words of an ETABS `UNITS` line; null when a word is not a unit. */
export function csiUnits(force: string, length: string, temperature = 'C'): CsiUnits | null {
  const F = FORCE[force.trim().toUpperCase()];
  const L = LENGTH[length.trim().toUpperCase()];
  if (F === undefined || L === undefined) return null;
  return { F, L, fahrenheit: temperature.trim().toUpperCase() === 'F', label: `${force.trim()}, ${length.trim()}, ${temperature.trim()}` };
}

export function parseCurrUnits(text: string): CsiUnits | null {
  const [f, l, t] = text.split(',').map((s) => s.trim());
  return f && l ? csiUnits(f, l, t ?? 'C') : null;
}

/**
 * SI factor of a unit as a results table writes it: `KN-m` is kN·m, `Kip-in` 0.113 kN·m, `mm`
 * a thousandth of a metre, `Radians` 1, `Degrees` π/180, `sec` 1. Null for a unit not known.
 */
export function unitFactor(unit: string): number | null {
  const u = unit.trim().toUpperCase().replace(/·/g, '-');
  if (!u || u === 'UNITLESS') return 1;
  if (/^(RAD|RADIANS?)$/.test(u)) return 1;
  if (/^(DEG|DEGREES?)$/.test(u)) return Math.PI / 180;
  if (/^(SEC|S|SECONDS?)$/.test(u)) return 1;
  let k = 1;
  for (const part of u.split(/[-*]/)) {
    const f = FORCE[part] ?? LENGTH[part];
    if (f === undefined) return null;
    k *= f;
  }
  return k;
}
