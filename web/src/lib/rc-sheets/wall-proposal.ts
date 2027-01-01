import type { WallDemand, WallContext } from './wall-row';
import type { WallAdopted } from './types';
import { barArea, roundDown } from './bars';
import { grownWallMesh } from './wall-curtain-layout';
import { wallBoundaryFits } from './wall-member';

/** The bars a wall's boundary takes from the project's list, mm: Ø12 to Ø25, or the whole list when none falls there. */
export const boundaryBars = (list: readonly number[]): number[] => { const own = list.filter((x) => x >= 12 && x <= 25); return own.length ? own : [...list]; };
/** The next bar of the project's list above `d` a wall's web steps up to, mm; `d` when the list has none. */
export const nextWallBar = (list: readonly number[], d: number): number => [...list].sort((p, q) => p - q).find((x) => x > d && x >= 8 && x <= 25) ?? d;

/** What a wall's bars leave short: the wall in its plane, and each mesh. */
export interface WallShort { inPlane: boolean; vertical: boolean; horizontal: boolean }

const MOST_STEPS = 150;

/** The first bars that leave nothing short, a step at a time from `start`; the last ones reached where no larger bar fits. */
export function settleWall<E>(d: WallDemand, c: WallContext, start: WallAdopted, evaluate: (a: WallAdopted) => E, shortOf: (e: E, a: WallAdopted) => WallShort, bars: { boundary: readonly number[]; mesh: readonly number[]; pitch?: (dia: number) => number; corner?: true; allows?: (b: NonNullable<WallAdopted['boundary']>, a: WallAdopted) => boolean } = { boundary: boundaryBars(c.diameters), mesh: c.diameters }): { a: WallAdopted; e: E; iterations: number } {
  const steel = (b: { count: number; diameter: number }) => b.count * barArea(b.diameter);
  const boundaries = bars.boundary.flatMap((diameter) => [2, 4, 6, 8, 10, 12].map((count) => ({ count, diameter, ...(bars.pitch ? { pitch: bars.pitch(diameter) } : {}), ...(bars.corner ? { corner: true as const } : {}) }))).sort((p, q) => steel(p) - steel(q));
  const closer = (a: WallAdopted, mesh: 'vertical' | 'horizontal'): WallAdopted => {
    const { diameter, spacing } = a[mesh];
    if (spacing > 0.1 + 1e-9) return { ...a, [mesh]: { diameter, spacing: roundDown(spacing - 0.025) } };
    const grown = grownWallMesh(d.thickness, c.cover, a, mesh, nextWallBar(bars.mesh, diameter));
    return { ...grown, [mesh]: { ...grown[mesh], spacing: roundDown(spacing * barArea(grown[mesh].diameter) / barArea(diameter)) } };
  };
  let a = start, e = evaluate(a), iterations = 0;
  while (iterations < MOST_STEPS) {
    const short = shortOf(e, a), before = a;
    if (!short.inPlane && !short.vertical && !short.horizontal) break;
    if (short.inPlane) {
      const now = a.boundary ? steel(a.boundary) : 0;
      const next = boundaries.find((b) => steel(b) > now + 1e-9 && (bars.allows?.(b, before) ?? true) && wallBoundaryFits(d.length, d.thickness, c.cover, { ...before, boundary: b }));
      a = next ? { ...a, boundary: next } : closer(a, 'vertical');
    }
    if (short.vertical) a = closer(a, 'vertical');
    if (short.horizontal) a = closer(a, 'horizontal');
    if (JSON.stringify(a) === JSON.stringify(before)) break;
    iterations++;
    e = evaluate(a);
  }
  return { a, e, iterations };
}
