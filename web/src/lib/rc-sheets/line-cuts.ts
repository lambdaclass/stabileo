import type { LineBar, LineLayout } from './beam-line';
import type { BarShape } from './shape';
import { stockCutShapes } from './stock-cuts';

export interface LineBarCohort { bars: number; shapes: BarShape[] }

/** A line bar as the bender cuts it: each splice cohort's bars and the pieces each of them is cut into, in the line's frame; null when its splices do not resolve into one or two cohorts of cuts. */
export function lineBarCuts(line: Pick<LineLayout, 'splices'>, b: Pick<LineBar, 'shape' | 'mark' | 'bars'>): LineBarCohort[] | null {
  if (!b.shape.laps) return [{ bars: b.bars.count, shapes: [b.shape] }];
  const splices = line.splices.filter(sp => sp.mark === b.mark);
  const explicit = splices.every(sp => sp.cohort !== undefined);
  const cohorts = explicit ? new Set(splices.map(sp => sp.cohort)).size : splices.length / b.shape.laps.count;
  if (cohorts !== 1 && cohorts !== 2) return null;
  try {
    return Array.from({ length: cohorts }, (_, index) => {
      const laps = splices.filter((sp, i) => explicit ? sp.cohort === index : i % cohorts === index);
      return { bars: laps[0]!.bars, shapes: stockCutShapes(b.shape, laps) };
    });
  } catch {
    return null;
  }
}

/** Which cohort the line bar's i-th bar belongs to: the first cohort's bars come first. */
export const cohortOf = (cuts: readonly LineBarCohort[], i: number): LineBarCohort => (i < cuts[0]!.bars || cuts.length === 1 ? cuts[0]! : cuts[1]!);
