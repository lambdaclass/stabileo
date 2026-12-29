/** Reading the bars drawn in 3D: their diameters, the box round them, the part of them inside a section box, and the one under the pointer. */
import { bar3dLength, type Rebar3d, type V3 } from './rebar-3d-geometry';

export interface Box3 { min: V3; max: V3 }
export interface Ray { o: V3; d: V3 }
export interface DiameterTotal { dia: number; bars: number; weight: number }

const STEEL = 7850;
export const barWeight = (b: Pick<Rebar3d, 'segments' | 'mandrel' | 'dia'>): number => bar3dLength(b) * STEEL * Math.PI * (b.dia / 2000) ** 2;

/** Every diameter drawn, the thinnest first, with its bars and their weight, kg. */
export function diameterTotals(bars: readonly Rebar3d[]): DiameterTotal[] {
  const by = new Map<number, DiameterTotal>();
  for (const b of bars) {
    const t = by.get(b.dia) ?? { dia: b.dia, bars: 0, weight: 0 };
    t.bars++; t.weight += barWeight(b);
    by.set(b.dia, t);
  }
  return [...by.values()].sort((p, q) => p.dia - q.dia);
}

export function barBounds(bars: readonly Pick<Rebar3d, 'segments'>[]): Box3 | null {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const b of bars) for (const seg of b.segments) for (const p of seg) for (let i = 0; i < 3; i++) {
    if (p[i]! < min[i]!) min[i] = p[i]!;
    if (p[i]! > max[i]!) max[i] = p[i]!;
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}

/** The share of each side a section box keeps, 0 to 1 from the low end, as a box in the model. */
export type BoxShare = Array<[number, number]>;
export const WHOLE: BoxShare = [[0, 1], [0, 1], [0, 1]];
const MARGIN = 0.05;
export function boxAt(bounds: Box3, share: BoxShare): Box3 {
  const side = (i: number, u: number) => bounds.min[i]! - MARGIN + u * (bounds.max[i]! - bounds.min[i]! + 2 * MARGIN);
  return { min: [0, 1, 2].map((i) => side(i, share[i]![0])) as V3, max: [0, 1, 2].map((i) => side(i, share[i]![1])) as V3 };
}

/** The part of a leg inside the box, or null with none. */
export function clipLeg(a: V3, b: V3, box: Box3): [V3, V3] | null {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i]! - a[i]!;
    if (Math.abs(d) < 1e-12) { if (a[i]! < box.min[i]! || a[i]! > box.max[i]!) return null; continue; }
    const u = (box.min[i]! - a[i]!) / d, v = (box.max[i]! - a[i]!) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return null;
  }
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return [at(t0), at(t1)];
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** How near a ray (unit `d`) passes a leg, m, and how far along the ray. */
export function rayToLeg(ray: Ray, a: V3, b: V3): { dist: number; along: number } {
  const e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w: V3 = [a[0] - ray.o[0], a[1] - ray.o[1], a[2] - ray.o[2]];
  const ee = dot(e, e), de = dot(ray.d, e), dw = dot(ray.d, w), ew = dot(e, w), den = ee - de * de;
  let u = den > 1e-12 * Math.max(1, ee) ? (de * dw - ew) / den : 0;
  u = Math.min(1, Math.max(0, u));
  let along = dw + u * de;
  if (along < 0) { along = 0; u = ee > 1e-12 ? Math.min(1, Math.max(0, -ew / ee)) : 0; }
  const p: V3 = [w[0] + u * e[0] - along * ray.d[0], w[1] + u * e[1] - along * ray.d[1], w[2] + u * e[2] - along * ray.d[2]];
  return { dist: Math.sqrt(dot(p, p)), along };
}

/**
 * The bar a pointer is on: of those the ray crosses, the nearest to the eye; with none crossed, the
 * one passing closest within `reach(along)`, the pointer's tolerance at that depth, m.
 */
export function pickBar<T extends Pick<Rebar3d, 'segments' | 'dia'>>(bars: readonly T[], ray: Ray, reach: (along: number) => number, box: Box3 | null = null): T | null {
  let hit: T | null = null, hitAlong = Infinity, near: T | null = null, nearness = 1;
  for (const b of bars) {
    const r = b.dia / 2000;
    for (const seg of b.segments) for (let i = 1; i < seg.length; i++) {
      const leg = box ? clipLeg(seg[i - 1]!, seg[i]!, box) : [seg[i - 1]!, seg[i]!] as const;
      if (!leg) continue;
      const { dist, along } = rayToLeg(ray, leg[0], leg[1]);
      if (dist <= r) { if (along < hitAlong) { hit = b; hitAlong = along; } continue; }
      const n = (dist - r) / Math.max(1e-9, reach(along));
      if (n < nearness) { near = b; nearness = n; }
    }
  }
  return hit ?? near;
}

const sameSet = (a: Rebar3d, b: Rebar3d) => a.element === b.element && a.kind === b.kind && a.tone === b.tone && a.mark === b.mark && a.set === b.set && a.dia === b.dia;
/** The bars of the same set as one: those a mark or a spacing of its element stands for. */
export const setOf = (bars: readonly Rebar3d[], bar: Rebar3d): Rebar3d[] => bars.filter((b) => sameSet(b, bar));
