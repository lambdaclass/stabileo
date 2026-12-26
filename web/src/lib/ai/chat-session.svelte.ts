import type { ConversationMessage, ReviewModelResponse, SolverDiagnosticMsg } from './client';
import type { AiMode } from './modes';
import type { DraftFate, ToolCall } from './conversation';
import type { AnyBuildingSpec, Assumption } from './assumptions';
import type { DraftFinding } from './draft-check';
import type { GeneratedSpec } from './capabilities/parametric';
import type { AskSpec } from './capabilities/ask';
import type { KnowledgeBrief, KnowledgeChoice } from './knowledge/brief';
import type { Knowledge } from './knowledge/alternatives';
import type { LlmProgress } from './providers/types';
import type { ModelSnapshot } from '../store/history.svelte';
import type { SeniorReview } from '../review/senior-review';
import type { OptionResult, OptionRow } from '../review/compare-run';
import { emptyCounts, type DraftCounts } from './stream-progress';
import { AttachmentTray, type AiImage } from './attachments.svelte';
import { savedChat, storeChat, type SavedChat } from './chat-archive';
import type { ConfirmedReading } from '../plan-reading/stair-study';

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
  /** The model the review was taken of (load epoch and version): once it changes, the review is of a model that is gone. */
  reviewedOn?: string;
  /** Shed options built, sized and weighed side by side (`compare_shed_options`). */
  comparison?: OptionRow[] | 'running';
  comparisonNow?: string;
  /** Keys `comparedModels`: a message's index moves once the chat is trimmed. */
  compareId?: number;
  recommended?: number;
  taken?: number;
  /** The generator's own assumptions (i18n keys), written onto the provenance when applied. */
  generatorAssumptions?: string[];
  /** What a comparison's options were all sized on, shown with its table. */
  hypotheses?: string[];
  /** A brief the app answers from its accumulated knowledge, and the option the person took. */
  knowledge?: { brief: KnowledgeBrief; knowledge: Knowledge; chosen: KnowledgeChoice | null };
  /** The AI's own reading of the solved model, beside the app's review. */
  aiReview?: ReviewModelResponse | 'running' | null;
  aiReviewError?: string;
  /** The service still holds a request of the account's: offered to be let go. */
  release?: 'offered' | 'running' | 'done';
  /** The kept intent this not-run message offers to retry, by key. */
  spendRetry?: string;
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
  justApplied = $state(false);
  abortController = $state<AbortController | null>(null);
  lastSolverDiagnostics = $state<SolverDiagnosticMsg[]>([]);
  streamPhase = $state<LlmProgress['phase'] | null>(null);
  streamCounts = $state<DraftCounts>(emptyCounts());
  buildStartedAt = $state(0);
  sizingIndex = $state(-1);
  sizingNow = $state('');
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

  constructor(store: (c: SavedChat) => Promise<void> = storeChat, readonly tabId = '', private readonly now: () => ModelMark = () => ({ epoch: 0, version: 0 })) {
    this.store = store;
  }

  /** The tab's model by its load and version, the same after a visit to other tabs: what those loaded and changed is not counted. */
  get mark(): ModelMark {
    if (this.left) return this.left;
    const at = this.now();
    return { epoch: at.epoch - this.elsewhere.epoch, version: at.version - this.elsewhere.version };
  }

  leave(): void {
    if (!this.shown) return;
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
    this.abortController?.abort();
    this.reviewAbort?.abort();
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
    return !!this.pendingDraft || this.applying || this.buildLoading || this.comparing || this.reviewing || this.sizingIndex >= 0;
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
    const kept = savedChat({ id: this.id, startedAt: this.startedAt, mode: this.mode, messages: $state.snapshot(this.messages) as ChatMessage[], history: $state.snapshot(this.history) as ConversationMessage[] });
    return kept ? this.store(kept).catch(() => undefined) : Promise.resolve();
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
    this.buildError = null;
    this.lastDescription = '';
    this.pendingIndex = -1;
    this.justApplied = false;
    this.lastSolverDiagnostics = [];
    this.reading = null;
    this.comparedModels.clear();
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
  }
}
