import { t, tp, tpn, i18n } from '../../i18n';
import { solveNow } from '../../actions/solve';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { designBasis } from '../../store/design-basis';
import { designFingerprint } from '../../store/design-fingerprint';
import { plainDeepCopy } from '../../utils/plain-deep-copy';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { callsForChange, isSteelItem, steelCoverage, UNDERUSED, type SeniorReview } from '../../review/senior-review';
import type { SteelSheet } from '../../steel-sheets/sheet';
import type { FixRun } from '../../steel-sheets/fix';
import type { AiChatSession, ChatMessage } from '../chat-session.svelte';
import { aiTabs } from '../chat-tabs.svelte';
import { buildArtifact, buildModelContext, reviewModel } from '../client';
import { findingLine, type DigestInput } from '../feedback';
import { draftIssueLines, modelDigest, resultsRead } from '../model-digest';
import { artifactView, viewedResults } from '../results-view';
import { checksContext } from '../review-risk';
import { correctionSaid, correctSteelRun } from '../steel-run';
import type { Asked } from './asked';
import { readingsToFix, reviewFacts, type ReviewFacts } from './next-step';
import type { Scope } from '../capabilities/choose-scope';
import { goesOn, nextMove, repairLines, repairPrompt, repairSpec, signature, type Repair, type RepairMove } from './repair';
import { changedSince, reviewKey, type ReviewedModel } from './reviewed';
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

/** How the steel sheet's correction ended; `more`: its rounds ran out with profiles still to change. */
interface SteelRan { how: 'done' | 'more' | 'failed' | 'cut'; failing?: number }

const POLL_MS = 250, FREE_MS = 50;
const tonnes = (kg: number) => (kg / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 2 });

/** Model, review, correct and make lighter, in that order: what the panel's buttons after a model do. */
export function reviewFlow(chat: AiChatSession, host: FlowHost) {
  const say = (m: ChatMessage): ChatMessage => { chat.messages.push(m); host.scroll(); return chat.messages[chat.messages.length - 1]!; };
  const free = () => !chat.reviewing && !chat.buildLoading && !chat.pendingDraft && !host.modelBusy;
  /** Waits for what runs on the model to end; false when a draft waits or `on` no longer holds. */
  const whenFree = async (on: () => boolean): Promise<boolean> => {
    while (on() && !chat.pendingDraft && !free()) await new Promise((r) => setTimeout(r, FREE_MS));
    return on() && free();
  };
  const tell = (now: ReviewNow) => { chat.runNow = now; };
  const reviewedMessage = (): ChatMessage | undefined => { const r = chat.reviewed; return r ? chat.messages.find((m) => m.reviewId === r.id) : undefined; };
  const reading = (m: ChatMessage) => (m.aiReview && m.aiReview !== 'running' ? m.aiReview : null);

  /** What the last review leaves to do; null when there is none of this project. */
  function facts(): ReviewFacts | null {
    const r = chat.reviewed, m = reviewedMessage();
    if (!r || !m?.review || m.review === 'running' || r.epoch !== chat.mark.epoch) return null;
    return reviewFacts(m.review, { reading: reading(m), issues: r.issues.length, stale: reviewKey(chat) !== r.on });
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
      const run = await chat.onScreen(async () => {
        const started = asRead();
        const epoch = modelStore.loadEpoch, visit = chat.visit;
        let moved = false;
        const watch = () => { moved ||= designBasis() !== started.basis || designFingerprint() !== started.print; };
        const still = () => chat.shown && chat.visit === visit && modelStore.loadEpoch === epoch && chat.messages.includes(msg);
        const read = await runReview({ signal: cut.signal, still: () => { watch(); return still(); }, tell: (now) => { watch(); tell(now); }, sheet: o.sheet ?? null, soFar: (r) => { msg.review = r; host.scroll(); } });
        return read && { read, ...started, mixed: moved };
      });
      if (!run) return null;
      if (!run.value) return drop({ role: 'system', tone: 'info', text: t('ai.projectChanged') });
      const { read, results, ...model } = run.value;
      msg.review = read;
      msg.reviewId = ++chat.reviewSeq;
      const same = designBasis() === model.basis && designFingerprint() === model.print;
      chat.reviewed = { ...model, id: msg.reviewId, on: model.mixed ? `${model.on}|mixed` : same ? reviewKey(chat) : model.on, digest: modelDigest(read, false, results) };
      msg.reviewedOn = chat.reviewed.on;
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

  /** The model as the review starts reading it: what is edited while it runs was not reviewed. */
  function asRead(): Omit<ReviewedModel, 'id' | 'digest' | 'mixed'> & { results: DigestInput } {
    return {
      results: resultsRead(), epoch: chat.mark.epoch, on: reviewKey(chat), print: designFingerprint(), basis: designBasis(),
      snapshot: plainDeepCopy(modelStore.snapshot()) as unknown as Record<string, unknown>, context: buildModelContext(modelStore as never),
      issues: draftIssueLines().map(findingLine),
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
        const viewed = viewedResults();
        return { artifact: buildArtifact(results as never, modelStore.nodes.size, modelStore.elements.size, artifactView(viewed)), viewed, epoch: chat.mark.epoch };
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
      if (read.value.viewed) msg.read = read.value.viewed;
    } catch (e) {
      msg.aiReview = null;
      msg.aiReviewError = (e as Error)?.name === 'AbortError' ? t('ai.requestCancelled') : (e as Error)?.message || t('ai.unknownError');
    } finally {
      chat.reviewing = false;
      chat.reviewAbort = null;
      host.scroll();
    }
  }

  const reviewIssues = (): { issues: string[]; readings: string[] } => {
    const m = reviewedMessage();
    return {
      issues: chat.reviewed?.issues ?? [],
      readings: m ? readingsToFix(reading(m)).map((f) => findingLine({ text: [f.title, f.recommendation].filter(Boolean).join(': ') })) : [],
    };
  };

  /** Asks how far the correction of what the review found may go; a model edited since asks first which one to start from. */
  function fix(): void {
    const r = chat.reviewed, m = reviewedMessage()?.review;
    if (!r || !m || m === 'running' || !free()) return;
    const forAi = m.items.some((i) => callsForChange(i) && !isSteelItem(i)) || reviewIssues().issues.length + reviewIssues().readings.length > 0;
    if (forAi && changedSince(chat, r)) { chat.staleAsk = true; return; }
    askWay(m, false);
  }
  function fixReviewed(): void {
    const m = reviewedMessage()?.review;
    if (m && m !== 'running' && free()) askWay(m, true);
  }
  function askWay(review: SeniorReview, onReviewed: boolean, tried?: Scope): void {
    chat.staleAsk = false;
    say({ role: 'ai', text: t(tried ? 'ai.repair.further' : 'ai.repair.intro'), scope: { spec: repairSpec(review, tried), request: '', chosen: null, repair: { onReviewed } } });
  }

  /** Corrects what the review found, as far as the person let it, until it all verifies or nothing more can be done. */
  async function repair(way: Scope, onReviewed = false): Promise<void> {
    if (!free()) return;
    chat.staleAsk = false;
    chat.repair = { way, asked: [], rounds: 0, sized: false, ...(onReviewed && chat.reviewed ? { on: chat.reviewed } : {}) };
    await carryOn();
  }

  let carrying: Repair | null = null;
  /** The next step of the correction in course, once the last one landed on the model. */
  async function carryOn(): Promise<void> {
    const r = chat.repair;
    if (!r || r === carrying) return;
    carrying = r;
    try { await carry(r); } finally { carrying = null; }
  }
  async function carry(r: Repair): Promise<void> {
    while (await whenFree(() => chat.repair === r)) {
      if (!(await chat.whenShown()) || chat.repair !== r) return;
      const was = chat.reviewed;
      if (!r.on && (!was || !facts() || changedSince(chat, was))) {
        r.sized = false;
        delete r.failing;
        if (!(await review({ after: true }))) { if (chat.repair === r) chat.repair = null; return; }
      }
      if (chat.repair !== r) return;
      const m = reviewedMessage()?.review, sheet = uiStore.analysisMode === 'pro' && !r.on;
      if (!m || m === 'running') { chat.repair = null; return; }
      const said = reviewIssues(), move = nextMove(r, m, said, sheet);
      if (move.do === 'ai') { askAi(r, move); return; }
      if (move.do === 'end') { finish(r, m, said.issues); return; }
      const ran = await steel('fix');
      if (chat.repair !== r) return;
      if (ran.how === 'cut') { chat.repair = null; return; }
      r.sized = !goesOn(r, ran);
      r.failing = ran.failing;
    }
  }

  function askAi(r: Repair, move: Extract<RepairMove, { do: 'ai' }>): void {
    const reviewed = chat.reviewed!, on = r.on, first = r.rounds === 0, way = r.way;
    r.rounds++;
    r.asked.push(signature(move.items, move.extra));
    const asGenerated = chat.generatedAs !== null && reviewed.print === chat.generatedAs;
    const prompt = repairPrompt(way, repairLines(move), { digest: reviewed.digest, asGenerated, sized: r.sized, profiles: move.items.some(isSteelItem) });
    delete r.on;
    if (way === 'rebuild') r.way = 'adapt';
    host.send({ text: t(first ? `ai.repair.way.${way}` : 'senior.askFixMessage'), prompt, repair: true, intent: way === 'rebuild' ? 'build' : 'modify', ...(on ? { on } : {}) });
  }

  function finish(r: Repair, review: SeniorReview, issues: readonly string[]): void {
    chat.repair = null;
    const left = [...review.items.filter(callsForChange).map((i) => i.title), ...issues], pending = review.items.filter((i) => i.status === 'pending').length;
    const waits = pending ? { detail: tpn('ai.review.incomplete', pending) } : {};
    if (!left.length) { say({ role: 'system', tone: 'success', text: t('ai.repair.done'), ...waits }); return; }
    say({ role: 'system', tone: 'warning', text: tpn('ai.repair.left', left.length), detail: left.join(' · ') });
    if (r.way === 'modify') askWay(review, false, 'modify');
  }

  /** The steel sheet's own correction of the profiles, or lighter ones where they are far under capacity, and the review again on what it left. */
  async function steel(what: 'fix' | 'lighten'): Promise<SteelRan> {
    if (!free()) return { how: 'cut' };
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
    let run: FixRun | null = null, failed = false;
    try {
      const r = await correctSteelRun(steelSheets, () => modelStore.loadEpoch === epoch && chat.id === id, what === 'lighten' ? () => steelSheets.lighten(light()) : undefined);
      failed = r.kind === 'failed';
      if (r.kind === 'done') run = r.value;
      else if (r.kind !== 'stale') say({ role: 'system', tone: r.kind === 'failed' ? 'warning' : 'info', text: t(r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : 'ai.steel.cancelled') });
    } finally {
      clearInterval(timer);
      chat.sizing = false;
      chat.runNow = null;
      chat.runAbort = null;
      host.scroll();
    }
    if (!run) { if (chat.reviewed && changedSince(chat, chat.reviewed)) chat.toReview = true; return { how: failed ? 'failed' : 'cut' }; }
    const changes = run.changes.map((c) => `${c.from} → ${c.to} (${tpn('senior.members', c.elementIds.length)})`).join('; ');
    const held = steelCoverage(run.sheet).pending;
    const { key, tone } = correctionSaid(run.stopped, held);
    const said = say({ role: 'system', tone, text: tp(key, { rounds: run.rounds, n: run.changes.length, held }), detail: [changes, run.stuck.length ? tp('ai.steel.stuck', { list: run.stuck.join(', ') }) : ''].filter(Boolean).join(' · ') });
    const after = await review({ after: true, sheet: run.sheet });
    if (before?.steelKg && after?.steelKg && run.changes.length) said.detail = [tp('ai.flow.steelWeight', { from: tonnes(before.steelKg), to: tonnes(after.steelKg) }), said.detail].filter(Boolean).join(' · ');
    return after ? { how: run.stopped === 'maxRounds' ? 'more' : 'done', failing: steelCoverage(run.sheet).fail } : { how: 'cut' };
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

  const cancel = () => { chat.repair = null; chat.runAbort?.abort(); chat.reviewAbort?.abort(); };

  return { facts, review, readWithAi, fix, fixReviewed, repair, carryOn, steel, shrink, cancel };
}
