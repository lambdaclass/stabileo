import { t } from '../../i18n';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { nextFrame } from '../../store/mesh-progress.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { sheetsProgress, sheetsSecondsLeft } from '../../store/rc-sheets-progress.svelte';
import { isConcreteItem, isOtherSheetItem, seniorReview, withItems, withSteelSheet, type SeniorItem, type SeniorReview } from '../../review/senior-review';
import type { SteelSheet } from '../../steel-sheets/sheet';
import { verifySteelRun } from '../steel-run';
import { UNREAD } from './next-step';

export type ReviewStage = 'solving' | 'checks' | 'steel' | 'concrete' | 'sizes';
export interface ReviewNow { stage: ReviewStage; done: number; total: number; secondsLeft: number | null }

const SLICE_MS = 30, POLL_MS = 250;
const at = (stage: ReviewStage, done = 0, total = 0, secondsLeft: number | null = null): ReviewNow => ({ stage, done, total, secondsLeft });

/** Runs a step-by-step reading, the page drawing between slices; null once it is cut. */
export async function sliced<S, R>(steps: Generator<S, R>, tell: (s: S) => void, signal: AbortSignal): Promise<R | null> {
  let last = performance.now();
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (performance.now() - last > SLICE_MS) {
      tell(r.value);
      await nextFrame();
      if (signal.aborted) return null;
      last = performance.now();
    }
  }
}

async function watched<T>(run: () => Promise<T>, poll: () => void, cut: () => void, signal: AbortSignal): Promise<T> {
  const timer = setInterval(poll, POLL_MS);
  signal.addEventListener('abort', cut);
  try { return await run(); } finally { clearInterval(timer); signal.removeEventListener('abort', cut); }
}

const unread = (key: string, title: string, detail?: string): SeniorItem => ({ key, status: 'pending', title: t(title), ...(detail ? { detail: t(detail) } : {}) });

export interface ReviewRun {
  /** A steel sheet just read on these results: it is not read again. */
  sheet?: SteelSheet | null;
  signal: AbortSignal;
  /** The model and the chat it was started for are still there. */
  still: () => boolean;
  tell: (now: ReviewNow) => void;
  /** What is read so far, as each stage ends. */
  soFar?: (review: SeniorReview) => void;
}

/**
 * The review of the solved model with everything the app can check by itself: the senior checks and,
 * in PRO, every steel member and every concrete element read by their sheets. Cut on its way, it
 * keeps what it read and says what it left unread. Null once what it was for is gone.
 */
export async function runReview(o: ReviewRun): Promise<SeniorReview | null> {
  o.tell(at('checks'));
  await nextFrame();
  let review = await seniorReview();
  if (!o.still()) return null;
  if (uiStore.analysisMode !== 'pro' || !resultsStore.results3D) return review;
  o.soFar?.(review);
  review = await withSteel(review, o);
  if (!o.still()) return null;
  o.soFar?.(review);
  review = await withConcrete(review, o);
  if (!o.still()) return null;
  o.soFar?.(review);
  const read = await withOtherSheets(review, o);
  return o.still() ? read : null;
}

async function withOtherSheets(review: SeniorReview, o: ReviewRun): Promise<SeniorReview> {
  const { otherSheetSteps, otherSheetsToRead } = await import('../../review/other-sheets-review');
  const left = () => withItems(review, isOtherSheetItem, [{ key: UNREAD.sheets, status: 'pending', title: `${t('otherSheet.cmd')} · ${t('mat.state.none')}` }]);
  if (o.signal.aborted) return otherSheetsToRead() ? left() : review;
  const items = await sliced(otherSheetSteps(), (s) => o.tell(at('checks', s.done, s.total)), o.signal);
  return items ? withItems(review, isOtherSheetItem, items) : left();
}

async function withSteel(review: SeniorReview, o: ReviewRun): Promise<SeniorReview> {
  if (o.sheet) return withSteelSheet(review, o.sheet, false);
  if (o.signal.aborted) return withItems(review, (i) => i.key === UNREAD.steel, [unread(UNREAD.steel, 'review.unread.steel')]);
  o.tell(at('steel'));
  const poll = () => { const p = steelSheets.progress; if (p) o.tell(at('steel', p.done, p.total)); };
  const r = await watched(() => verifySteelRun(steelSheets, o.still), poll, () => steelSheets.cancel(), o.signal);
  if (r.kind === 'done') return r.value.groups.length || r.value.counts.skipped ? withSteelSheet(review, r.value, false) : review;
  return withItems(review, (i) => i.key === UNREAD.steel, [unread(UNREAD.steel, 'review.unread.steel', r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : undefined)]);
}

async function withConcrete(review: SeniorReview, o: ReviewRun): Promise<SeniorReview> {
  if (!__PUBLIC_FEATURES__.proRcSheets) return review;
  const { inConcrete } = await import('../../store/rc-sheets.svelte');
  const some = (list: Iterable<{ materialId?: number }>) => { for (const x of list) if (inConcrete(x.materialId)) return true; return false; };
  if (!some(modelStore.elements.values()) && !some(modelStore.quads.values() as never) && !some(modelStore.plates.values() as never)) return review;
  const left = () => withItems(review, isConcreteItem, [unread(UNREAD.concrete, 'review.unread.concrete')]);
  if (o.signal.aborted) return left();
  o.tell(at('concrete'));
  const [{ cancelSheets, currentSheetRows, designSheets, sheetsRun }, { concreteReviewSteps }] = await Promise.all([import('../../store/rc-sheets-view.svelte'), import('../../review/concrete-review')]);
  const poll = () => { const p = sheetsProgress.now; if (p) o.tell(at('concrete', p.done, p.total, sheetsSecondsLeft(p, sheetsProgress.startedAt))); };
  if (!sheetsRun.rows || !currentSheetRows(sheetsRun.rows)) await watched(designSheets, poll, cancelSheets, o.signal);
  const rows = sheetsRun.rows;
  if (o.signal.aborted || !rows || !currentSheetRows(rows)) return left();
  const items = await sliced(concreteReviewSteps(rows), (s) => o.tell(at('sizes', s.done, s.total)), o.signal);
  return items ? withItems(review, isConcreteItem, items) : left();
}
