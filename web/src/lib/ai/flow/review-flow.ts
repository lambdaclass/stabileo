import { t, tp, tpn, i18n } from '../../i18n';
import { solveNow } from '../../actions/solve';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { designFingerprint } from '../../store/design-fingerprint';
import { plainDeepCopy } from '../../utils/plain-deep-copy';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { steelCoverage, reviewFindings, UNDERUSED, type SeniorReview } from '../../review/senior-review';
import type { SteelSheet } from '../../steel-sheets/sheet';
import type { FixRun } from '../../steel-sheets/fix';
import type { AiChatSession, ChatMessage } from '../chat-session.svelte';
import { aiTabs } from '../chat-tabs.svelte';
import { buildArtifact, buildModelContext, reviewModel } from '../client';
import { findingLine } from '../feedback';
import { draftIssueLines, modelDigest } from '../model-digest';
import { checksContext } from '../review-risk';
import { correctionSaid, correctSteelRun } from '../steel-run';
import type { Asked } from './asked';
import { readingsToFix, reviewFacts, type ReviewFacts } from './next-step';
import { changedSince, modelKey, type ReviewedModel } from './reviewed';
import { runReview, sliced, type ReviewNow } from './review-run';

export interface FlowHost {
  readonly aiEnabled: boolean;
  readonly hasModel: boolean;
  readonly hasResults: boolean;
  readonly modelBusy: boolean;
  /** Brings the end of the conversation into view. */
  scroll(): void;
  send(asked: Asked): void;
}

const POLL_MS = 250;
const tonnes = (kg: number) => (kg / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 2 });

/** Model, review, correct and make lighter, in that order: what the panel's buttons after a model do. */
export function reviewFlow(chat: AiChatSession, host: FlowHost) {
  const say = (m: ChatMessage): ChatMessage => { chat.messages.push(m); host.scroll(); return chat.messages[chat.messages.length - 1]!; };
  const free = () => !chat.reviewing && !chat.buildLoading && !chat.pendingDraft && !host.modelBusy;
  const tell = (now: ReviewNow) => { chat.runNow = now; };
  const reviewedMessage = (): ChatMessage | undefined => { const r = chat.reviewed; return r ? chat.messages.find((m) => m.reviewId === r.id) : undefined; };
  const reading = (m: ChatMessage) => (m.aiReview && m.aiReview !== 'running' ? m.aiReview : null);

  /** What the last review leaves to do; null when there is none of this project. */
  function facts(): ReviewFacts | null {
    const r = chat.reviewed, m = reviewedMessage();
    if (!r || !m?.review || m.review === 'running' || r.epoch !== chat.mark.epoch) return null;
    return reviewFacts(m.review, { reading: reading(m), issues: r.issues.length, stale: modelKey(chat) !== r.on });
  }

  /** `words`: what the person typed in the Review mode, which the AI then reads the results for. `after`: the app's own change it follows, with no request of the person's to show. */
  async function review(o: { words?: string; sheet?: SteelSheet | null; after?: boolean } = {}): Promise<SeniorReview | null> {
    if (!free() || !host.hasModel) return null;
    const cut = new AbortController();
    chat.reviewing = true;
    chat.staleAsk = false;
    chat.runAbort = cut;
    if (!o.after) say({ role: 'user', text: o.words || t('ai.chip.review') });
    const msg = say({ role: 'ai', text: t('ai.review.intro'), review: 'running' });
    const drop = (m: ChatMessage) => { chat.messages = chat.messages.filter((x) => x !== msg); say(m); return null; };
    try {
      if (!host.hasResults) {
        tell({ stage: 'solving', done: 0, total: 0, secondsLeft: null });
        const solved = await chat.onScreen(() => solveNow());
        if (!solved) return null;
        if (!solved.value.ok) return drop({ role: 'system', tone: 'error', text: t('ai.review.solveFailed'), detail: solved.value.error });
        if (cut.signal.aborted) return drop({ role: 'system', tone: 'info', text: t('ai.flow.cut') });
      }
      const run = await chat.onScreen(() => {
        const epoch = modelStore.loadEpoch, visit = chat.visit;
        const still = () => chat.shown && chat.visit === visit && modelStore.loadEpoch === epoch && chat.messages.includes(msg);
        return runReview({ signal: cut.signal, still, tell, sheet: o.sheet ?? null, soFar: (r) => { msg.review = r; host.scroll(); } });
      });
      if (!run) return null;
      if (!run.value) return drop({ role: 'system', tone: 'info', text: t('ai.projectChanged') });
      msg.review = run.value;
      msg.reviewId = ++chat.reviewSeq;
      msg.reviewedOn = modelKey(chat);
      chat.reviewed = asReviewed(msg.reviewId, run.value);
      chat.toReview = false;
    } catch (e) {
      return drop({ role: 'system', tone: 'error', text: t('ai.review.failed'), detail: (e as Error)?.message });
    } finally {
      chat.reviewing = false;
      chat.runNow = null;
      chat.runAbort = null;
      host.scroll();
    }
    const read = msg.review as SeniorReview;
    if (o.words && host.aiEnabled) await readWithAi(msg, o.words);
    return read;
  }

  function asReviewed(id: number, r: SeniorReview): ReviewedModel {
    return {
      id, epoch: chat.mark.epoch, on: modelKey(chat), print: designFingerprint(),
      snapshot: plainDeepCopy(modelStore.snapshot()) as unknown as Record<string, unknown>, context: buildModelContext(modelStore as never),
      digest: modelDigest(r, false), issues: draftIssueLines().map(findingLine),
    };
  }

  /** The AI's own reading of the results, under the app's checks. */
  async function readWithAi(msg: ChatMessage, words = ''): Promise<void> {
    if (chat.reviewing || chat.buildLoading || !msg.review || msg.review === 'running') return;
    chat.reviewing = true;
    msg.aiReview = 'running';
    delete msg.aiReviewError;
    host.scroll();
    try {
      const items = msg.review.items;
      const context = [checksContext(items), words ? `The person asks you to look at this in particular: ${words}` : ''].filter(Boolean).join('\n\n');
      const read = await chat.onScreen(async () => {
        if (!host.hasResults) await solveNow();
        const results = uiStore.is3DWorkspace ? resultsStore.results3D : resultsStore.results;
        if (!results) throw new Error(t('ai.noResults'));
        return { artifact: buildArtifact(results as never, modelStore.nodes.size, modelStore.elements.size), epoch: chat.mark.epoch };
      });
      if (!read) return;
      const other = aiTabs.askingElsewhere(chat);
      if (other !== null) throw new Error(tp('ai.tabs.asking', { name: other }));
      const ac = new AbortController();
      chat.reviewAbort = ac;
      const answer = await aiTabs.ask(chat, () => reviewModel(read.value.artifact, i18n.locale, context || undefined, ac.signal));
      aiTabs.announce(chat);
      if (chat.mark.epoch !== read.value.epoch) throw new Error(t('ai.projectChanged'));
      msg.aiReview = answer;
    } catch (e) {
      msg.aiReview = null;
      msg.aiReviewError = (e as Error)?.name === 'AbortError' ? t('ai.requestCancelled') : (e as Error)?.message || t('ai.unknownError');
    } finally {
      chat.reviewing = false;
      chat.reviewAbort = null;
      host.scroll();
    }
  }

  /** Sends what the review found to the AI; a model edited since asks first which one to start from. */
  function fix(): void {
    const r = chat.reviewed;
    if (!r || !free()) return;
    if (changedSince(chat, r)) { chat.staleAsk = true; return; }
    sendFix(r, false);
  }
  function fixReviewed(): void {
    if (chat.reviewed && free()) sendFix(chat.reviewed, true);
  }
  function sendFix(r: ReviewedModel, onReviewed: boolean): void {
    chat.staleAsk = false;
    const m = reviewedMessage();
    if (!m?.review || m.review === 'running') return;
    const read = readingsToFix(reading(m)).map((f) => findingLine({ text: [f.title, f.recommendation].filter(Boolean).join(': ') }));
    host.send({ text: t('senior.askFixMessage'), checks: [...reviewFindings(m.review), ...r.issues, ...read], digest: r.digest, ...(onReviewed ? { on: r } : {}) });
  }

  /** The steel sheet's own correction of the profiles, or lighter ones where they are far under capacity, and the review again on what it left. */
  async function steel(what: 'fix' | 'lighten'): Promise<void> {
    if (!free()) return;
    const before = reviewedMessage()?.review as SeniorReview | undefined, epoch = modelStore.loadEpoch, id = chat.id;
    const light = () => (steelSheets.sheet?.groups ?? []).filter((g) => g.verdict === 'ok' && g.ratio !== null && g.ratio < UNDERUSED).map((g) => g.key);
    const poll = () => { const p = steelSheets.progress; if (p) tell({ stage: 'steel', done: p.done, total: p.total, secondsLeft: null }); };
    const cut = new AbortController();
    chat.sizing = true;
    chat.staleAsk = false;
    chat.runAbort = cut;
    cut.signal.addEventListener('abort', () => steelSheets.cancel());
    tell({ stage: 'steel', done: 0, total: 0, secondsLeft: null });
    const timer = setInterval(poll, POLL_MS);
    let run: FixRun | null = null;
    try {
      const r = await correctSteelRun(steelSheets, () => modelStore.loadEpoch === epoch && chat.id === id, what === 'lighten' ? () => steelSheets.lighten(light()) : undefined);
      if (r.kind === 'done') run = r.value;
      else if (r.kind !== 'stale') say({ role: 'system', tone: r.kind === 'failed' ? 'warning' : 'info', text: t(r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : 'ai.steel.cancelled') });
    } finally {
      clearInterval(timer);
      chat.sizing = false;
      chat.runNow = null;
      chat.runAbort = null;
      host.scroll();
    }
    if (!run) { if (chat.reviewed && changedSince(chat, chat.reviewed)) chat.toReview = true; return; }
    const changes = run.changes.map((c) => `${c.from} → ${c.to} (${tpn('senior.members', c.elementIds.length)})`).join('; ');
    const held = steelCoverage(run.sheet).pending;
    const { key, tone } = correctionSaid(run.stopped, held);
    const said = say({ role: 'system', tone, text: tp(key, { rounds: run.rounds, n: run.changes.length, held }), detail: [changes, run.stuck.length ? tp('ai.steel.stuck', { list: run.stuck.join(', ') }) : ''].filter(Boolean).join(' · ') });
    const after = await review({ after: true, sheet: run.sheet });
    if (before?.steelKg && after?.steelKg && run.changes.length) said.detail = [tp('ai.flow.steelWeight', { from: tonnes(before.steelKg), to: tonnes(after.steelKg) }), said.detail].filter(Boolean).join(' · ');
  }

  /** Looks for the smaller sizes that still verify, and has the AI give them. */
  async function shrink(): Promise<void> {
    if (!free()) return;
    const [{ sheetsRun, currentSheetRows }, { smallerSizesSteps }] = await Promise.all([import('../../store/rc-sheets-view.svelte'), import('../../review/concrete-review')]);
    const rows = sheetsRun.rows;
    if (!rows || !currentSheetRows(rows)) { await review(); return; }
    const cut = new AbortController();
    chat.sizing = true;
    chat.runAbort = cut;
    tell({ stage: 'sizes', done: 0, total: 0, secondsLeft: null });
    let found;
    try { found = await sliced(smallerSizesSteps(rows), (s) => tell({ stage: 'sizes', done: s.done, total: s.total, secondsLeft: null }), cut.signal); } finally { chat.sizing = false; chat.runNow = null; chat.runAbort = null; }
    if (!found) return;
    if (!found.length) { say({ role: 'system', tone: 'info', text: t('ai.flow.noSmaller') }); return; }
    host.send({ text: t('ai.flow.shrinkMessage'), checks: found.map((i) => findingLine({ text: `${i.title}. ${i.detail ?? ''}`, elementIds: i.elementIds, shellIds: i.shellIds })), smaller: true, intent: 'modify' });
  }

  const cancel = () => { chat.runAbort?.abort(); chat.reviewAbort?.abort(); };

  return { facts, review, readWithAi, fix, fixReviewed, steel, shrink, cancel };
}
