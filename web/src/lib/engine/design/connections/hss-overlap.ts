/**
 * Overlapped K and N joints between hollow sections: where the toes of the two branches cross, and the
 * strength of a rectangular pair, which CIRSOC 302-2005 (Tabla 9.4.9) and AISC 360-10 (Table K2.2)
 * write alike, φ = 0,95 included. Units: mm, MPa; strengths in N.
 */
import type { HssBranch, HssTrussInput } from './hss-truss';

const rad = (deg: number) => (deg * Math.PI) / 180;
const footprint = (b: HssBranch) => (b.D ?? b.H!) / Math.sin(rad(b.theta));
const depthOf = (i: HssTrussInput) => (i.shape === 'round' ? i.chord.D! : i.chord.H!);

/** The distance the axes cross from the chord's face, over the gap per unit of it. */
const reach = (i: HssTrussInput) => {
  const [a, b] = i.branches.map((x) => rad(x.theta)) as [number, number];
  return Math.sin(a + b) / (Math.sin(a) * Math.sin(b));
};

/** Gap (negative: overlap) and eccentricity of a K joint, each from the other where it is not stated; axes crossing on the chord's when neither is. */
export function gapAndEccentricity(i: HssTrussInput): { gap: number; e: number } {
  if (i.branches.length !== 2) return { gap: i.gap ?? 0, e: i.e ?? 0 };
  const half = i.branches.reduce((s, b) => s + footprint(b) / 2, 0), k = reach(i), depth = depthOf(i);
  if (i.gap !== undefined) return { gap: i.gap, e: i.e ?? (k > 1e-9 ? (i.gap + half) / k - depth / 2 : 0) };
  const e = i.e ?? 0;
  return { gap: (e + depth / 2) * k - half, e };
}

export interface Overlap {
  /** The branch cut over the other: the thinner, then the weaker, then the narrower (CIRSOC 302 9.4.1 (l), (m)). */
  over: HssBranch; under: HssBranch;
  /** Overlapped length on the chord, mm, and its share of the overlapping branch's footprint, %. */
  q: number; ratio: number;
}

/** The overlap of a K joint whose gap is negative; null when the branches stand apart. */
export function overlapOf(i: HssTrussInput): Overlap | null {
  if (i.joint !== 'K' || i.branches.length !== 2) return null;
  const { gap } = gapAndEccentricity(i);
  if (gap >= 0) return null;
  const size = (b: HssBranch) => b.D ?? b.B!;
  const [over, under] = [...i.branches].sort((a, b) => a.t - b.t || a.Fy - b.Fy || size(a) - size(b) || footprint(b) - footprint(a)) as [HssBranch, HssBranch];
  return { over, under, q: -gap, ratio: (-gap / footprint(over)) * 100 };
}

/** A round branch on a rectangular chord counts as a square one of side π·Db/4. */
export const flatOf = (b: HssBranch) => (b.D ? { B: (Math.PI * b.D) / 4, H: (Math.PI * b.D) / 4 } : { B: b.B!, H: b.H! });

const areaOf = (b: HssBranch) => (b.D ? Math.PI * (b.D - b.t) * b.t : b.B! * b.H! - (b.B! - 2 * b.t) * (b.H! - 2 * b.t));

/** Design strengths of both branches of an overlapped rectangular K: the overlapping one by uneven load, the other by the same efficiency. */
export function overlapStrengths(i: HssTrussInput, o: Overlap): { over: number; under: number; bei: number; beiOv: number } {
  const c = i.chord, b = o.over, j = o.under, f = flatOf(b), fj = flatOf(j);
  const bei = Math.min((10 / (c.B! / c.t)) * ((c.Fy * c.t) / (b.Fy * b.t)) * f.B, f.B);
  const beiOv = Math.min((10 / (fj.B / j.t)) * ((j.Fy * j.t) / (b.Fy * b.t)) * f.B, f.B);
  const walls = 2 * f.H - 4 * b.t;
  const perimeter = o.ratio < 50 ? (o.ratio / 50) * walls + bei + beiOv : o.ratio <= 80 ? walls + bei + beiOv : walls + f.B + beiOv;
  const over = 0.95 * b.Fy * b.t * perimeter;
  return { over, under: over * ((areaOf(j) * j.Fy) / (areaOf(b) * b.Fy)), bei, beiOv };
}
