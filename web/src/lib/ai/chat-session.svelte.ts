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
import { untrack } from 'svelte';
import { authStore } from '../store/auth.svelte';
import { historyStore } from '../store/history.svelte';
import { tabManager } from '../store/tabs.svelte';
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
}

const SAVE_DELAY_MS = 1200;

const newId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * The conversation with the AI, held outside the panel: the panel closes whenever another
 * tool takes its place, and a request in flight still lands here.
 */
export class AiChatSession {
  id = newId();
  owner = $state<string | null>(null);
  startedAt = Date.now();
  messages = $state<ChatMessage[]>([]);
  history = $state<ConversationMessage[]>([]);
  mode = $state<AiMode>('auto');
  input = $state('');
  buildLoading = $state(false);
  buildError = $state<string | null>(null);
  lastDescription = $state('');
  private draft = $state<Record<string, unknown> | null>(null);
  /** The tab the draft was placed in, and the undo step that takes it back. */
  private draftPlace = $state.raw<{ tab: string | null; step: object | null } | null>(null);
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

  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopWatching: (() => void) | null = null;
  private readonly store: (c: SavedChat) => Promise<void>;

  constructor(store: (c: SavedChat) => Promise<void> = storeChat) {
    this.store = store;
  }

  get pendingDraft(): Record<string, unknown> | null { return this.draft; }
  /** Set once the draft is on the canvas: where it stands is read here. */
  set pendingDraft(d: Record<string, unknown> | null) {
    this.draft = d;
    this.draftPlace = d ? { tab: tabManager.activeTabId, step: historyStore.lastStep } : null;
  }

  /** The draft is on the canvas now, not in another tab. */
  get draftHere(): boolean {
    const p = this.draftPlace;
    return !!p && p.tab === tabManager.activeTabId && (!p.step || historyStore.holds(p.step));
  }

  /** Takes the draft off the canvas, with whatever was edited on it since. */
  undoDraft(): void {
    const step = this.draftPlace?.step;
    if (!this.draftHere) return;
    do historyStore.undo(); while (step && historyStore.holds(step));
  }

  /** Lets go of a draft that was undone by hand, or whose tab was closed or took another project. */
  releaseLostDraft(): void {
    const p = this.draftPlace;
    if (!p || this.applying || this.draftHere) return;
    if (p.tab !== tabManager.activeTabId && tabManager.tabs.some((tab) => tab.id === p.tab)) return;
    this.pendingDraft = null;
    this.pendingIndex = -1;
  }

  /** A conversation belongs to the account it was had under: signing in takes up the one in course, leaving the account closes it. */
  followAccount(account: string | null): void {
    if (account === this.owner) return;
    if (this.owner !== null) {
      this.abortController?.abort();
      void this.save();
      this.begin(newId(), Date.now(), [], [], 'auto');
      this.pendingDraft = null;
      this.input = '';
      this.planFiles = [];
      this.tray.take();
    }
    this.owner = account;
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
      $effect(() => {
        const account = authStore.account?.id ?? null;
        untrack(() => this.followAccount(account));
      });
      $effect(() => { this.releaseLostDraft(); });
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
    const kept = savedChat({ id: this.id, owner: this.owner, startedAt: this.startedAt, mode: this.mode, messages: $state.snapshot(this.messages) as ChatMessage[], history: $state.snapshot(this.history) as ConversationMessage[] });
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

export const aiChat = new AiChatSession();
