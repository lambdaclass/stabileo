import { callsForChange, isConcreteItem, isSteelItem, type SeniorItem, type SeniorReview } from '../../review/senior-review';
import type { ReviewModelResponse } from '../client';

/** The one thing to do next, and what else is on hand: a single place in the panel offers them. */
export type StepId = 'fix-solver' | 'review' | 'fix' | 'lighten' | 'shrink' | 'review-again';
export interface Step { id: StepId; primary: boolean; n?: number }

/** What the last review of the model leaves to do. */
export interface ReviewFacts {
  /** Findings to fix, the profiles that fail among them. */
  toFix: number;
  /** Some of them does not verify, beyond a warning. */
  fails: boolean;
  steelFails: boolean;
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

export const UNREAD = { steel: 'steel-unread', concrete: 'concrete-unread', sheets: 'sheet-unread' } as const;
/** The concrete's says what is missing after the key, as `concrete-unread-needsCases`, and the members its sheets leave out have their own. */
const isUnread = (key: string): boolean => key === UNREAD.steel || key === UNREAD.sheets || key === UNREAD.concrete || key.startsWith(`${UNREAD.concrete}-`) || key === 'concrete-left-out';
const FAILS = new Set(['critical', 'error', 'high']);
const GRAVE = new Set([...FAILS, 'warning', 'medium']);

const fixable = (i: SeniorItem): boolean => callsForChange(i) && !isSteelItem(i);
/** The findings of the AI's own reading that ask for a change. */
export const readingsToFix = (r: ReviewModelResponse | null | undefined) => (r?.findings ?? []).filter((f) => GRAVE.has(f.severity));

export function reviewFacts(review: SeniorReview, more: { reading?: ReviewModelResponse | null; issues?: number; stale?: boolean } = {}): ReviewFacts {
  const items = review.items, mine = items.filter(fixable), steel = items.filter((i) => isSteelItem(i) && callsForChange(i)).length, read = readingsToFix(more.reading).length, issues = more.issues ?? 0;
  return {
    toFix: mine.length + steel + read + issues,
    fails: issues > 0 || mine.some((i) => i.status === 'fail') || readingsToFix(more.reading).some((f) => FAILS.has(f.severity)),
    steelFails: steel > 0,
    light: { steel: items.some((i) => i.key === 'steel-light'), concrete: items.some((i) => isConcreteItem(i) && i.key === 'concrete-light') },
    partial: items.some((i) => isUnread(i.key)),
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
    if (review.toFix > 0) steps.push({ id: 'fix', n: review.toFix });
    if (!review.fails && !review.steelFails) {
      if (review.light.steel) steps.push({ id: 'lighten' });
      if (review.light.concrete) steps.push({ id: 'shrink' });
    }
    if (review.stale || review.partial) steps.push({ id: 'review-again' });
  }
  return steps.map((x, k) => ({ ...x, primary: k === 0 }));
}
