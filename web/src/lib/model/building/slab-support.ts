/**
 * How a slab rests, read off what is drawn around it now: its sides on beams, walls or the slab next
 * to it, the columns under it, and for a one-way slab whether its joists reach a support at either
 * end. The review, the slab's fold and the plan read it from here.
 */
import type { P2 } from './draw-on-plan';
import { framingAt, slabFraming, type FramingAt, type SlabEdge } from './slab-on-plan';
import { insidePolygon } from './slab-panels';
import type { SlabOutline } from './slab-outlines';

/**
 * - `framed`: every side on something, or a one-way slab with its joists held at both ends;
 * - `freeEdges`: resting on enough, with sides on nothing (an edge to check);
 * - `cantilever`: held along one side only, a balcony;
 * - `onColumns`: no side held, carried by the columns under it, a flat plate;
 * - `joistsLoose`: a one-way slab whose joists reach no support at either end;
 * - `onNothing`: no side held and no column under it.
 */
export type SlabRest = 'framed' | 'freeEdges' | 'cantilever' | 'onColumns' | 'joistsLoose' | 'onNothing';

export interface SlabSupport {
  sides: SlabEdge[];
  held: number;
  free: number;
  columns: number;
  rest: SlabRest;
}

const ONE_WAY = new Set(['joist', 'hollowCore', 'composite']);

/** The axis a one-way slab's joists run along, if it has one. */
export function spanOf(o: { typology?: string }, data: unknown): 'x' | 'y' | null {
  if (!ONE_WAY.has(o.typology ?? '')) return null;
  const d = data as { ribs?: { direction?: 'x' | 'y' }; spanDirection?: 'x' | 'y' } | undefined;
  return d?.ribs?.direction ?? d?.spanDirection ?? null;
}

/** Whether a column's footprint, by its corners, stands under the outline or on its edge. */
function under(corners: readonly P2[], outline: readonly P2[]): boolean {
  const c = { x: corners.reduce((s, p) => s + p.x, 0) / corners.length, y: corners.reduce((s, p) => s + p.y, 0) / corners.length };
  if (insidePolygon(c, outline)) return true;
  return corners.some((p) => insidePolygon(p, outline));
}

/** Whether `q` turns the outline at it: not on the line from `p` to `r`. */
export function isCorner(p: P2, q: P2, r: P2): boolean {
  const L = Math.hypot(r.x - p.x, r.y - p.y);
  return L < 1e-9 || Math.abs((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / L > 1e-3;
}

/** Consecutive sides on one line with the same support, as one side: a wall's top nodes split the outline, not the side. */
function merged(sides: SlabEdge[]): SlabEdge[] {
  if (sides.length < 3) return sides;
  const start = sides.findIndex((e, k) => { const prev = sides[(k + sides.length - 1) % sides.length]!; return prev.support !== e.support || isCorner(prev.a, e.a, e.b); });
  if (start < 0) return sides;
  const out: SlabEdge[] = [];
  for (let i = 0; i < sides.length; i++) {
    const e = sides[(start + i) % sides.length]!, last = out[out.length - 1];
    if (last && last.support === e.support && !isCorner(last.a, e.a, e.b)) out[out.length - 1] = { ...last, b: e.b };
    else out.push({ ...e });
  }
  return out;
}

export function slabSupport(o: Pick<SlabOutline, 'id' | 'pts' | 'z' | 'typology'>, data: unknown, at: FramingAt = framingAt(o.z, o.id)): SlabSupport {
  const sides = merged(slabFraming(o.pts, o.z, { ...at, slabs: at.slabs.filter((s) => s.id !== o.id) }));
  const held = sides.filter((e) => e.support !== 'free').length, free = sides.length - held;
  const columns = at.columns.filter((f) => under(f, o.pts)).length;
  const span = spanOf(o, data);
  const rest = ((): SlabRest => {
    if (span) {
      const d = span === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 };
      const mid = o.pts.reduce((s, p) => s + p.x * d.x + p.y * d.y, 0) / o.pts.length;
      const ends = sides.filter((e) => { const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); return L > 1e-9 && Math.abs((e.b.x - e.a.x) * d.x + (e.b.y - e.a.y) * d.y) / L < Math.SQRT1_2; });
      const at0 = (e: SlabEdge) => ((e.a.x + e.b.x) / 2) * d.x + ((e.a.y + e.b.y) / 2) * d.y < mid;
      const heldLo = ends.some((e) => at0(e) && e.support !== 'free'), heldHi = ends.some((e) => !at0(e) && e.support !== 'free');
      if (!heldLo && !heldHi) return 'joistsLoose';
      if (heldLo !== heldHi) return 'cantilever';
      return 'framed';
    }
    if (held === 0) return columns > 0 ? 'onColumns' : 'onNothing';
    if (held === 1 && columns <= 2) {
      const side = sides.find((e) => e.support !== 'free')!;
      const L = Math.hypot(side.b.x - side.a.x, side.b.y - side.a.y) || 1;
      const off = (p: P2) => Math.abs((p.x - side.a.x) * (side.b.y - side.a.y) - (p.y - side.a.y) * (side.b.x - side.a.x)) / L;
      const onSide = at.columns.filter((f) => under(f, o.pts)).every((f) => f.some((p) => off(p) < 0.6));
      if (onSide) return 'cantilever';
    }
    return free > 0 ? 'freeEdges' : 'framed';
  })();
  return { sides, held, free, columns, rest };
}

/** Every slab's support on a level, the level's framing read once. */
export function slabSupportsAt(z: number, list: ReadonlyArray<Pick<SlabOutline, 'id' | 'pts' | 'z' | 'typology'> & { data?: unknown }>): Map<number, SlabSupport> {
  const at = framingAt(z);
  return new Map(list.filter((o) => Math.abs(o.z - z) < 1e-6).map((o) => [o.id, slabSupport(o, o.data, at)]));
}
