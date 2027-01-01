import type { HeldRequestCheck } from './request-check/held';
import type { ConversationMessage, ReviewModelResponse, SolverDiagnosticMsg } from './client';
import type { AiIntent, AiMode } from './modes';
import type { DraftFate, ToolCall } from './conversation';
import type { AnyBuildingSpec, Assumption } from './assumptions';
import type { DraftFinding } from './draft-check';
import type { GeneratedSpec } from './capabilities/parametric';
import type { AskSpec } from './capabilities/ask';
import type { KnowledgeBrief, KnowledgeChoice, Objective } from './knowledge/brief';
import type { Unmodelled } from './knowledge/option-facts';
import type { FloorTaken, FloorTurn } from './knowledge/floors/turn';
import type { Knowledge } from './knowledge/alternatives';
import type { LlmProgress } from './providers/types';
import type { ViewedResults } from './results-view';
import type { ModelSnapshot } from '../store/history.svelte';
import { pendingDrafts } from '../store/pending-draft';
import type { SeniorReview } from '../review/senior-review';
import type { OptionResult, OptionRow } from '../review/compare-run';
import { emptyCounts, type DraftCounts } from './stream-progress';
import { AttachmentTray, type AiImage } from './attachments.svelte';
import { savedChat, storeChat, type SavedChat } from './chat-archive';
import type { ConfirmedReading } from '../plan-reading/stair-study';
import type { Scope, ScopeSpec } from './capabilities/choose-scope';
import type { Beyond, Footprint } from './flow/footprint';
import type { Repair } from './flow/repair';
import type { ReviewedModel } from './flow/reviewed';
import type { ReviewNow } from './flow/review-run';
import type { Asked } from './flow/asked';

export interface ChatMessage {
  role: 'user' | 'ai' | 'system';
  text: string;
  meta?: { modelUsed: string; latencyMs: number; tokens: number };
  isBuilding?: boolean;
  changeSummary?: string;
  rawAiResponse?: string;
  /** The draft snapshot pending Apply/Cancel. */
  draft?: Record<string, unknown>;
  images?: AiImage[];
  request?: string;
  building?: AnyBuildingSpec;
  assumptions?: Assumption[];
  /** On the draft of a new plane model: what its tool was told of the members' own weight, null when nothing. */
  selfWeight?: boolean | null;
  findings?: DraftFinding[];
  trust?: string;
  edited?: string[];
  tone?: 'success' | 'info' | 'warning' | 'error';
  detail?: string;
  /** Where the AI's own answer for this draft sits in the history. */
  turn?: number;
  call?: ToolCall | null;
  fate?: DraftFate;
  generated?: GeneratedSpec;
  /** What the AI read and asks before building; `answered` once the person replied. */
  ask?: AskSpec;
  answered?: boolean;
  /** What a senior engineer would check on the model just solved. */
  review?: SeniorReview | 'running';
  /** The model, codes and design data the review was taken of (`reviewKey`): once they change, the review is of something that is gone. */
  reviewedOn?: string;
  /** Shed options built, sized and weighed side by side (`compare_shed_options`). */
  comparison?: OptionRow[] | 'running';
  comparisonNow?: string;
  /** Keys `comparedModels`: a message's index moves once the chat is trimmed. */
  compareId?: number;
  recommended?: number;
  /** What the options were ranked by, where it is not their weight. */
  rankedBy?: Objective;
  /** What of the brief the options compared do not carry: ranked again, none of them wins either. */
  unmodelled?: Unmodelled[];
  taken?: number;
  /** The generator's own assumptions (i18n keys), written onto the provenance when applied. */
  generatorAssumptions?: string[];
  /** What a comparison's options were all sized on, shown with its table. */
  hypotheses?: string[];
  /** A brief the app answers from its accumulated knowledge, and the option the person took. */
  knowledge?: { brief: KnowledgeBrief; knowledge: Knowledge; chosen: KnowledgeChoice | null };
  /** A concrete building's floors, proposed on this device under a code; what they come to is worked out again from the brief. */
  floors?: FloorTurn;
  /** The option of those floors this draft was made from. */
  floor?: FloorTaken;
  /** The AI's own reading of the solved model, beside the app's review. */
  aiReview?: ReviewModelResponse | 'running' | null;
  aiReviewError?: string;
  /** A status the app worked out by itself: the interpreted load against the solved one, or the message against the model applied. */
  check?: 'load' | 'request';
  requestCheck?: HeldRequestCheck | null;
  /** Which results the AI was given with this message or read for its review: the case, combination, envelope or sum, and the model's revision. */
  read?: ViewedResults;
  /** The service still holds a request of the account's: offered to be let go. */
  release?: 'offered' | 'running' | 'done';
  /** The two ways to take a change of the model, and the one the person chose. */
  scope?: { spec: ScopeSpec; request: string; chosen: Scope | null; repair?: { onReviewed: boolean } };
  /** What this draft does to the members of the model it was asked on; `whole`: it takes the place of all of them. */
  footprint?: Footprint & { whole: boolean };
  /** What the person had selected when they asked for this draft, and what the draft changes beyond it. */
  asked?: { elements: number[]; nodes: number[] };
  beyond?: Beyond;
  /** Names the review of `AiChatSession.reviewed`. */
  reviewId?: number;
  /** The draft starts from the model as it was reviewed, without what the person changed after. */
  fromReviewed?: boolean;
  /** The draft starts from the model as it was when it was asked for, without what the person changed while the AI worked. */
  fromAsked?: boolean;
  /** What the person asked this answer to do, when they said it: a correction of it keeps to that. */
  intent?: AiIntent;
  /** A request that failed, to be sent again as it was. */
  retry?: Asked;
}

const SAVE_DELAY_MS = 1200;

const newId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

interface ModelMark { epoch: number; version: number }

/**
 * The conversation with the AI, held outside the panel: the panel closes whenever another
 * tool takes its place, and a request in flight still lands here. Each tab has its own
 * (`chat-tabs.svelte.ts`), and what changes a model waits until its tab is on screen.
 */
export class AiChatSession {
  id = newId();
  startedAt = Date.now();
  messages = $state<ChatMessage[]>([]);
  history = $state<ConversationMessage[]>([]);
  mode = $state<AiMode>('auto');
  input = $state('');
  buildLoading = $state(false);
  buildError = $state<string | null>(null);
  lastDescription = $state('');
  pendingDraft = $state<Record<string, unknown> | null>(null);
  pendingIndex = $state(-1);
  /** A change was applied after the last review: the review on hand is of another model. */
  toReview = $state(false);
  /** The model the engine's complaints are about. */
  solverOn = $state<string | null>(null);
  /** The last review taken here, with the model it was taken of. */
  reviewed = $state.raw<ReviewedModel | null>(null);
  reviewSeq = 0;
  /** The person asked to fix a review of a model they changed since: they choose which one to start from. */
  staleAsk = $state(false);
  /** The way changes are taken in this conversation, once the person chose it. */
  scope = $state<Scope | null>(null);
  /** The person was told that the first messages of this conversation are no longer sent. */
  cutTold = false;
  /** The correction of a review in course; none once the person asks for something else, cancels it or gives its draft up. */
  repair: Repair | null = null;
  /** Where the app's own work on the model is: a review, the steel sheet. */
  runNow = $state<ReviewNow | null>(null);
  runAbort: AbortController | null = null;
  /** The model as a generator left it when its draft was applied: while it is still that, the generator can give it back corrected. */
  generatedAs: string | null = null;
  /** The model the draft on the canvas was asked on. */
  beforeDraft: Record<string, unknown> | null = null;
  /** The model the tab had accepted when the draft was put on its canvas: what is saved while the draft waits, and what discarding goes back to. */
  accepted: ModelSnapshot | null = null;
  /** The undo step that put the draft on the canvas: another one on top means it was changed by hand since. */
  draftStep: object | null = null;
  abortController = $state<AbortController | null>(null);
  lastSolverDiagnostics = $state<SolverDiagnosticMsg[]>([]);
  streamPhase = $state<LlmProgress['phase'] | null>(null);
  streamCounts = $state<DraftCounts>(emptyCounts());
  buildStartedAt = $state(0);
  sizing = $state(false);
  comparing = $state(false);
  reviewing = $state(false);
  applying = $state(false);
  planFiles = $state<File[]>([]);
  readonly tray = new AttachmentTray();
  /** The sized model of each option, kept out of the reactive state: a model per row is heavy to track. */
  readonly comparedModels = new Map<number, OptionResult[]>();
  compareSeq = 0;
  lastCountAt = 0;
  selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null = null;
  /** The UI store's self-weight mark once the pending draft was on the canvas: a different one by Apply means somebody set it since. */
  selfWeightAsDrafted: number | null = null;
  handoffBase: { snapshot: ModelSnapshot; step: unknown } | null = null;
  /** The confirmed plan reading this conversation was asked to build from: its buildings keep to it until the conversation changes or a drawing of another kind comes in. */
  reading: ConfirmedReading | null = null;
  /** Counts what was said since, so the panel showing it scrolls there: a request may outlive the panel it was sent from. */
  said = $state(0);
  shown = true;
  closed = false;
  /** Changes whenever its tab leaves the screen or comes back. */
  visit = 0;
  /** Cuts the AI's reading of the results, asked apart from the messages. */
  reviewAbort: AbortController | null = null;
  private left: ModelMark | null = null;
  private elsewhere: ModelMark = { epoch: 0, version: 0 };
  private waiting: Array<(here: boolean) => void> = [];

  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopWatching: (() => void) | null = null;
  private readonly store: (c: SavedChat) => Promise<void>;

  /** A draft was waiting when the account changed and its conversation went: what the tab had accepted is still held, and the panel takes the draft off the canvas when it is next on screen. */
  draftLeft = $state(false);

  /** The account the conversation is had under. */
  owner: string | null;

  constructor(store: (c: SavedChat) => Promise<void> = storeChat, readonly tabId = '', private readonly now: () => ModelMark = () => ({ epoch: 0, version: 0 }), private readonly place: () => { owner: string | null; project?: string; projectName: string } = () => ({ owner: null, projectName: '' })) {
    this.store = store;
    this.owner = place().owner;
    pendingDrafts.watch(tabId, this.held);
  }

  private readonly held = () => (this.pendingDraft && this.accepted ? { model: this.accepted, selfWeight: this.selfWeightBeforeDraft } : null);

  /** The project its tab holds now; a tab that says none is its own project. */
  get project(): string { return this.place().project ?? this.tabId; }

  /** The tab's model by its load and version, the same after a visit to other tabs: what those loaded and changed is not counted. */
  get mark(): ModelMark {
    if (this.left) return this.left;
    const at = this.now();
    return { epoch: at.epoch - this.elsewhere.epoch, version: at.version - this.elsewhere.version };
  }

  leave(): void {
    if (!this.shown) return;
    if (__PUBLIC_FEATURES__.aiRequestCheck) for (const m of this.messages) if (m.requestCheck) m.requestCheck = null;
    this.left = this.mark;
    this.shown = false;
    this.visit++;
  }

  arrive(): void {
    if (this.shown || this.closed || !this.left) return;
    const at = this.now();
    this.elsewhere = { epoch: at.epoch - this.left.epoch, version: at.version - this.left.version };
    this.left = null;
    this.shown = true;
    this.visit++;
    this.settle(true);
  }

  /** The tab is gone: its request is cut and the conversation kept. */
  close(): void {
    this.leave();
    this.closed = true;
    pendingDrafts.unwatch(this.tabId, this.held);
    this.abortController?.abort();
    this.reviewAbort?.abort();
    this.runAbort?.abort();
    this.settle(false);
    void this.save();
    this.stopWatching?.();
    this.stopWatching = null;
  }

  private settle(here: boolean): void {
    for (const go of this.waiting.splice(0)) go(here);
  }

  /** Resolves once its tab is on screen, at once when it is; false when the tab was closed. */
  whenShown(): Promise<boolean> {
    if (this.closed || this.shown) return Promise.resolve(!this.closed);
    return new Promise((go) => this.waiting.push(go));
  }

  /** Runs work that reads the tab's model as it goes, again from the start when the tab left the screen meanwhile; null once the tab is closed. */
  async onScreen<T>(work: () => Promise<T>): Promise<{ value: T } | null> {
    while (await this.whenShown()) {
      const visit = this.visit;
      try {
        const value = await work();
        if (visit === this.visit) return { value };
      } catch (err) {
        if (visit === this.visit) throw err;
      }
    }
    return null;
  }

  get busy(): boolean {
    return !!this.pendingDraft || this.applying || this.buildLoading || this.comparing || this.reviewing || this.sizing;
  }

  /** Keeps the conversation on this device a moment after it changes, and when the page goes away; started once, by the first panel shown. */
  watch(): void {
    if (this.stopWatching || typeof window === 'undefined') return;
    const stopEffect = $effect.root(() => {
      $effect(() => {
        void this.messages.length;
        void this.history.length;
        void this.messages.at(-1)?.text;
        this.later();
      });
    });
    const flush = () => { void this.save(); };
    window.addEventListener('pagehide', flush);
    this.stopWatching = () => { stopEffect(); window.removeEventListener('pagehide', flush); };
  }

  private later(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.save(); }, SAVE_DELAY_MS);
  }

  save(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const kept = savedChat({
      id: this.id, startedAt: this.startedAt, mode: this.mode, messages: $state.snapshot(this.messages) as ChatMessage[], history: $state.snapshot(this.history) as ConversationMessage[],
      place: { owner: this.owner, project: this.project, projectName: this.place().projectName },
    });
    return kept ? this.store(kept).catch(() => undefined) : Promise.resolve();
  }

  /**
   * A conversation is had under one account. Signing in takes up the one in course; leaving the
   * account, or changing it, keeps that one for its owner and starts another, so that nothing said
   * under one account goes to the provider under the next.
   */
  followAccount(owner: string | null): void {
    if (owner === this.owner) return;
    if (this.owner === null) { this.owner = owner; return; }
    this.abortController?.abort();
    void this.save();
    this.owner = owner;
    const waiting = this.pendingDraft ? { accepted: this.accepted, beforeDraft: this.beforeDraft, draftStep: this.draftStep } : null;
    this.begin(newId(), Date.now(), [], [], 'auto');
    if (waiting) Object.assign(this, waiting, { draftLeft: true });
    this.input = '';
  }

  /** A fresh conversation: the one left is kept first, and the model on the canvas stays. */
  async reset(): Promise<void> {
    await this.save();
    this.begin(newId(), Date.now(), [], [], 'auto');
  }

  /** Takes up a kept conversation where it was left; the one in course is kept first. */
  async resume(c: SavedChat): Promise<void> {
    await this.save();
    this.begin(c.id, c.startedAt, c.messages.map((m) => ({ ...m })), c.history.map((h) => ({ ...h })), c.mode);
    this.lastDescription = [...c.messages].reverse().find((m) => m.role === 'user')?.text ?? '';
  }

  private begin(id: string, startedAt: number, messages: ChatMessage[], history: ConversationMessage[], mode: AiMode): void {
    this.id = id;
    this.startedAt = startedAt;
    this.messages = messages;
    this.history = history;
    this.mode = mode;
    this.cutTold = false;
    this.buildError = null;
    this.lastDescription = '';
    this.pendingIndex = -1;
    this.toReview = false;
    this.solverOn = null;
    this.reviewed = null;
    this.staleAsk = false;
    this.scope = null;
    this.repair = null;
    this.beforeDraft = null;
    this.accepted = null;
    this.draftStep = null;
    this.generatedAs = null;
    this.lastSolverDiagnostics = [];
    this.reading = null;
    this.comparedModels.clear();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
  }
}
