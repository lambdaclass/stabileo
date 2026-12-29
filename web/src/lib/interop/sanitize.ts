import type { Vec3 } from './exchange';

/**
 * Typed reads of data from outside (an add-in's JSON, a file): each returns the value when it has
 * the expected shape and `null` otherwise, so a reader keeps the good items and reports the rest.
 */
export const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;

export function str(v: unknown): string | null { return typeof v === 'string' ? v : null; }
export function optStr(v: unknown): string | undefined { return typeof v === 'string' ? v : undefined; }
export function num(v: unknown): number | null { return finite(v) ? v : null; }
export function optNum(v: unknown): number | undefined { return finite(v) ? v : undefined; }

/** Coordinates and vectors beyond this (m, kN) are not a structure: a damaged file. */
export const LIMIT = 1e7;

export function vec3(v: unknown): Vec3 | null {
  return Array.isArray(v) && v.length === 3 && v.every((c) => finite(c) && Math.abs(c) <= LIMIT) ? [v[0], v[1], v[2]] : null;
}

export function vecs(v: unknown, min = 0): Vec3[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(vec3);
  return out.length >= min && out.every((p): p is Vec3 => p !== null) ? out : null;
}

export function tuple6<T>(v: unknown, ok: (x: unknown) => x is T): [T, T, T, T, T, T] | null {
  return Array.isArray(v) && v.length === 6 && v.every(ok) ? (v as [T, T, T, T, T, T]) : null;
}

export const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

/** The items of a list that read, and how many did not. */
export function items<T>(v: unknown, read: (x: unknown) => T | null): { ok: T[]; dropped: number } {
  if (!Array.isArray(v)) return { ok: [], dropped: v === undefined ? 0 : 1 };
  const ok: T[] = [];
  let dropped = 0;
  for (const x of v) {
    let r: T | null = null;
    try { r = read(x); } catch { r = null; }
    if (r === null) dropped++; else ok.push(r);
  }
  return { ok, dropped };
}

/** Ids made unique: a repeated id gets `~2`, `~3` so no two items share one. */
export function uniqueIds<T extends { id: string }>(list: T[]): T[] {
  const seen = new Map<string, number>();
  return list.map((e) => {
    const n = (seen.get(e.id) ?? 0) + 1;
    seen.set(e.id, n);
    return n === 1 ? e : { ...e, id: `${e.id}~${n}` };
  });
}
