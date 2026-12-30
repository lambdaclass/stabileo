import { isSolidCircle } from '../section/solid-circle';
/** What the sheets may read of a concrete member's section: `b` and `h` alone are the box round it, whatever its shape. */

export interface SheetSection { b?: number; h?: number; a?: number; shape?: string; tw?: number; tf?: number; t?: number }

const FLANGED = new Set(['T', 'invL']);

/** Whether a section is a solid rectangle of its b × h. One of no stated shape is, unless its area says otherwise. */
export function isRectangle(s: SheetSection | undefined): boolean {
  if (!s?.b || !s.h) return false;
  if (s.shape === 'rect') return true;
  if (s.shape !== undefined && s.shape !== 'generic') return false;
  return s.a === undefined || Math.abs(s.a - s.b * s.h) <= 0.02 * s.b * s.h;
}

/** Whether a section is a solid circle, of diameter `h`. */
export const isRound = (s: SheetSection | undefined): boolean => !!s && isSolidCircle(s as Parameters<typeof isSolidCircle>[0]);

/** The rectangle a beam is designed with: its own, or the web of a T or an inverted L over the whole depth. Null for any other shape. */
export function beamRectangle(s: SheetSection | undefined): { b: number; h: number } | null {
  if (isRectangle(s)) return { b: s!.b!, h: s!.h! };
  return s?.b && s.h && s.tw && s.tf && FLANGED.has(s.shape ?? '') ? { b: s.tw, h: s.h } : null;
}

/** The girth of the tightest line round a section, m; undefined where it is that of its b × h. */
function girth(s: SheetSection): number | undefined {
  const { b, h, tw, tf } = s;
  if (!b || !h) return undefined;
  if (s.shape === 'CHS' || s.shape === 'circle') return Math.PI * h;
  if (!tw || !tf || tw >= b || tf >= h) return undefined;
  if (s.shape === 'T') return b + 2 * tf + tw + 2 * Math.hypot((b - tw) / 2, h - tf);
  if (s.shape === 'L' || s.shape === 'invL') return b + h + tw + tf + Math.hypot(b - tw, h - tf);
  return undefined;
}

/**
 * How much of its b × h a column stands on, along each side, where it is held by a slab or a
 * footing: 1 for a rectangle, and for a round, T or L column what leaves a rectangle of the same
 * girth, so that the critical perimeter round it is never longer than the real one.
 */
export function footprintScale(s: SheetSection | undefined): number {
  const g = s && girth(s);
  return g ? Math.min(1, g / (2 * (s.b! + s.h!))) : 1;
}
