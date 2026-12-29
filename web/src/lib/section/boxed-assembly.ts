/**
 * A section made of catalogue profiles whose area is that of its overall box.
 *
 * No catalogue profile and no arrangement of them fills its box (a round bar comes closest, at
 * π/4), so the area is not theirs: the section was written over by an edit that read its b and h as
 * a rectangle's. Its make-up is stored beside it and says what the numbers should be.
 */
export function storedAsItsBox(s: { a?: number; b?: number; h?: number; composition?: unknown }): boolean {
  return !!s.composition && !!s.a && !!s.b && !!s.h && Math.abs(s.a / (s.b * s.h) - 1) < 1e-9;
}
