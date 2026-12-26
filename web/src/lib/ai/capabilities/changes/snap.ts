import { AiActionError } from '../limits';
import { asU64, type Json } from '../snapshot-json';

export type Data = Record<string, unknown>;
export type Entry = [number, Data];
export type P3 = [number, number, number];
export interface LoadEntry { type: string; data: Data }

export function plain<T = Data>(snap: Json, key: string): readonly T[] {
  const v = snap[key];
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new AiActionError(`snapshot.${key} must be an array`);
  return v as T[];
}
export const entries = (snap: Json, key: string): readonly Entry[] => plain<Entry>(snap, key);
export const loadsOf = (snap: Json): readonly LoadEntry[] => plain<LoadEntry>(snap, 'loads');
export function append(snap: Json, key: string, row: Entry | LoadEntry | Data): void { snap[key] = [...plain<unknown>(snap, key), row]; }

export const idOf = (v: unknown): number => asU64(v) ?? -1;
export const pointOf = (d: Data): P3 => [Number(d.x ?? 0), Number(d.y ?? 0), Number(d.z ?? 0)];
export const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const size = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
export const along = (o: P3, u: P3, t: number): P3 => [o[0] + u[0] * t, o[1] + u[1] * t, o[2] + u[2] * t];

export const SHELLS = ['quads', 'plates'] as const;
export const nodeMap = (snap: Json): Map<number, P3> => new Map(entries(snap, 'nodes').map(([id, d]) => [id, pointOf(d)]));
export const nextOf = (ids: Iterable<number>): number => { let max = 0; for (const i of ids) if (i > max) max = i; return max + 1; };
export const nextIn = (snap: Json, key: string): number => nextOf(entries(snap, key).map(([id]) => id));
export const nextShell = (snap: Json): number => nextOf(SHELLS.flatMap((k) => entries(snap, k).map(([id]) => id)));
export const nextLoad = (snap: Json): number => nextOf(loadsOf(snap).map((l) => idOf(l.data.id)));

export const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase().replace(/\s+/g, ' ');
