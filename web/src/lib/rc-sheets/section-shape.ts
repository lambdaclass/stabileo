/** What the sheets may read of a concrete member's section: `b` and `h` alone are the box round it, whatever its shape. */

export interface SheetSection { b?: number; h?: number; a?: number; shape?: string; tw?: number; tf?: number }

const FLANGED = new Set(['T', 'invL']);
/** What a stated area may miss of b × h by its rounding: lost along the compressed edge, 0,5 % costs a column up to 2,2 % of its strength. */
const AREA_ROUNDING = 0.005;

/** Whether a section is a solid rectangle of its b × h. One of no stated shape is, unless its area says otherwise. */
export function isRectangle(s: SheetSection | undefined): boolean {
  if (!s?.b || !s.h) return false;
  if (s.shape === 'rect') return true;
  if (s.shape !== undefined && s.shape !== 'generic') return false;
  return s.a === undefined || Math.abs(s.a - s.b * s.h) <= AREA_ROUNDING * s.b * s.h;
}

/** The rectangle a beam is designed with: its own, or the web of a T or an inverted L over the whole depth. Null for any other shape, a web wider than its flange or a flange as deep as the section among them. */
export function beamRectangle(s: SheetSection | undefined): { b: number; h: number } | null {
  if (isRectangle(s)) return { b: s!.b!, h: s!.h! };
  return s?.b && s.h && s.tw && s.tf && s.tw <= s.b && s.tf < s.h && FLANGED.has(s.shape ?? '') ? { b: s.tw, h: s.h } : null;
}
