import type { BuildingElement } from '../building';
import { boundsOf, type Bounds } from '../solids';
import type { SteelModel } from '../steel/types';

/** What is drawn of a building: all but what was hidden, or only what was asked for. */
export interface Showing { only: ReadonlySet<string> | null; hidden: ReadonlySet<string> }
export const ALL_SHOWN: Showing = { only: null, hidden: new Set() };
export const isShown = (s: Showing, id: string): boolean => (!s.only || s.only.has(id)) && !s.hidden.has(id);

/** A bar with the joints that hold it, and a joint with the bars it holds. */
export function withItsOwn(ids: Iterable<string>, m: SteelModel | null): Set<string> {
  const out = new Set(ids);
  if (!m) return out;
  const asked = new Set(out);
  for (const j of m.joints) { const bars = [j.on, ...j.bars].filter((b): b is string => !!b); if (asked.has(j.id)) bars.forEach((b) => out.add(b)); else if (bars.some((b) => asked.has(b))) out.add(j.id); }
  return out;
}
/** Hides a joint with the last of its bars. */
export function goneWith(ids: Iterable<string>, hidden: ReadonlySet<string>, m: SteelModel | null): Set<string> {
  const out = new Set([...hidden, ...ids]);
  for (const j of m?.joints ?? []) if (!out.has(j.id) && [j.on, ...j.bars].every((b) => !b || out.has(b))) out.add(j.id);
  return out;
}

const PLAY = 0.03;
const meets = (a: Bounds, b: Bounds) => [0, 1, 2].every((k) => a.min[k]! <= b.max[k]! + PLAY && b.min[k]! <= a.max[k]! + PLAY);
const around = (pts: readonly (readonly number[])[], r: number): Bounds => ({ min: [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!)) - r) as Bounds['min'], max: [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)) + r) as Bounds['max'] });
/** What was asked for and all that touches it. */
export function grown(only: ReadonlySet<string>, elements: readonly BuildingElement[], m: SteelModel | null): Set<string> {
  const own = withItsOwn(withItsOwn(only, m), m), boxes = new Map<string, Bounds>();
  for (const e of elements) { const b = boundsOf(e.solids); if (b) boxes.set(e.uid, b); }
  for (const b of m?.bars.values() ?? []) boxes.set(b.id, around([b.a, b.b], 0.05));
  const from = [...only].flatMap((id) => boxes.get(id) ?? []);
  for (const [id, b] of boxes) if (!own.has(id) && from.some((f) => meets(f, b))) own.add(id);
  return withItsOwn(own, null);
}
