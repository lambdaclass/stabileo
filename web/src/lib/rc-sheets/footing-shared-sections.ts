import { grow, type Rect } from './footing-mechanics';
import type { FootingAction } from './footing-types';

/** Another load on the footing a column punches: its area and its action in the combination. */
export interface OtherLoad { name?: string; area: Rect; a: FootingAction }

const bound = (r: Rect, o: Rect): Rect => ({ x0: Math.min(r.x0, o.x0), x1: Math.max(r.x1, o.x1), y0: Math.min(r.y0, o.y0), y1: Math.max(r.y1, o.y1) });
const overlap = (r: Rect, o: Rect): boolean => r.x1 - o.x0 > 1e-6 && o.x1 - r.x0 > 1e-6 && r.y1 - o.y0 > 1e-6 && o.y1 - r.y0 > 1e-6;
const middle = (r: Rect) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });

/**
 * A section with every load it holds. A column's concrete does not shear through, so a section that
 * would cross one passes `past` it on the far side and holds it whole. `inside` are the loads held
 * besides the column's own, `loaded` the rectangle round them all.
 */
export function holding(rect: Rect, area: Rect, others: readonly OtherLoad[], past: number): { rect: Rect; loaded: Rect; inside: number[] } {
  let r = rect, loaded = area;
  const inside = new Set<number>();
  for (let grew = true; grew;) {
    grew = false;
    for (const [i, o] of others.entries()) if (!inside.has(i) && overlap(r, o.area)) { inside.add(i); r = bound(r, grow(o.area, past)); loaded = bound(loaded, o.area); grew = true; }
  }
  return { rect: r, loaded, inside: [...inside].sort((a, b) => a - b) };
}

/** The rectangle round a column and those whose sections at `off` overlap its own, one after another: they are punched together too (C 13.2.7.2). Itself where none does. */
export function groupedArea(area: Rect, others: readonly OtherLoad[], off: number): Rect {
  let r = area;
  for (let grew = true; grew;) {
    grew = false;
    for (const o of others) { const b = bound(r, o.area); if (overlap(grow(r, off), grow(o.area, off)) && (b.x0 < r.x0 || b.x1 > r.x1 || b.y0 < r.y0 || b.y1 > r.y1)) { r = b; grew = true; } }
  }
  return r;
}

/** The action of a column and the loads held with it, as one at the middle of the rectangle round them, `stub` below its node. */
export function actingTogether(a: FootingAction, at: { x: number; y: number }, stub: number, held: readonly OtherLoad[], loaded: Rect): { a: FootingAction; at: { x: number; y: number } } {
  const c = middle(loaded), sum = { ...a, N: 0, Mx: 0, My: 0, Vx: 0, Vy: 0 };
  for (const q of [{ a, at }, ...held.map((o) => ({ a: o.a, at: middle(o.area) }))]) {
    sum.N += q.a.N;
    sum.My += q.a.My + stub * q.a.Vx + q.a.N * (q.at.x - c.x);
    sum.Mx += q.a.Mx - stub * q.a.Vy - q.a.N * (q.at.y - c.y);
  }
  return { a: sum, at: c };
}
