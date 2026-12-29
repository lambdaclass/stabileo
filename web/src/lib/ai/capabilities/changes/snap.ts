import { supportDofs3D } from '../../../engine/support-dofs-3d';
import type { Support } from '../../../store/model.svelte';
import { AiActionError, promptLine } from '../limits';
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

const NUMBERED = ['nodes', 'elements', 'materials', 'sections', 'supports', 'connectors', 'groups', 'footings'] as const;
/** The highest id each kind has had while a model is edited. */
const used = new WeakMap<Json, Map<string, number>>();
const idsOf = (snap: Json, key: string): number[] => entries(snap, key).map(([id]) => id);
const shellIds = (snap: Json): number[] => SHELLS.flatMap((k) => idsOf(snap, k));
const loadIds = (snap: Json): number[] => loadsOf(snap).map((l) => idOf(l.data.id));

/** The ids the model has now are never given again in this edit: what stood on something taken out must not pass to what is added after it. */
export function keepIds(snap: Json, rows: Readonly<Record<'loadCases' | 'combinations' | 'soils', number[]>>): void {
  const top = used.get(snap) ?? new Map<string, number>();
  const raise = (key: string, ids: number[]) => top.set(key, Math.max(top.get(key) ?? 0, nextOf(ids) - 1));
  for (const key of NUMBERED) raise(key, idsOf(snap, key));
  raise('shells', shellIds(snap));
  raise('loads', loadIds(snap));
  for (const [key, ids] of Object.entries(rows)) raise(key, ids);
  used.set(snap, top);
}
const after = (snap: Json, key: string, ids: number[]): number => nextOf([...ids, used.get(snap)?.get(key) ?? 0]);
export const nextIn = (snap: Json, key: string): number => after(snap, key, idsOf(snap, key));
/** The next id of the kinds kept as plain rows, given the ones there now. */
export const nextRow = (snap: Json, key: 'loadCases' | 'combinations' | 'soils', ids: number[]): number => after(snap, key, ids);
export const nextShell = (snap: Json): number => after(snap, 'shells', shellIds(snap));
export const nextLoad = (snap: Json): number => after(snap, 'loads', loadIds(snap));

/** A name as it is written, without case, accents or doubled spaces. */
export const asWritten = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase().replace(/\s+/g, ' ');

/** The rows a name stands for: the ones written so, and only without any, the ones the model was shown under that name (`fold`). "Case #1" is shown as "Case 1", which may also be another row's own name. */
export function rowsNamed<T>(rows: readonly T[], asked: string, nameOf: (row: T) => unknown): T[] {
  const named = (as: (s: string) => string) => rows.filter((r) => { const n = nameOf(r); return typeof n === 'string' && as(n) === as(asked); });
  const written = named(asWritten);
  return written.length ? written : named(fold);
}

/** A name as it is compared: as the model is shown it (`promptLine`), without case or accents. */
export const fold = (s: string): string => promptLine(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const alike = (a: unknown, b: unknown) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b)));
export const SECTION_IS = ['a', 'iy', 'iz', 'rotation'] as const;

/** The section or material of these fields: the one there of that name and those values, or a new one. */
export function placeRow(snap: Json, key: 'sections' | 'materials', fields: Data, compare: readonly string[]): number {
  const name = fold(String(fields.name)), turned = (k: string, v: unknown) => (k === 'rotation' ? Number(v ?? 0) : v);
  const hit = entries(snap, key).find(([, d]) => fold(String(d.name)) === name && compare.every((k) => alike(turned(k, d[k]), turned(k, fields[k]))));
  if (hit) return hit[0];
  const id = nextIn(snap, key);
  append(snap, key, [id, { ...fields, id }]);
  return id;
}

/** Whether a support carries weight, which a node only held sideways does not. */
export function bears(s: Data, space: boolean): boolean {
  if (s.type === 'spring' || s.type === 'spring3d') return Number(s.kz ?? 0) > 0 || (!space && Number(s.ky ?? 0) > 0);
  try { return supportDofs3D(s as unknown as Support, !space).rz; } catch { return true; }
}
/** The nodes that rest on a support. */
export const bearings = (snap: Json, space: boolean): Set<number> => new Set(entries(snap, 'supports').filter(([, s]) => bears(s, space)).map(([, s]) => idOf(s.nodeId)));
