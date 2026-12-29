export type SiteClass716 = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const SITE_CLASSES_716: readonly SiteClass716[] = ['A', 'B', 'C', 'D', 'E', 'F'];
/** A site coefficient by class and column; null where the code prints none. */
export type SiteTable = Readonly<Record<SiteClass716, readonly (number | null)[]>>;

export const SS_COLUMNS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5] as const;
export const S1_COLUMNS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6] as const;

/** Section 11.4.4: the class taken with the soil unknown keeps Fa not below 1.2. */
export const DEFAULT_SITE_FA_MIN = 1.2;

/** A row of the tables at x, constant beyond its ends and linear between columns (note a); null where a bracketing cell is. */
export function along(columns: readonly number[], row: readonly (number | null)[], x: number): number | null {
  if (x <= columns[0]!) return row[0]!;
  if (x >= columns[columns.length - 1]!) return row[row.length - 1]!;
  const k = columns.findIndex((c) => x <= c);
  const a = row[k - 1], b = row[k];
  if (a == null || b == null) return null;
  return a + ((b - a) * (x - columns[k - 1]!)) / (columns[k]! - columns[k - 1]!);
}

export interface Spectrum716 { fa: number; fv: number; sms: number; sm1: number; sds: number; sd1: number; ts: number }

/** SMS = Fa SS and SM1 = Fv S1, and two thirds of them. */
export function spectrum716(ss: number, s1: number, fa: number, fv: number): Spectrum716 {
  const sms = fa * ss, sm1 = fv * s1;
  const sds = (2 / 3) * sms, sd1 = (2 / 3) * sm1;
  return { fa, fv, sms, sm1, sds, sd1, ts: sds > 0 ? sd1 / sds : 0 };
}
