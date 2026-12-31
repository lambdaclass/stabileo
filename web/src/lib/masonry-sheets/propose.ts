/** What the masonry sheets try, lightest first, and how a wall's rows add up to a verdict. */
import { worstStatus, type CheckRow, type DesignStatus } from '../design-contract';

export const BARS: readonly (readonly [number, number])[] = [[4, 8], [4, 10], [4, 12], [6, 12], [4, 16], [6, 16], [8, 16], [6, 20], [8, 20]];
export const DEPTHS = [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6] as const;
export const LAYERS: readonly (readonly [number, number, number])[] = [[1, 6, 0.2], [2, 6, 0.2], [2, 6, 0.15], [2, 8, 0.2], [2, 8, 0.15], [2, 10, 0.2], [2, 10, 0.15], [2, 12, 0.2], [2, 12, 0.15], [2, 12, 0.1]];

export const passes = (rows: readonly CheckRow[], keys: RegExp) => rows.filter((r) => keys.test(r.titleKey ?? '')).every((r) => r.ratio !== null && r.ratio <= 1 + 1e-9);
/** The first candidate that passes, or the last with none that does. */
export function first<T>(candidates: readonly T[], ok: (c: T) => boolean): { value: T; found: boolean } {
  const hit = candidates.find(ok);
  return hit === undefined ? { value: candidates[candidates.length - 1]!, found: false } : { value: hit, found: true };
}

export function governingRow(rows: readonly CheckRow[]): CheckRow | null {
  return rows.reduce<CheckRow | null>((a, r) => (r.ratio !== null && (a === null || r.ratio > (a.ratio ?? -1)) ? r : a), null);
}
export function verdict(rows: CheckRow[]): { rows: CheckRow[]; status: DesignStatus; ratio: number | null; governing: CheckRow | null } {
  const governing = governingRow(rows);
  return { rows, status: rows.length ? worstStatus(rows.map((r) => r.status)) : 'notVerified', governing, ratio: governing?.ratio ?? null };
}
