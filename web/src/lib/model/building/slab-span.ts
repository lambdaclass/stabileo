/**
 * The direction a slab's system runs in plan: a joist slab's joists, a hollow-core floor's planks,
 * a composite deck's ribs, a waffle's first family of ribs. Kept as an angle from the X axis, in
 * degrees within [0, 180); an older slab that only said `x` or `y` reads as 0 or 90. The design,
 * which reads the panel's rows along an axis, takes the axis nearer the angle.
 */
import type { P2 } from './draw-on-plan';
import { axisName } from '../../axes/display';

/** The typologies whose system runs in a direction: one way, or a waffle's two ways turned together. */
export const SPANNED_SLABS: ReadonlySet<string> = new Set(['joist', 'waffle', 'hollowCore', 'composite']);

/** An angle in degrees, or the axis an older slab gave. */
export type SpanDir = 'x' | 'y' | number;

/** The angle in [0, 180), degrees. */
export function spanDegrees(d: SpanDir): number {
  const a = d === 'x' ? 0 : d === 'y' ? 90 : d;
  const r = ((a % 180) + 180) % 180;
  return Math.abs(r - 180) < 1e-9 ? 0 : r;
}

/** The axis nearer the angle. */
export function angleAxis(d: SpanDir): 'x' | 'y' {
  const a = spanDegrees(d);
  return a <= 45 || a > 135 ? 'x' : 'y';
}

/** The unit vector along the angle. */
export function spanVector(d: SpanDir): P2 {
  const r = (spanDegrees(d) * Math.PI) / 180;
  return { x: Math.cos(r), y: Math.sin(r) };
}

/** The angle of the line from `a` to `b`, in [0, 180). */
export function lineDegrees(a: P2, b: P2): number {
  return spanDegrees((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

/** The angle a slab's group data gives, or null when it gives none. */
export function spanAngleOf(data: unknown): number | null {
  const d = data as { spanAngle?: number; ribs?: { direction?: 'x' | 'y' }; spanDirection?: 'x' | 'y' } | undefined;
  if (typeof d?.spanAngle === 'number' && Number.isFinite(d.spanAngle)) return spanDegrees(d.spanAngle);
  const axis = d?.ribs?.direction ?? d?.spanDirection;
  return axis ? spanDegrees(axis) : null;
}

/** A point turned by `-deg` about the origin: into the frame whose x runs along the angle. */
export function toSpanFrame(p: P2, deg: number): P2 {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return { x: p.x * c + p.y * s, y: -p.x * s + p.y * c };
}

/** A point of the span's frame back into plan. */
export function fromSpanFrame(p: P2, deg: number): P2 {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** How a slab's list and the plan say the direction: the axis's name along an axis, else the angle. */
export function angleName(d: SpanDir): string {
  const a = spanDegrees(d);
  if (a < 1e-6) return axisName(0);
  if (Math.abs(a - 90) < 1e-6) return axisName(1);
  return `${Math.round(a * 10) / 10}°`;
}
