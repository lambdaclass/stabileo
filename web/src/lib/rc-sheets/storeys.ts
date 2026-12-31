/**
 * The storey a member is read in, as drawings mark them: «s/P0» holds the columns and walls that
 * stand on P0 and the beams, slabs and punching joints of the floor they carry, P1; what stands at
 * the lowest level, a ground beam or a footing, is in the foundations. `order` is the levels from
 * the lowest up.
 *
 * A stair's landing, the wall cut at it and the wall over a door start between two floors: they
 * belong to the storey they stand in, `mid`, and are no storey of their own.
 */
import type { SheetFamily } from './types';

/** The foundations' storey: below every level. */
export const FOUNDATIONS = '§foundations';

export type StoreyFamily = SheetFamily | 'line' | 'footing' | 'pier';

/** The storey each level between floors belongs to, by its name. */
export type MidStorey = Readonly<Record<string, string>>;

/** A level this far under a floor or less is the floor, m. */
const AT_FLOOR = 0.05;

/**
 * The storey each of `named` stands in, by elevation. Above the last floor it is the last one's up
 * to the tallest storey's height, a roof's machine room; higher, or with a single floor to go by,
 * the floors declared do not reach it and it keeps its own name.
 */
export function midStoreys(named: ReadonlyArray<{ name: string; z: number }>, floors: ReadonlyArray<{ name: string; z: number }>): MidStorey {
  const up = [...floors].sort((p, q) => p.z - q.z), last = up[up.length - 1];
  const tallest = Math.max(0, ...up.slice(1).map((f, i) => f.z - up[i]!.z));
  const out: Record<string, string> = {};
  for (const { name, z } of named) {
    if (!last || !Number.isFinite(z) || z > last.z + tallest + AT_FLOOR) continue;
    out[name] = up.filter((f) => f.z <= z + AT_FLOOR).pop()?.name ?? FOUNDATIONS;
  }
  return out;
}

/** The floors alone, from the lowest up. */
export const floorsOf = (rows: { levels?: readonly string[]; mid?: MidStorey }): string[] => (rows.levels ?? []).filter((l) => rows.mid?.[l] === undefined);

const standing = (f: StoreyFamily) => f === 'column' || f === 'wall' || f === 'pier';

/** The storey a member of `family` at `level` is read in: its own level for what stands on it, the one below for a floor's members. */
export function storeyOf(family: StoreyFamily, level: string | undefined, order: readonly string[], mid: MidStorey = {}): string {
  if (family === 'footing') return FOUNDATIONS;
  if (!level) return '';
  if (mid[level] !== undefined) return mid[level];
  if (standing(family)) return level;
  const i = order.indexOf(level);
  return i > 0 ? order[i - 1]! : i === 0 ? FOUNDATIONS : level;
}

/** The level a family's members of a storey stand at, or carry: the inverse of `storeyOf`. */
export function levelOfStorey(family: StoreyFamily, storey: string, order: readonly string[]): string | undefined {
  if (standing(family)) return storey === FOUNDATIONS ? undefined : storey;
  if (storey === FOUNDATIONS) return order[0];
  const i = order.indexOf(storey);
  return i >= 0 ? order[i + 1] : storey;
}

/** Storeys from the foundations up; those the order does not know after, as they came. */
export function storeysUp(storeys: Iterable<string>, order: readonly string[]): string[] {
  const at = (s: string) => (s === FOUNDATIONS ? -1 : order.includes(s) ? order.indexOf(s) : Infinity);
  return [...new Set(storeys)].sort((a, b) => at(a) - at(b) || a.localeCompare(b, undefined, { numeric: true }));
}

/** A storey as drawings write it: «s/P0», or the foundations' name. */
export const storeyLabel = (s: string, t: (key: string) => string): string => (s === FOUNDATIONS ? t('rcSheets.storey.foundations') : s ? `s/${s}` : '—');
