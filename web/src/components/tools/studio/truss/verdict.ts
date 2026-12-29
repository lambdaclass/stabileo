import type { Assessment } from './assess';

export type Level = 'fails' | 'sags' | 'heavy' | 'fair' | 'good';

/** The mass of the lightest truss found for the same span and loads, over this one's, from 0 to 100. */
export const scoreOf = (a: Assessment, bestMass: number) => Math.min(100, Math.round(100 * bestMass / a.mass));

/** Strength comes before stiffness, and both before economy: a truss about to fail uses its steel best. */
export function levelOf(a: Assessment, score: number | null): Level {
  if (a.utilisation > 1) return 'fails';
  if (a.sag > a.sagLimit) return 'sags';
  if (score === null) return 'good';
  return score >= 80 ? 'good' : score >= 55 ? 'fair' : 'heavy';
}
