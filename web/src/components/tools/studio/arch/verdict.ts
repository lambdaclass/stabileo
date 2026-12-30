import { STEEL, type Section } from '../kit/catalog';
import { SAFETY, WORKING } from './pick';
import type { ArchResult } from './solve';
import type { ArchState } from './state';

export type Level = 'fails' | 'buckles' | 'collapses' | 'cracks' | 'pure' | 'mixed' | 'beam';

/** The share of the straight beam's bending that the arch avoids, from 0 to 100. */
export const archAction = (r: ArchResult) => (r.beamMoment > 0 ? Math.max(0, Math.round(100 * (1 - Math.abs(r.bending.m) / r.beamMoment))) : 100);

export function levelOf(s: ArchState, r: ArchResult, section: Section, buckling: number | null): Level {
  if (s.build === 'masonry') {
    if (r.eccentricity > 0.5) return 'collapses';
    if (r.eccentricity > 1 / 6 + 1e-9) return 'cracks';
  } else {
    if (r.stress > WORKING * STEEL[s.code][section.form].fy * (1 + 1e-9)) return 'fails';
    if (buckling !== null && buckling < SAFETY) return 'buckles';
  }
  const action = archAction(r);
  return action >= 90 ? 'pure' : action >= 60 ? 'mixed' : 'beam';
}
