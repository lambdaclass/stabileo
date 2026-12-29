import { CODES, FACTORS, type CodeId } from '../kit/catalog';
import { number, oneOf, sectionName, type Schema } from '../kit/query';

export const ENDS = ['pinned', 'fixedPinned', 'fixed', 'flagpole'] as const;
export type Ends = typeof ENDS[number];
export type Tube = 'round' | 'square';

export type ColumnState = {
  height: number; ends: Ends;
  /** Height of the side brace as a share of the column's; 0 without one. */
  brace: number;
  /** kN on the top. */
  dead: number; live: number;
  form: Tube; code: CodeId; section: string;
};

export const LIMITS = { height: [1, 12, 0.1], force: [0, 2000, 5], brace: [0.1, 1, 0.01] } as const;
export const defaultState = (code: CodeId): ColumnState => ({ height: 4, ends: 'pinned', brace: 0, dead: 60, live: 60, form: 'square', code, section: '' });
export const SCHEMA: Schema<ColumnState> = {
  height: number(LIMITS.height[0], LIMITS.height[1]), ends: oneOf(ENDS), brace: number(0, 1),
  dead: number(LIMITS.force[0], LIMITS.force[1]), live: number(LIMITS.force[0], LIMITS.force[1]),
  form: oneOf(['round', 'square'] as const), code: oneOf(CODES), section: sectionName,
};

/** The highest place for a brace: the top of a flagpole, and below the end the others already hold. */
export const topBrace = (ends: Ends) => (ends === 'flagpole' ? 1 : 0.9);
export const settle = (s: ColumnState): ColumnState => ({ ...s, brace: s.brace <= 0 ? 0 : Math.min(topBrace(s.ends), Math.max(LIMITS.brace[0], s.brace)) });

/** The factored force the code checks the column for, kN, and the [dead, live] factors it comes from. */
export function designForce(s: Pick<ColumnState, 'dead' | 'live' | 'code'>): { n: number; factors: readonly [number, number] } {
  return FACTORS[s.code].map(factors => ({ factors, n: factors[0] * s.dead + factors[1] * s.live })).reduce((a, b) => (b.n > a.n ? b : a));
}

/** Both loads in proportion so that the factored force is `n`. */
export function withForce(s: ColumnState, n: number): Pick<ColumnState, 'dead' | 'live'> {
  const now = designForce(s).n, tidy = (v: number) => Math.min(LIMITS.force[1], Math.max(0, Math.round(v)));
  if (now <= 0) return { dead: 0, live: tidy(n / FACTORS[s.code][0][1]) };
  return { dead: tidy(s.dead * n / now), live: tidy(s.live * n / now) };
}
