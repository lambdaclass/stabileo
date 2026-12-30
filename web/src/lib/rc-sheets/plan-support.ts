type Dir = 'x' | 'y';

/** Something under a slab whose middle stands off the line it is modelled on, m along global X and Y. */
export interface OffLine { off?: readonly [number, number] }

export const offAlong = (k: OffLine, d: Dir): number => k.off?.[d === 'x' ? 0 : 1] ?? 0;

/** A support across a line of the plan: half its width, and how far its middle stands off the line, m. */
export interface AcrossLine { at: number; half: number; shift?: number }

/** From the line to the support's face on one side of it, m: 1 toward greater coordinates, -1 toward lesser. */
export const reachFrom = (s: Omit<AcrossLine, 'at'>, sign: number): number => s.half + sign * (s.shift ?? 0);

/** Where that face stands along the direction, m. */
export const faceOf = (s: AcrossLine, sign: number): number => s.at + sign * reachFrom(s, sign);

/** The support that covers several on one line, from their furthest faces. */
export function coverOf(all: ReadonlyArray<Omit<AcrossLine, 'at'>>): { half: number; shift?: number } {
  if (!all.length) return { half: 0 };
  const after = Math.max(...all.map((s) => reachFrom(s, 1))), before = Math.max(...all.map((s) => reachFrom(s, -1)));
  const shift = Math.round(((after - before) / 2) * 1e9) / 1e9;
  return { half: (after + before) / 2, ...(shift ? { shift } : {}) };
}
