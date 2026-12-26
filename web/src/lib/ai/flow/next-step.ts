import { callsForChange, isConcreteItem, isSteelItem, type SeniorItem, type SeniorReview } from '../../review/senior-review';
import type { ReviewModelResponse } from '../client';

/** The one thing to do next, and what else is on hand: a single place in the panel offers them. */
export type StepId = 'fix-solver' | 'review' | 'fix' | 'steel' | 'lighten' | 'shrink' | 'review-again';
export interface Step { id: StepId; primary: boolean; n?: number }

/** What the last review of the model leaves to do. */
export interface ReviewFacts {
  /** Findings the AI is asked to fix. */
  toFix: number;
  /** Some of them does not verify, beyond a warning. */
  fails: boolean;
  steelFails: boolean;
  /** Everything there is to fix is sag, which heavier profiles may already cure. */
  onlySag: boolean;
  light: { steel: boolean; concrete: boolean };
  /** Part of it was left unread. */
  partial: boolean;
  /** The model was edited after it. */
  stale: boolean;
}

export interface FlowState {
  hasModel: boolean;
  /** Something runs, or a draft waits for its answer: nothing else is offered. */
  busy: boolean;
  /** What the engine said of the model as it was last solved from here. */
  solverIssues: number;
  /** A change was applied after the last review. */
  applied: boolean;
  review: ReviewFacts | null;
}

export const UNREAD = { steel: 'steel-unread', concrete: 'concrete-unread' } as const;
const SAG = new Set(['deflection', 'footbridge-sag']);
const FAILS = new Set(['critical', 'error', 'high']);
const GRAVE = new Set([...FAILS, 'warning', 'medium']);

const fixable = (i: SeniorItem): boolean => callsForChange(i) && !isSteelItem(i);
/** The findings of the AI's own reading that ask for a change. */
export const readingsToFix = (r: ReviewModelResponse | null | undefined) => (r?.findings ?? []).filter((f) => GRAVE.has(f.severity));

export function reviewFacts(review: SeniorReview, more: { reading?: ReviewModelResponse | null; issues?: number; stale?: boolean } = {}): ReviewFacts {
  const items = review.items, mine = items.filter(fixable), read = readingsToFix(more.reading).length, issues = more.issues ?? 0;
  return {
    toFix: mine.length + read + issues,
    fails: issues > 0 || mine.some((i) => i.status === 'fail') || readingsToFix(more.reading).some((f) => FAILS.has(f.severity)),
    steelFails: items.some((i) => isSteelItem(i) && callsForChange(i)),
    onlySag: mine.length > 0 && read === 0 && issues === 0 && mine.every((i) => SAG.has(i.key)),
    light: { steel: items.some((i) => i.key === 'steel-light'), concrete: items.some((i) => isConcreteItem(i) && i.key === 'concrete-light') },
    partial: items.some((i) => i.key === UNREAD.steel || i.key === UNREAD.concrete),
    stale: more.stale ?? false,
  };
}

/** The steps to offer now, the first one filled. A review counts until a change is applied over it. */
export function nextSteps(s: FlowState): Step[] {
  if (!s.hasModel || s.busy) return [];
  const steps: Array<Omit<Step, 'primary'>> = [];
  const review = s.applied ? null : s.review;
  if (s.solverIssues > 0) steps.push({ id: 'fix-solver', n: s.solverIssues });
  if (!review) steps.push({ id: 'review' });
  else {
    const fix: Omit<Step, 'primary'> = { id: 'fix', n: review.toFix };
    const profilesFirst = review.steelFails && (review.toFix === 0 || review.onlySag);
    if (review.toFix > 0 && !profilesFirst) steps.push(fix);
    if (review.steelFails) steps.push({ id: 'steel' });
    if (review.toFix > 0 && profilesFirst) steps.push(fix);
    if (!review.fails && !review.steelFails) {
      if (review.light.steel) steps.push({ id: 'lighten' });
      if (review.light.concrete) steps.push({ id: 'shrink' });
    }
    if (review.stale || review.partial) steps.push({ id: 'review-again' });
  }
  return steps.map((x, k) => ({ ...x, primary: k === 0 }));
}
