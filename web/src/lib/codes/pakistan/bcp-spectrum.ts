import type { PkSiteClass } from './inputs';

const SS_COLUMNS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5] as const;
const S1_COLUMNS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6] as const;
/** Table 1613.2.3(1); null where note b sends to ASCE 7-16 Section 11.4.8. */
export const FA: Readonly<Record<PkSiteClass, readonly (number | null)[]>> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  B: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
  C: [1.3, 1.3, 1.2, 1.2, 1.2, 1.2],
  D: [1.6, 1.4, 1.2, 1.1, 1.0, 1.0],
  E: [2.4, 1.7, 1.3, null, null, null],
  F: [null, null, null, null, null, null],
};
/** Table 1613.2.3(2). */
export const FV: Readonly<Record<PkSiteClass, readonly (number | null)[]>> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  B: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  C: [1.5, 1.5, 1.5, 1.5, 1.5, 1.4],
  D: [2.4, 2.2, 2.0, 1.9, 1.8, 1.7],
  E: [4.2, 3.3, 2.8, 2.4, 2.2, 2.0],
  F: [null, null, null, null, null, null],
};

/** A row of the tables at x, constant beyond its ends and linear between columns (note a); null where a bracketing cell is. */
function along(columns: readonly number[], row: readonly (number | null)[], x: number): number | null {
  if (x <= columns[0]!) return row[0]!;
  if (x >= columns[columns.length - 1]!) return row[row.length - 1]!;
  const k = columns.findIndex((c) => x <= c);
  const a = row[k - 1], b = row[k];
  if (a == null || b == null) return null;
  return a + ((b - a) * (x - columns[k - 1]!)) / (columns[k]! - columns[k - 1]!);
}

export const siteFa = (site: PkSiteClass, ss: number): number | null => along(SS_COLUMNS, FA[site], ss);
export const siteFv = (site: PkSiteClass, s1: number): number | null => along(S1_COLUMNS, FV[site], s1);

/** Section 1613.2.3: Site Class D taken by default, with the soil unknown, keeps Fa not below 1.2. */
export const DEFAULT_D_FA_MIN = 1.2;

export interface PkSpectrum { fa: number; fv: number; sms: number; sm1: number; sds: number; sd1: number; ts: number; faFromC: boolean }

/**
 * Eqs. 16-20 to 16-23. Site Class E with SS of 1.0 or more takes Site Class C's Fa (ASCE 7-16 Section 11.4.8,
 * exception 1); Site Class F, and E where the table has no cell otherwise, need the site response.
 */
export function pkSpectrum(site: PkSiteClass, ss: number, s1: number, defaultD: boolean): PkSpectrum | 'siteResponse' {
  if (site === 'F') return 'siteResponse';
  const faFromC = site === 'E' && ss >= 1.0;
  let fa = faFromC ? siteFa('C', ss) : siteFa(site, ss);
  const fv = siteFv(site, s1);
  if (fa === null || fv === null) return 'siteResponse';
  if (site === 'D' && defaultD) fa = Math.max(fa, DEFAULT_D_FA_MIN);
  const sms = fa * ss, sm1 = fv * s1;
  const sds = (2 / 3) * sms, sd1 = (2 / 3) * sm1;
  return { fa, fv, sms, sm1, sds, sd1, ts: sds > 0 ? sd1 / sds : 0, faFromC };
}

/**
 * ASCE 7-16 Section 11.4.8 for the equivalent lateral force without a site response: on Site Class D with S1 of
 * 0.2 or more, Cs of Eq. 12.8-2 up to 1.5 Ts and 1.5 times Eq. 12.8-3 or 12.8-4 beyond (exception 2); on Site Class E
 * with S1 of 0.2 or more, only up to Ts (exception 3).
 */
export function siteSpecificException(site: PkSiteClass, s1: number): 'dRule' | 'eRule' | null {
  if (s1 < 0.2) return null;
  return site === 'D' ? 'dRule' : site === 'E' ? 'eRule' : null;
}
