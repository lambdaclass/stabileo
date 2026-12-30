import type { ColumnCase } from '../column-row';
import type { PlaneTuple } from './section';

/**
 * A column's demands in the plane they act in. A disc has the same second moment about every axis, so
 * the moments about its two axes add as vectors at each section, and with them the shears.
 */
export interface RoundPlane {
  /** kN: the larger axial force of the storey and, where given, the least and the dead load's share. */
  pu: number; puMin?: number; puD?: number;
  /** kN·m: the larger end moment, and the smaller one signed, + where both bend the column the same way. */
  m2: number; m1: number;
  /** The two ends with their own axial forces, and the peaks between them. */
  ends: [PlaneTuple, PlaneTuple]; inner: PlaneTuple[];
  /** kN. */
  v: number;
}

export function planeOf(cs: ColumnCase): RoundPlane {
  const top = Math.hypot(cs.mxTop, cs.myTop), bottom = Math.hypot(cs.mxBot, cs.myBot);
  const [bx, by, sx, sy] = top >= bottom ? [cs.mxTop, cs.myTop, cs.mxBot, cs.myBot] : [cs.mxBot, cs.myBot, cs.mxTop, cs.myTop];
  const m2 = Math.max(top, bottom), small = Math.min(top, bottom);
  // What the smaller end moment has out of the plane of the larger one counts as bending the column the same way.
  const along = m2 > 1e-9 ? (bx * sx + by * sy) / m2 : 0, across = Math.sqrt(Math.max(0, small * small - along * along));
  return {
    pu: cs.pu, ...(cs.puMin !== undefined ? { puMin: cs.puMin } : {}), ...(cs.puD !== undefined ? { puD: cs.puD } : {}),
    m2, m1: Math.min(small, along + across),
    ends: [{ pu: cs.puTop ?? cs.puMin ?? cs.pu, m: top }, { pu: cs.puBottom ?? cs.pu, m: bottom }],
    inner: (cs.inner ?? []).map((q) => ({ pu: q.pu, m: Math.hypot(q.mx, q.my) })),
    v: Math.hypot(cs.vx ?? 0, cs.vy ?? 0),
  };
}

/** The axial forces a slender storey is checked at with its magnified moment: the larger, and the least where it differs. */
export const axialsOf = (p: RoundPlane): number[] => (p.puMin !== undefined && p.puMin < p.pu - 1e-9 ? [p.pu, p.puMin] : [p.pu]);

/** The end moments with their second order over the first-order ones, each of these at least `floor`. */
export function secondOrderShare(cs: ColumnCase, magnified: RoundPlane, floor: number, slender: number): number {
  if (cs.pu <= 0) return 1;
  const first = cs.first ?? cs;
  const top = Math.max(Math.hypot(first.mxTop, first.myTop), floor, 1e-9), bottom = Math.max(Math.hypot(first.mxBot, first.myBot), floor, 1e-9);
  return Math.max(1, magnified.ends[0].m / top, magnified.ends[1].m / bottom, slender / Math.max(top, bottom));
}

/** At most six demands that bound the others: the most and the least compression, the moment, the largest eccentricity. */
export function governing(tuples: readonly PlaneTuple[]): PlaneTuple[] {
  if (tuples.length <= 6) return [...tuples];
  const by = (f: (t: PlaneTuple) => number) => tuples.reduce((a, t) => (f(t) > f(a) ? t : a));
  return [...new Set([by((t) => t.pu), by((t) => -t.pu), by((t) => t.m), by((t) => t.m / Math.max(Math.abs(t.pu), 1)), by((t) => t.m - t.pu * 1e-3), by((t) => t.m + t.pu * 1e-3)])];
}
