<script lang="ts">
  import { untrack } from 'svelte';
  import { is3DWorkspace } from '../lib/utils/workspace';
  import { resultsStore, modelStore, uiStore, historyStore } from '../lib/store';
  import { t, tp, tpn, i18n } from '../lib/i18n';
  import { aiKeys } from '../lib/ai/keys.svelte';
  import { aiService, formatTokens } from '../lib/ai/service.svelte';
  import { aiApi } from '../lib/api/ai';
  import { modelName } from '../lib/ai/keys.svelte';
  import { authStore } from '../lib/store/auth.svelte';
  import { feedbackDialog } from '../lib/store/feedback-dialog.svelte';
  import AiKeySettings from './AiKeySettings.svelte';
  import { aiBackendConfigured, reviewModel, buildArtifact, buildModel, buildModelContext, type BuildModelResponse } from '../lib/ai/client';
  import { runGlobalSolve } from '../lib/engine/live-calc';
  import type { ModelSnapshot } from '../lib/store/history.svelte';
  import { compactSnapshotForAi, isValidReleaseShape, normalizeSnapshotReleases } from '../lib/ai/build-model';
  import { aiTakesImages } from '../lib/ai/client';
  import { dataUrl, isDxfFile, type AiImage } from '../lib/ai/attachments.svelte';
  import type { ChatMessage } from '../lib/ai/chat-session.svelte';
  import { aiTabs } from '../lib/ai/chat-tabs.svelte';
  import { type ChatHost, commandDocs } from '../lib/ai/app-control';
  import { runAppTurn } from '../lib/ai/app-turn';
  import { initSolver } from '../lib/engine/wasm-solver';
  import type { SavedChat } from '../lib/ai/chat-archive';
  import AiChatHistory from './ai/AiChatHistory.svelte';
  import { planReading } from '../lib/plan-reading/store.svelte';
  import { planHandoff } from '../lib/plan-reading/handoff.svelte';
  import { planFileKind } from '../lib/plan-reading/ingest';
  import { dxfAttachment } from '../lib/ai/dxf-attachment';
  import { draftBuilding } from '../lib/pro/ai-building/draft';
  import { extentOf, frameModel, quietDraftView, restoreDraftView } from '../lib/ai/draft-view';
  import AiComposer from './ai/AiComposer.svelte';
  import AiPanelHeader from './ai/AiPanelHeader.svelte';
  import AiReviewCard from './ai/AiReviewCard.svelte';
  import { slashMode } from '../lib/ai/modes';
  import { solveAsking, solveNow } from '../lib/actions/solve';
  import AiAttachmentStrip from './ai/AiAttachmentStrip.svelte';
  import AiBuildStatus from './ai/AiBuildStatus.svelte';
  import { buildReplay, finishReplay, playReplay } from '../lib/ai/build-replay.svelte';
  import { countDraft, emptyCounts } from '../lib/ai/stream-progress';
  import { clearLivePreview, previewOf, showLivePreview } from '../lib/ai/live-preview.svelte';
  import type { LlmProgress } from '../lib/ai/providers/types';
  import AiDraftCard from './ai/AiDraftCard.svelte';
  import AiAskCard from './ai/AiAskCard.svelte';
  import SeniorReviewCard from './ai/SeniorReviewCard.svelte';
  import { reviewFindings, seniorReview, withSteelSheet, type SeniorReview } from '../lib/review/senior-review';
  import { steelSheets } from '../lib/store/steel-sheets.svelte';
  import { correctionSaid, correctSteelRun, verifySteelRun } from '../lib/ai/steel-run';
  import { checksContext } from '../lib/ai/review-risk';
  import { steelCoverage } from '../lib/review/senior-review';
  import type { SteelSheet } from '../lib/steel-sheets/sheet';
  import { steelBasis } from '../lib/ai/knowledge/project-basis';
  import CompareCard from './ai/CompareCard.svelte';
  import { selectionContext } from '../lib/ai/selection-context';
  import { runComparison, lightestSound, takeOption } from '../lib/review/compare-run';
  import type { CompareSpec } from '../lib/ai/capabilities/compare';
  import { askAnswerPrompt, type AskSpec } from '../lib/ai/capabilities/ask';
  import { buildingAssumptions, snapshotAssumptions, withEdits, type AnyBuildingSpec, type Assumption, type EditableField } from '../lib/ai/assumptions';
  import { draftFindings, noteRefused } from '../lib/ai/draft-check';
  import { appliedOutcome } from '../lib/ai/applied-outcome';
  import { designDraftFindings } from '../lib/ai/knowledge/design-findings';
  import { aiProvenance } from '../lib/ai/ai-provenance';
  import { assistantBrief } from '../lib/ai/handoff';
  import { concreteId } from '../lib/pro/ai-building/draft';
  import { buildingSummary } from '../lib/pro/ai-building/spec';
  import { planBuildingSummary } from '../lib/pro/ai-building/plan-spec';
  import { examplesUi } from '../lib/store/examples-ui.svelte';
  import { aiExamples, examplePlace } from '../lib/ai/examples';
  import { regulationsStore } from '../lib/store/regulations.svelte';
  import { workingCountry } from '../lib/store/working-country';
  import { guarded } from '../lib/ai/spend-guard';
  import type { SpendRun } from '../lib/ai/reservation';
  import { KEEP_INTENT, mayHold, notRunMessage, panelIntents, spendControlState, spendErrorKey, spendOperation, spendPrompt, type KeptIntent } from '../lib/ai/spend-control.svelte';
  import { tabManager } from '../lib/store/tabs.svelte';
  import { placeGenerated } from '../lib/ai/generated-place';
  import { placeBridge } from '../lib/ai/bridge-place';
  import type { BridgeSpec } from '../lib/bridge/spec';
  import type { GeneratedSpec } from '../lib/ai/capabilities/parametric';
  import { generatedAssumptions, generatedWithEdits } from '../lib/ai/assumptions';
  import { NOTE, type DraftFate, carryHandEdits, correctionPrompt, reviewPrompt, draftTurn, failedCallTurn, historyToSend, isClearCommand, toolCallOf, withHandEdits, withNote, type ToolCall } from '../lib/ai/conversation';
  import { findingLine } from '../lib/ai/feedback';
  import { draftIssueLines, modelDigest } from '../lib/ai/model-digest';
  import { aiTelemetry, recordFailure, recordResponse } from '../lib/ai/telemetry';
  import { AiToolCallError } from '../lib/ai/capabilities/limits';
  import KnowledgeCard from './ai/KnowledgeCard.svelte';
  import { asCompareSpec, estimateSeconds, knowledgeFor, optimizeAlternatives, plainAlternative, rankResults, rankedDigest, type Alternative, type Knowledge } from '../lib/ai/knowledge/alternatives';
  import type { KnowledgeBrief, KnowledgeChoice } from '../lib/ai/knowledge/brief';
  import { applySystemSpec } from '../lib/ai/knowledge/system-apply';
  import type { SystemSpec } from '../lib/ai/knowledge/system-spec';

  /**
   * `docked` — the body without its own chrome, for rendering inside a panel.
   *
   * The assistant used to be a 380 px container beside the app. It is a panel
   * destination now, so the heading, the ✕ and — on a phone — the sheet and its
   * drag all come from the panel. See `BasicPanel` and `ProPanel`.
   */
  let { docked = false }: { docked?: boolean } = $props();

  let showKeySettings = $state(false);
  $effect(() => {
    if (authStore.aiServiceEnabled && authStore.isAuthenticated) void aiService.refresh();
    else aiService.account = null;
  });
  const PROVIDER_ACCOUNT = { anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter' } as const;

  const chat = aiTabs.current();
  const tray = chat.tray;
  const comparedModels = chat.comparedModels;
  chat.watch();
  let showChats = $state(false);

  // ─── Internal limits ───
  const MAX_MESSAGE_LENGTH = 2000;
  const MAX_CHAT_HISTORY = 50;

  /** Read as they are now: an answer may land after the panel it was asked from is gone, where a derived value no longer changes. */
  const now = {
    get aiEnabled() { return aiKeys.active !== null || aiBackendConfigured; },
    get is3DMode() { return uiStore.is3DWorkspace; },
    get hasResults() { return (uiStore.is3DWorkspace ? resultsStore.results3D : resultsStore.results) !== null; },
    get inPro() { return uiStore.analysisMode === 'pro'; },
    get hasModel() { return modelStore.nodes.size > 0 && modelStore.elements.size > 0; },
    get modelBusy() { return chat.comparing || chat.sizingIndex >= 0 || chat.reviewing || chat.applying; },
  };

  $effect(() => {
    untrack(() => { if (chat.pendingDraft) quietDraftView(); });
    return () => { if (chat.shown) restoreDraftView(); };
  });
  const takesImages = $derived(aiTakesImages());
  let dragging = $state(false);

  $effect(() => { tray.dxfReader = now.inPro ? dxfAttachment : null; });

  const readsPlans = $derived(__PUBLIC_FEATURES__.planReading && now.inPro);

  function routePlans(files: File[]): File[] {
    const plans = files.filter((f) => planFileKind(f));
    if (plans.length) chat.planFiles = plans;
    if (plans.some((f) => planFileKind(f) === 'pdf')) { planReading.openWith(plans); return files.filter((f) => planFileKind(f) !== 'pdf'); }
    return files;
  }
  $effect(() => { tray.planRouter = readsPlans ? routePlans : null; });

  function offerFiles(files: File[]) {
    if (readsPlans && files.some((f) => planFileKind(f) === 'pdf')) { void tray.add(files); return true; }
    const images = files.filter((f) => f.type.startsWith('image/') || (now.inPro && isDxfFile(f)));
    if (images.length === 0) return false;
    if (!now.aiEnabled || chat.buildLoading || chat.pendingDraft) return true;
    if (!takesImages) tray.refuse('unavailable');
    else void tray.add(images);
    return true;
  }

  function handlePaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])];
    if (offerFiles(files)) e.preventDefault();
  }

  function handleDrop(e: DragEvent) {
    dragging = false;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length === 0) return;
    e.preventDefault();
    if (!offerFiles(files)) tray.refuse('type');
  }

  function handleDragOver(e: DragEvent) {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    dragging = true;
  }

  let chatContainer = $state<HTMLDivElement>(undefined as any);
  /** The question card the person can still answer: the last one asked. */
  const lastAskIndex = $derived(chat.messages.findLastIndex((m) => !!m.ask));
  let editingDraft = $state(false);

  function assistantName(modelUsed: string): string {
    const a = aiKeys.active;
    if (a?.service) return `${t('ai.source.stabileo')} · ${modelName(a.model ?? modelUsed)}`;
    return a ? `${PROVIDER_ACCOUNT[a.provider]} · ${modelUsed}` : modelUsed;
  }

  async function noteTrust(msg: ChatMessage, meta: { modelUsed: string; latencyMs: number; inputTokens: number; outputTokens: number }, balanceBefore: number | null) {
    const seconds = (meta.latencyMs / 1000).toFixed(1);
    const model = assistantName(meta.modelUsed);
    let text: string;
    if (aiKeys.active?.service && balanceBefore !== null) {
      await aiService.refresh();
      const after = aiService.account?.balance_micros ?? balanceBefore;
      text = tp('ai.trust.service', { model, seconds, amount: formatTokens(Math.max(0, balanceBefore - after), i18n.locale, 'charge') });
    } else {
      text = tp('ai.trust.own', { model, seconds, tokens: (meta.inputTokens + meta.outputTokens).toLocaleString(i18n.locale) });
    }
    msg.trust = text;
  }

  function pushDraftMessage(m: ChatMessage, meta: BuildModelResponse['meta'] | undefined, balanceBefore: number | null) {
    chat.messages.push({ ...m, findings: [...draftFindings(!!m.building), ...designDraftFindings(m.building)], turn: chat.history.length - 1, call: toolCallOf(m.rawAiResponse) });
    chat.pendingIndex = chat.messages.length - 1;
    if (meta) void noteTrust(chat.messages[chat.pendingIndex]!, meta, balanceBefore);
  }

  const concreteName = () => modelStore.materials.get(concreteId())?.name ?? '';

  /** Tells the AI, and shows in the chat, what became of a draft. */
  function settleDraft(msg: ChatMessage | undefined, fate: DraftFate) {
    noteDraft(msg, NOTE[fate]);
    if (msg?.draft) msg.fate = fate;
  }

  function noteDraft(msg: ChatMessage | undefined, note: string) {
    const turn = msg?.turn;
    const entry = turn === undefined ? undefined : chat.history[turn];
    if (entry) chat.history[turn!] = { ...entry, content: withNote(entry.content, note) };
  }

  function rememberExchange(sent: string, images: AiImage[], resp: BuildModelResponse) {
    const call = toolCallOf(resp.rawAiResponse);
    chat.history = [
      ...chat.history,
      { role: 'user', content: sent, ...(images.length ? { images } : {}) },
      { role: 'assistant', content: call ? draftTurn(resp.message || '', call) : resp.message || resp.rawAiResponse || '' },
    ];
  }

  /** Keeps the request and the call the app refused in the history, so the next request can correct it. */
  function rememberFailure(sent: string, images: AiImage[], err: AiToolCallError) {
    chat.history = [
      ...chat.history,
      { role: 'user', content: sent, ...(images.length ? { images } : {}) },
      { role: 'assistant', content: failedCallTurn(err.rawAiResponse, err.message) },
    ];
  }

  function answerAsk(index: number, answer: { reading: string[]; choices: string[]; decideForMe: boolean }) {
    const msg = chat.messages[index];
    if (!msg?.ask || msg.answered || chat.buildLoading || refusedByOtherTab()) return;
    msg.answered = true;
    const ask = $state.snapshot(msg.ask) as AskSpec;
    const corrected = ask.reading.flatMap((r, k) => { const now = answer.reading[k]?.trim() || r.value; return now !== r.value ? [`${r.label}: ${now}`] : []; });
    const shown = answer.decideForMe ? t('ai.ask.decided') : [
      ...(ask.reading.length && !corrected.length ? [t('ai.ask.readingOk')] : corrected),
      ...ask.questions.map((q, k) => `${q.question} ${answer.choices[k]}`),
    ].join(' · ');
    void handleBuildSend({ text: shown, prompt: askAnswerPrompt(ask, answer), keepReading: true });
  }

  /** Takes the draft being corrected off the canvas, as the corrected one is about to take its place. */
  // A Basic draft turns self-weight on, which is view state outside the undo history.
  function restoreSelfWeight() {
    if (chat.selfWeightBeforeDraft) {
      uiStore.includeSelfWeight = chat.selfWeightBeforeDraft.on;
      uiStore.selfWeightCaseId = chat.selfWeightBeforeDraft.caseId;
    }
    chat.selfWeightBeforeDraft = null;
  }

  function replacePending(prev: ChatMessage) {
    finishReplay();
    historyStore.undo();
    restoreSelfWeight();
    settleDraft(prev, 'replaced');
    chat.pendingDraft = null;
    chat.pendingIndex = -1;
  }

  function placeBuilding(spec: AnyBuildingSpec): Record<string, unknown> {
    return placeDraft(() => {
      const placed = draftBuilding(spec, { reading: chat.reading });
      noteRefused('refused' in placed ? (placed.refused as string[]) : [], 'problems' in placed ? (placed.problems as string[]) : []);
    });
  }

  /** Puts a draft on the canvas as one undo step and shows it; undone again when placing throws. */
  function placeDraft(place: () => void): Record<string, unknown> {
    tabManager.dropRestoredSolve();
    const before = historyStore.lastStep;
    chat.selfWeightBeforeDraft ??= { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
    noteRefused([]);
    try {
      place();
    } catch (err) {
      if (historyStore.lastStep !== before) historyStore.undo();
      restoreSelfWeight();
      throw err;
    }
    resultsStore.clear();
    quietDraftView();
    frameModel();
    revealDraft();
    return $state.snapshot(modelStore.snapshot()) as unknown as Record<string, unknown>;
  }

  function handleRedraft(index: number, edits: Partial<Record<EditableField, number>>) {
    const msg = chat.messages[index];
    if (!(msg?.building || msg?.generated) || !chat.pendingDraft || index !== chat.pendingIndex) return;
    finishReplay();
    historyStore.undo();
    const generated = msg.generated ? generatedWithEdits($state.snapshot(msg.generated) as GeneratedSpec, edits) : null;
    const spec = generated ?? withEdits($state.snapshot(msg.building) as AnyBuildingSpec, edits);
    let draft: Record<string, unknown>;
    let placed: ReturnType<typeof placeGenerated> | undefined;
    try {
      draft = generated ? placeDraft(() => { placed = placeGenerated(generated, new Date().toISOString()); }) : placeBuilding(spec as AnyBuildingSpec);
    } catch (e: any) {
      restoreDraftView();
      frameModel();
      chat.pendingDraft = null;
      chat.pendingIndex = -1;
      chat.messages.push({ role: 'system', tone: 'error', text: e.message || t('ai.buildFailed') });
      scrollChatToBottom();
      return;
    }
    chat.pendingDraft = draft;
    const changed = new Set([...(msg.edited ?? []), ...Object.keys(edits)]);
    msg.edited = [...changed];
    msg.draft = draft;
    if (generated) {
      msg.generated = generated;
    } else {
      const b = spec as AnyBuildingSpec;
      msg.building = b;
      msg.changeSummary = 'kind' in b ? planBuildingSummary(b) : buildingSummary(b);
    }
    msg.assumptions = (generated ? generatedAssumptions(generated, msg.request ?? '', placed!.material, now.inPro, placed!.notes) : buildingAssumptions(spec as AnyBuildingSpec, msg.request ?? '', concreteName()))
      .map((a) => (a.edit?.some((e) => changed.has(e.field)) ? { ...a, source: 'message' as const } : a));
    msg.findings = [...draftFindings(!generated), ...designDraftFindings(generated ? undefined : spec as AnyBuildingSpec)];
    const entry = msg.turn === undefined ? undefined : chat.history[msg.turn];
    if (entry && msg.call) chat.history[msg.turn!] = { ...entry, content: draftTurn(msg.text, withHandEdits($state.snapshot(msg.call) as ToolCall, spec as AnyBuildingSpec, msg.edited), msg.edited) };
    chat.messages.push({ role: 'system', tone: 'info', text: t('ai.draft.updated') });
    scrollChatToBottom();
  }


  async function copyForAssistant() {
    const untouched = chat.handoffBase && historyStore.lastStep === chat.handoffBase.step;
    const snapshot = untouched ? chat.handoffBase!.snapshot : ($state.snapshot(modelStore.snapshot()) as unknown as ModelSnapshot);
    try {
      await navigator.clipboard.writeText(assistantBrief(snapshot, chat.lastDescription));
      uiStore.toast(t('ai.handoff.copied'), 'success');
    } catch {
      uiStore.toast(t('ai.handoff.failed'), 'error');
    }
  }

  $effect(() => () => { if (chat.shown) { finishReplay(); clearLivePreview(); } });

  function startStream() {
    chat.streamPhase = null;
    chat.streamCounts = emptyCounts();
    chat.buildStartedAt = Date.now();
    chat.lastCountAt = 0;
  }
  /** The project an AI answer was asked for: an answer arriving after another project opened is not placed in it. */
  let streamEpoch: number | null = null;
  function projectChanged(epoch: number): boolean {
    if (chat.mark.epoch === epoch) return false;
    chat.messages.push({ role: 'system', tone: 'info', text: t('ai.projectChanged') });
    scrollChatToBottom();
    return true;
  }
  function onStreamProgress(p: LlmProgress) {
    if (streamEpoch !== null && chat.mark.epoch !== streamEpoch) return;
    chat.streamPhase = p.phase;
    if (p.input === undefined) return;
    const now = performance.now();
    if (now - chat.lastCountAt < 200) return;
    chat.lastCountAt = now;
    chat.streamCounts = countDraft(p.input);
    if (chat.shown && buildReplay.live) showLivePreview(previewOf(p.tool, p.input));
  }
  function revealDraft() {
    if (buildReplay.live) void playReplay();
  }

  /** To the end of the conversation, or to the start of its last message when that one is taller than the panel. */
  function scrollChatToBottom() { chat.said = untrack(() => chat.said) + 1; }
  $effect(() => {
    void chat.said;
    if (!chatContainer) return;
    const timer = setTimeout(() => {
      if (!chatContainer) return;
      const last = [...chatContainer.querySelectorAll('.chat-msg')].at(-1);
      const start = last ? last.getBoundingClientRect().top - chatContainer.getBoundingClientRect().top + chatContainer.scrollTop - 8 : 0;
      chatContainer.scrollTop = Math.min(chatContainer.scrollHeight, start);
    }, 50);
    return () => clearTimeout(timer);
  });

  // ─── Validation ───

  interface ValidationResult {
    valid: boolean;
    errors: string[];
  }

  function validateSnapshot(snapshot: Record<string, unknown>): ValidationResult {
    const errors: string[] = [];
    const nodes = snapshot.nodes as Array<[number, { id: number; x: number; y: number; z?: number }]> | undefined;
    const elements = snapshot.elements as Array<[number, { id: number; nodeI: number; nodeJ: number }]> | undefined;
    const supports = snapshot.supports as Array<[number, { id: number; nodeId: number; type: string }]> | undefined;
    const materials = snapshot.materials as Array<[number, unknown]> | undefined;
    const sections = snapshot.sections as Array<[number, unknown]> | undefined;

    if (!nodes || !Array.isArray(nodes) || nodes.length < 2) {
      errors.push(t('ai.val.minNodes'));
    }
    if (!elements || !Array.isArray(elements) || elements.length < 1) {
      errors.push(t('ai.val.minElements'));
    }
    if (!supports || !Array.isArray(supports) || supports.length < 1) {
      errors.push(t('ai.val.minSupports'));
    }
    if (!materials || !Array.isArray(materials) || materials.length < 1) {
      errors.push(t('ai.val.minMaterials'));
    }
    if (!sections || !Array.isArray(sections) || sections.length < 1) {
      errors.push(t('ai.val.minSections'));
    }

    // Early return if basic structure is missing
    if (errors.length > 0) return { valid: false, errors };

    // Node ID set for reference validation
    const nodeIds = new Set(nodes!.map(([id]) => id));
    const elementIds = new Set(elements!.map(([id]) => id));

    // Validate element node references
    for (const [id, elem] of elements!) {
      if (!nodeIds.has(elem.nodeI)) {
        errors.push(tp('ai.val.elemMissingNode', { id, node: elem.nodeI }));
      }
      if (!nodeIds.has(elem.nodeJ)) {
        errors.push(tp('ai.val.elemMissingNode', { id, node: elem.nodeJ }));
      }
      // Typed end releases are optional (absent -> NO_RELEASE on apply), but
      // when present must have the { my, mz, t } boolean shape.
      const e = elem as unknown as { releaseI?: unknown; releaseJ?: unknown };
      if (!isValidReleaseShape(e.releaseI)) {
        errors.push(tp('ai.val.badReleaseI', { id }));
      }
      if (!isValidReleaseShape(e.releaseJ)) {
        errors.push(tp('ai.val.badReleaseJ', { id }));
      }
    }

    // Validate support node references
    for (const [id, sup] of supports!) {
      if (!nodeIds.has(sup.nodeId)) {
        errors.push(tp('ai.val.supportMissingNode', { id, node: sup.nodeId }));
      }
    }

    // Validate load references (handles both { type, data: { elementId } } and flat { type, elementId } formats)
    const loads = snapshot.loads as Array<Record<string, unknown>> | undefined;
    if (loads && Array.isArray(loads)) {
      for (const load of loads) {
        const d = (load.data as Record<string, unknown>) ?? load;
        if (d.elementId && !elementIds.has(d.elementId as number)) {
          errors.push(tp('ai.val.loadMissingElement', { id: String(d.elementId) }));
        }
        if (d.nodeId && !nodeIds.has(d.nodeId as number)) {
          errors.push(tp('ai.val.loadMissingNode', { id: String(d.nodeId) }));
        }
      }
    }

    // Validate coordinates are finite
    for (const [id, node] of nodes!) {
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) {
        errors.push(tp('ai.val.badCoords', { id }));
      }
    }

    return { valid: errors.length === 0, errors };
  }

  // ─── Model context for edit actions ───

  const examples = $derived(aiExamples(now.inPro ? 'pro' : uiStore.is3DWorkspace ? 'space' : 'plane', now.hasModel, !!regulationsStore.roles.seismic.adapterId));
  const exampleText = (key: string) => tp(key, { place: examplePlace(regulationsStore.roles, workingCountry()) });

  // ─── Build handler ───

  /** Stabileo's service takes one request at a time for an account: while another tab has one, this one is told and not sent. */
  function refusedByOtherTab(): boolean {
    const name = aiTabs.askingElsewhere(chat);
    if (name === null) return false;
    toldBusy = tp('ai.tabs.asking', { name });
    chat.buildError = toldBusy;
    return true;
  }
  let toldBusy: string | null = null;
  $effect(() => {
    if (aiTabs.askingElsewhere(chat) !== null || toldBusy === null) return;
    if (untrack(() => chat.buildError) === toldBusy) chat.buildError = null;
    toldBusy = null;
  });

  /** Whether an answer changes or reads the model, and so waits for its tab; words land in their chat at once. */
  const needsModel = (r: BuildModelResponse) => !!(r.app || r.brief || r.system || r.compare || r.building || r.generated || r.bridge || r.snapshot);

  /**
   * Runs a request under the account's spending control. The answer, once it can be used: null when its tab was
   * closed meanwhile, or when nothing ran and the chat was told why.
   */
  async function paid(
    intent: Pick<KeptIntent, 'kind' | 'text' | 'images' | 'again'>,
    operation: ReturnType<typeof spendOperation>,
    retry: KeptIntent | undefined,
    signal: AbortSignal,
    run: (spend: SpendRun | null) => Promise<BuildModelResponse>,
  ): Promise<BuildModelResponse | null> {
    const key = retry?.key ?? panelIntents.newKey();
    const spend = await aiTabs.ask(chat, async () => guarded({
      control: await spendControlState(),
      ...operation,
      key,
      resume: !!retry?.mayHold,
      signal,
      confirm: (estimate) => spendPrompt.ask(estimate, chat.tabId, signal),
      run,
    }));
    if (chat.shown) clearLivePreview();
    aiTabs.announce(chat);
    if (spend.status !== 'ran' && spend.status !== 'disabled') {
      const stopped = notRunMessage(spend);
      const keep = KEEP_INTENT.has(spend.status);
      if (keep) panelIntents.keep({ ...intent, key, tabId: chat.tabId, accountId: authStore.account?.id ?? null, mayHold: !!retry?.mayHold || mayHold(spend) });
      else panelIntents.settled(key);
      chat.messages = chat.messages.filter(m => !m.isBuilding);
      chat.messages.push({ role: 'system', tone: stopped?.tone ?? 'info', text: t(stopped?.key ?? 'spend.failed'), ...(keep ? { spendRetry: key } : {}) });
      scrollChatToBottom();
      return null;
    }
    panelIntents.settled(key);
    const resp = spend.value;
    if (needsModel(resp)) await initSolver();
    return needsModel(resp) && !(await chat.whenShown()) ? null : resp;
  }

  /**
   * Sends what the person typed. With a draft pending it is a correction to that draft: the draft stays
   * until a corrected one comes back, and a plain answer (a question asked about it) leaves it as it is.
   */
  async function handleBuildSend(opts: { text?: string; checks?: string[]; prompt?: string; digest?: string; intent?: 'build' | 'ask'; keepReading?: boolean; appTurn?: number; retry?: KeptIntent } = {}) {
    if (chat.buildLoading || tray.pending > 0 || now.modelBusy || refusedByOtherTab()) return;
    const retry = opts.retry && panelIntents.kept?.key === opts.retry.key ? opts.retry : undefined;
    if (opts.retry && !retry) return;
    if (retry) opts = { ...opts, ...retry.again, text: retry.text };
    const images = retry ? retry.images : tray.items;
    const text = (opts.text ?? chat.input).trim() || (images.length > 0 ? t('ai.attach.defaultPrompt') : '');
    if (!text) return;
    if (text.length > MAX_MESSAGE_LENGTH) {
      chat.buildError = tp('ai.msgTooLong', { max: MAX_MESSAGE_LENGTH });
      return;
    }

    if (opts.text === undefined) chat.input = '';
    if (!retry) {
      tray.take();
      panelIntents.drop();
    }
    chat.planFiles = [];
    chat.buildError = null;
    chat.justApplied = false;
    const correcting = chat.pendingDraft ? chat.messages[chat.pendingIndex] : undefined;
    if (!correcting) {
      chat.pendingDraft = null;
      chat.pendingIndex = -1;
    }
    examplesUi.dismissStart(chat.tabId);
    const balanceBefore = aiService.account?.balance_micros ?? null;

    if (!opts.appTurn) chat.messages.push({ role: 'user', text, ...(images.length ? { images } : {}) });
    if (chat.messages.length > MAX_CHAT_HISTORY && chat.pendingIndex !== 0) {
      chat.messages.shift();
      if (chat.pendingIndex > 0) chat.pendingIndex--;
    }
    const request = correcting?.request ? `${correcting.request} · ${text}` : text;
    chat.lastDescription = request;
    scrollChatToBottom();

    if (isClearCommand(text)) {
      if (correcting) handleCancel();
      historyStore.pushState();
      resultsStore.clear();
      modelStore.clear();
      chat.messages.push({ role: 'system', tone: 'info', text: t('ai.modelCleared') });
      scrollChatToBottom();
      return;
    }

    chat.messages.push({ role: 'ai', text: t('ai.building'), isBuilding: true });
    scrollChatToBottom();
    chat.buildLoading = true;
    startStream();
    const ac = new AbortController();
    chat.abortController = ac;
    let sent = '', next: string | null = null;

    try {
      const mode = now.is3DMode ? '3d' : '2d';
      // A building is corrected from its parameters, which the AI has; the drafted model would only crowd it out.
      const parametric = !!(correcting?.building || correcting?.generated);
      const withModel = now.hasModel && !parametric;
      const selection = withModel ? selectionContext() : null;
      const digest = withModel && now.hasResults && !opts.checks?.length ? modelDigest(null) : '';
      const ctx = withModel ? { ...buildModelContext(modelStore), ...(selection ? { selection } : {}), ...(digest ? { resultsDigest: digest } : {}) } : undefined;
      const currentSnap = withModel ? compactSnapshotForAi($state.snapshot(modelStore.snapshot()) as Record<string, unknown>) : undefined;
      const contexts = images.map((i) => i.context).filter((c): c is string => !!c);
      // A confirmed reading goes with the request it came with, its answers and its corrections only.
      if (images.length || (!correcting && !opts.keepReading)) chat.reading = null;
      const said = opts.prompt ?? (contexts.length ? `${text}\n\n${contexts.join('\n\n')}` : text);
      sent = correcting ? correctionPrompt(said, parametric, opts.checks) : opts.checks?.length ? reviewPrompt(said, opts.checks, opts.digest) : said;
      const history = historyToSend(chat.history);
      const { epoch } = chat.mark;
      streamEpoch = epoch;
      const { checks, prompt, digest: asked, intent, appTurn } = opts;
      const resp = await paid(
        { kind: 'send', text, images, again: { checks, prompt, digest: asked, intent, appTurn, keepReading: true } },
        spendOperation(images.length, withModel, opts.intent), retry, ac.signal,
        (spend) => buildModel(sent, i18n.locale, mode, ctx, currentSnap, history.length > 0 ? history : undefined, undefined, ac.signal, { images, pro: now.inPro, commands: commandDocs(), onProgress: onStreamProgress, ...(opts.intent ? { intent: opts.intent } : {}), ...(spend ? { spend } : {}) }),
      );
      if (!resp) return;

      chat.messages = chat.messages.filter(m => !m.isBuilding);
      if (projectChanged(epoch)) return;
      rememberExchange(sent, images, resp);
      recordResponse(resp);

      if (resp.app) {
        chat.messages.push({
          role: 'ai', text: resp.message || t('ai.app.running'), rawAiResponse: resp.rawAiResponse,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        });
        scrollChatToBottom();
        next = await runAppTurn(chat, resp.app, appHost, opts.appTurn ?? 0, ac.signal);
        scrollChatToBottom();
        return;
      }

      if (resp.ask) {
        chat.messages.push({
          role: 'ai',
          text: resp.message || t('ai.ask.intro'),
          ask: resp.ask,
          rawAiResponse: resp.rawAiResponse,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        });
        scrollChatToBottom();
        return;
      }

      if (__PUBLIC_FEATURES__.aiKnowledge && resp.brief) {
        if (correcting) replacePending(correcting);
        const brief = $state.snapshot(resp.brief) as KnowledgeBrief;
        const basis = steelBasis();
        if (!basis) {
          chat.messages.push({ role: 'system', tone: 'info', text: t('knowledge.basis.none') });
          draftAlternative(plainAlternative(brief), { request }, 'The project has no basis code to combine loads by, so no option can be sized: the app built your brief with its generator, without loads');
          return;
        }
        chat.messages.push({
          role: 'ai', text: resp.message || t('knowledge.intro'), request, turn: chat.history.length - 1,
          knowledge: { brief, knowledge: knowledgeFor(brief, basis), chosen: null },
          rawAiResponse: resp.rawAiResponse,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        });
        scrollChatToBottom();
        return;
      }
      if (__PUBLIC_FEATURES__.aiKnowledge && resp.system) {
        if (correcting) replacePending(correcting);
        const spec = $state.snapshot(resp.system) as SystemSpec;
        const draft = placeDraft(() => { applySystemSpec(spec); });
        chat.pendingDraft = draft;
        pushDraftMessage({
          role: 'ai', text: resp.message, changeSummary: resp.changeSummary, rawAiResponse: resp.rawAiResponse, draft, request,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        }, resp.meta, balanceBefore);
        scrollChatToBottom();
        return;
      }
      if (resp.compare) {
        if (correcting) replacePending(correcting);
        chat.messages.push({
          role: 'ai',
          text: resp.message || t('compare.intro'),
          comparison: 'running',
          rawAiResponse: resp.rawAiResponse,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        });
        scrollChatToBottom();
        void compareInto(chat.messages.length - 1, $state.snapshot(resp.compare) as CompareSpec);
        return;
      }

      if (resp.building) {
        if (correcting) replacePending(correcting);
        showBuildingDraft(resp, request, balanceBefore, correcting);
        return;
      }
      if (resp.generated) {
        if (correcting) replacePending(correcting);
        showGeneratedDraft(resp, request, balanceBefore, correcting);
        return;
      }
      if (resp.bridge) {
        if (correcting) replacePending(correcting);
        showBridgeDraft(resp, request, balanceBefore);
        return;
      }

      // Check if snapshot has actual structural content
      const snap = resp.snapshot;
      const hasStructure = snap
        && typeof snap === 'object'
        && Array.isArray(snap.nodes) && (snap.nodes as unknown[]).length > 0
        && Array.isArray(snap.elements) && (snap.elements as unknown[]).length > 0;

      // No structure in response — conversational reply or scope refusal
      if (resp.scopeRefusal || !hasStructure) {
        chat.messages.push({
          role: 'ai',
          text: resp.message || t('ai.tryDescribing'),
          rawAiResponse: resp.rawAiResponse,
          meta: {
            modelUsed: resp.meta.modelUsed,
            latencyMs: resp.meta.latencyMs,
            tokens: resp.meta.inputTokens + resp.meta.outputTokens,
          },
        });
        scrollChatToBottom();
        return;
      }

      // Validate the snapshot
      const validation = validateSnapshot(snap);
      if (!validation.valid) {
        chat.messages.push({
          role: 'ai',
          text: resp.message || t('ai.generatedHasIssues'),
        });
        chat.messages.push({
          role: 'system',
          tone: 'error',
          text: t('ai.validationFailed'),
          detail: validation.errors.join('\n'),
        });
        noteDraft({ role: 'ai', text: '', turn: chat.history.length - 1 }, `The app could not use it: ${validation.errors.join('; ')}`);
        scrollChatToBottom();
        return;
      }

      // Normalize typed end releases (drops any extra keys the AI slipped
      // into a well-shaped releaseI/releaseJ) before the draft touches the store.
      const normalizedSnap = normalizeSnapshotReleases(snap);

      if (correcting) replacePending(correcting);
      historyStore.pushState();
      fastRebuild(normalizedSnap as unknown as ModelSnapshot);
      chat.pendingDraft = normalizedSnap;

      pushDraftMessage({
        role: 'ai',
        text: resp.message,
        changeSummary: resp.changeSummary,
        rawAiResponse: resp.rawAiResponse,
        draft: normalizedSnap,
        request,
        assumptions: snapshotAssumptions(normalizedSnap, request),
        meta: {
          modelUsed: resp.meta.modelUsed,
          latencyMs: resp.meta.latencyMs,
          tokens: resp.meta.inputTokens + resp.meta.outputTokens,
        },
      }, resp.meta, balanceBefore);
      scrollChatToBottom();
    } catch (e: any) {
      chat.messages = chat.messages.filter(m => !m.isBuilding);
      recordFailure(e);
      if (e instanceof AiToolCallError && sent) rememberFailure(sent, images, e);
      if (chat.shown && correcting && !chat.pendingDraft) {
        restoreDraftView();
        frameModel();
      }
      const spendKey = spendErrorKey(e);
      if (spendKey) {
        chat.messages.push({ role: 'system', tone: 'warning', text: t(spendKey) });
      } else if (e.name === 'AbortError') {
        chat.messages.push({ role: 'system', tone: 'info', text: t('ai.requestCancelled') });
      } else {
        const msg = e.message || t('ai.buildFailed');
        const friendly = msg.includes('Could not generate')
          ? t('ai.canBuild')
          : e.name === 'AiActionError' ? `${t('ai.validationFailed')} ${msg}` : msg;
        if (e.name === 'AiServiceError' && e.status === 409) chat.messages.push({ role: 'system', tone: 'warning', text: msg, release: 'offered' });
        else chat.messages.push({ role: 'ai', text: friendly });
      }
      aiTabs.announce(chat);
      scrollChatToBottom();
    } finally {
      if (chat.shown) clearLivePreview();
      chat.buildLoading = false;
      chat.abortController = null;
      if (next !== null && !ac.signal.aborted) void handleBuildSend({ text, prompt: next, appTurn: (opts.appTurn ?? 0) + 1 });
    }
  }

  /** The draft's buttons, for the assistant when the person tells it instead of pressing them. */
  const appHost: ChatHost = {
    get draft() { return chat.pendingDraft !== null; },
    async apply() {
      await handleApply();
      return chat.pendingDraft === null && now.hasResults ? { ok: true } : { ok: false, error: chat.buildError ?? uiStore.liveCalcError ?? t('ai.fixFailed') };
    },
    discard: () => handleCancel(),
  };

  // ─── Apply / Retry / Cancel ───

  async function handleApply() {
    if (!chat.pendingDraft || chat.applying) return;
    chat.applying = true;
    try {
      await applyDraft();
    } finally {
      chat.applying = false;
    }
  }

  async function applyDraft() {
    finishReplay();
    const pendingAt = chat.pendingIndex;
    const drafted = chat.messages[pendingAt];
    if (drafted?.draft) {
      modelStore.model.provenance = aiProvenance({
        assistant: assistantName(drafted.meta?.modelUsed ?? ''),
        request: drafted.request ?? chat.lastDescription,
        assumptions: $state.snapshot(drafted.assumptions ?? []) as Assumption[],
        ...(drafted.building ? { params: $state.snapshot(drafted.building) as unknown as Record<string, unknown> } : {}),
        ...(drafted.generated ? { params: $state.snapshot(drafted.generated) as unknown as Record<string, unknown>, extraLines: (drafted.generatorAssumptions ?? []).map((k) => t(k)) } : {}),
        atIso: new Date().toISOString(),
      });
    }
    const asDrafted = $state.snapshot(modelStore.snapshot()) as unknown as ModelSnapshot;

    // Model is already on canvas — just solve
    const extent = extentOf(modelStore.nodes.values());
    let solved: Awaited<ReturnType<typeof runGlobalSolve>> | undefined;
    try {
      // Asked here, where the draft was applied: an experimental crane or a solve past the budget.
      const run = await chat.onScreen(() => solveAsking());
      if (!run) return;
      solved = run.value;
    } catch (e: any) {
      // The draft stays pending, as it was, so it can still be applied again or cancelled.
      chat.buildError = e?.message || t('ai.fixFailed');
      return;
    }
    settleDraft(drafted, 'applied');
    aiTelemetry.applied();
    chat.pendingIndex = -1;
    chat.selfWeightBeforeDraft = null;
    restoreDraftView();
    chat.pendingDraft = null;
    if (extentOf(modelStore.nodes.values()) !== extent) frameModel();
    chat.handoffBase = { snapshot: asDrafted, step: historyStore.lastStep };
    chat.justApplied = true;

    // Capture solver diagnostics for potential "Fix issues"
    const is3D = now.is3DMode;
    // Only this solve's results: one superseded by a changed model answers so, and the results on screen are not this draft's.
    const results = solved?.ok ? (is3D ? resultsStore.results3D : resultsStore.results) : null;
    const solvedError = solved && !solved.ok ? solved.error : uiStore.liveCalcError;
    const outcome = appliedOutcome({ solvedError: solvedError ?? null, results: !!results, solver: (results as any)?.solverDiagnostics ?? [], findings: drafted?.building || drafted?.generated ? draftFindings(!!drafted.building) : [] });
    chat.lastSolverDiagnostics = outcome.diagnostics;

    chat.messages.push({
      role: 'system',
      tone: outcome.tone,
      text: tp(outcome.key, { n: outcome.n }),
      ...(!results && (solved && !solved.ok ? solved.error : uiStore.liveCalcError) ? { detail: solved && !solved.ok ? solved.error : uiStore.liveCalcError! }
        : drafted?.draft ? { detail: t('ai.prov.appliedNote') } : {}),
    });
    if (results) reviewInto(chat.messages.length - 1, true);
    scrollChatToBottom();
  }

  /**
   * Runs the senior review on the model on hand into a chat message, after the page has drawn the
   * result. Resolves with the review once the message holds it, or with nothing when it failed or the
   * message is gone.
   */
  function reviewInto(index: number, startingProfiles = false): Promise<SeniorReview | undefined> {
    const msg = chat.messages[index];
    if (!msg) return Promise.resolve(undefined);
    msg.review = 'running';
    const pending = new Promise<SeniorReview | undefined>((done) => setTimeout(async () => {
      let review: SeniorReview | undefined;
      try {
        review = (await chat.onScreen(async () => {
          if (!now.hasResults) await solveNow();
          msg.reviewedOn = modelKey();
          return seniorReview({ startingProfiles });
        }))?.value;
      } catch { review = undefined; }
      msg.review = review;
      scrollChatToBottom();
      done(review);
    }, 30));
    reviewsPending.set(msg, pending);
    return pending;
  }

  /** The senior review being written into a message, for the AI review to conclude under. */
  const reviewsPending = new WeakMap<object, Promise<SeniorReview | undefined>>();




  let steelTimer: ReturnType<typeof setInterval> | null = null;

  /** What the steel sheet's run is doing, with its elapsed time, for the review card while it runs. */
  function watchSteel(index: number) {
    const started = Date.now();
    chat.sizingIndex = index;
    const tick = () => {
      const p = steelSheets.progress, s = Math.round((Date.now() - started) / 1000);
      const stage = !p ? t('ai.steel.stage.starting') : tp(`ai.steel.stage.${p.stage}`, { done: p.done, total: p.total });
      chat.sizingNow = `${stage}${p?.round ? ` · ${tp('ai.steel.round', { round: p.round })}` : ''} · ${s} s`;
    };
    tick();
    steelTimer = setInterval(tick, 500);
  }

  function unwatchSteel() {
    if (steelTimer) clearInterval(steelTimer);
    steelTimer = null;
    chat.sizingIndex = -1;
    chat.sizingNow = '';
  }

  const outcomeText = (r: { kind: 'cancelled' | 'busy' } | { kind: 'failed'; error: string }) => (r.kind === 'failed' ? r.error : r.kind === 'busy' ? 'ai.steel.busy' : 'ai.steel.cancelled');

  const modelKey = () => { void modelStore.loadEpoch; void modelStore.modelVersion; const m = chat.mark; return `${m.epoch}|${m.version}`; };
  /** A review taken of a model since edited: its steel actions would read the model as it is now, not the one reviewed. */
  const outdated = (msg: ChatMessage) => msg.reviewedOn !== undefined && msg.reviewedOn !== modelKey();

  /** Whether the message a run was started for is still in the chat, on the model it was started on. */
  function stillFor(msg: ChatMessage) {
    const epoch = modelStore.loadEpoch;
    return () => chat.messages.includes(msg) && modelStore.loadEpoch === epoch;
  }

  /** Checks every steel member with the steel sheet, on request, and puts what this run read in the review it was asked from. */
  async function verifySteel(index: number) {
    if (now.modelBusy || chat.buildLoading || chat.pendingDraft) return;
    const msg = chat.messages[index];
    if (!msg || !msg.review || msg.review === 'running' || outdated(msg)) return;
    watchSteel(index);
    try {
      const r = await verifySteelRun(steelSheets, stillFor(msg));
      if (r.kind === 'stale') return;
      if (r.kind !== 'done') { chat.messages.push({ role: 'system', tone: r.kind === 'failed' ? 'warning' : 'info', text: t(outcomeText(r)) }); return; }
      const held = msg.review as SeniorReview | 'running' | undefined;
      if (held && held !== 'running') msg.review = withSteelSheet(held, r.value);
    } finally {
      unwatchSteel();
      scrollChatToBottom();
    }
  }

  /** Corrects the failing profiles as the steel sheet does, round after round, and reviews the result of this run. */
  async function sizeSteel(index: number) {
    if (now.modelBusy || chat.buildLoading || chat.pendingDraft) return;
    const msg = chat.messages[index];
    if (!msg || outdated(msg)) return;
    watchSteel(index);
    let review: SeniorReview | undefined, reviewed: ChatMessage | null = null, sheet: SteelSheet | null = null;
    try {
      const r = await correctSteelRun(steelSheets, stillFor(msg));
      if (r.kind === 'stale') return;
      if (r.kind !== 'done') {
        chat.messages.push({ role: 'system', tone: r.kind === 'failed' ? 'warning' : 'info', text: t(outcomeText(r)) });
        return;
      }
      const run = r.value;
      const changes = run.changes.map((c) => `${c.from} → ${c.to} (${tpn('senior.members', c.elementIds.length)})`).join('; ');
      // «Every profile verifies» only when nothing was held back: members still to confirm (second order, data) are said.
      // Every member not read counts, those the sheet leaves out by their section or designation included.
      const held = run.sheet ? steelCoverage(run.sheet).pending : 0;
      const { key, tone } = correctionSaid(run.stopped, held);
      chat.messages.push({
        role: 'system', tone, text: tp(key, { rounds: run.rounds, n: run.changes.length, held }),
        ...(changes || run.stuck.length ? { detail: [changes, run.stuck.length ? tp('ai.steel.stuck', { list: run.stuck.join(', ') }) : ''].filter(Boolean).join(' · ') } : {}),
      });
      reviewed = chat.messages[chat.messages.length - 1]!;
      sheet = run.sheet;
    } finally {
      unwatchSteel();
      scrollChatToBottom();
    }
    // The corrected profiles are no starting profiles: what still fails is a failure, read from the run's own sheet.
    const at = chat.messages.indexOf(reviewed);
    if (at < 0) return;
    review = await reviewInto(at);
    const held = reviewed.review;
    if (review && sheet && chat.messages.includes(reviewed) && held && held !== 'running') reviewed.review = withSteelSheet(held, sheet, false);
  }

  async function compareInto(index: number, spec: CompareSpec) {
    const at = chat.messages[index];
    if (now.modelBusy || chat.pendingDraft || !at) return;
    const id = ++chat.compareSeq;
    at.compareId = id;
    chat.comparing = true;
    try {
      const results = await runComparison(spec, (p) => {
        at.comparisonNow = p.sizing
          ? tp('compare.progressSizing', { option: p.option, total: p.total, label: p.label, round: p.sizing.round, done: p.sizing.done, groups: p.sizing.total })
          : tp('compare.progress', { option: p.option, total: p.total, label: p.label });
      }, (r) => {
        const { snapshot: _, ...row } = r;
        at.comparison = [...(Array.isArray(at.comparison) ? at.comparison : []), row];
      });
      comparedModels.set(id, results);
      at.comparison = results.map(({ snapshot: _, ...row }) => row);
      at.comparisonNow = '';
      at.recommended = lightestSound(results);
      scrollChatToBottom();
    } catch (e) {
      at.comparison = undefined;
      at.text = `${at.text}\n\n${t('compare.failed')} ${(e as Error)?.message ?? ''}`;
    } finally {
      chat.comparing = false;
    }
  }

  async function takeCompared(index: number, k: number) {
    const at = chat.messages[index];
    const r = at?.compareId === undefined ? undefined : comparedModels.get(at.compareId)?.[k];
    if (!r || !at || now.modelBusy || chat.pendingDraft) return;
    chat.comparing = true;
    try {
      await takeOption(r);
      at.taken = k;
      chat.messages.push({ role: 'system', tone: 'success', text: tp('compare.takenMessage', { label: r.label }) });
      reviewInto(chat.messages.length - 1);
    } finally {
      chat.comparing = false;
    }
  }

  const EXPLORE_PROMPT = 'Build it now with create_shed or create_roof_truss as you judge best, outside the configurations studied before; do not call knowledge_brief again. What you build is checked and sized with the steel sheet, on the person\'s request.';

  /** What an option costs beyond its draft: seconds of sizing on this device, or the tokens of another AI call. */
  function knowledgeCost(index: number, c: KnowledgeChoice): { seconds?: number; options?: number; tokens?: number } | null {
    const k = chat.messages[index]?.knowledge;
    if (!k) return null;
    if (c === 'compare' || c === 'optimize') {
      const alts = c === 'compare' ? k.knowledge.alternatives : optimizeAlternatives($state.snapshot(k.brief) as KnowledgeBrief, $state.snapshot(k.knowledge) as Knowledge);
      return { seconds: estimateSeconds(alts), options: alts.length };
    }
    if (c === 'explore') {
      const calls = aiTelemetry.session.calls.filter((x) => x.inputTokens > 0);
      const mean = calls.length ? calls.reduce((n, x) => n + x.inputTokens + x.outputTokens, 0) / calls.length : 12000;
      return { tokens: Math.round(mean / 100) * 100 };
    }
    return null;
  }

  /** An option of the brief as the draft, remembered as the generator call that builds it. */
  function draftAlternative(alt: Alternative, from: Pick<ChatMessage, 'request'>, why: string) {
    chat.history = [
      ...chat.history,
      { role: 'user', content: `[${why}: ${alt.label}]` },
      { role: 'assistant', content: draftTurn(alt.summary, alt.call) },
    ];
    let placed: ReturnType<typeof placeGenerated> | undefined;
    const draft = placeDraft(() => { placed = placeGenerated(alt.spec, new Date().toISOString()); });
    chat.pendingDraft = draft;
    pushDraftMessage({
      role: 'ai', text: alt.summary, changeSummary: alt.summary, rawAiResponse: `tool_call: ${alt.call.name}(${JSON.stringify(alt.call.input)})`,
      draft, request: from.request ?? '', generated: alt.spec, generatorAssumptions: placed!.assumptionKeys,
      assumptions: generatedAssumptions(alt.spec, from.request ?? '', placed!.material, now.inPro, placed!.notes),
    }, undefined, null);
    scrollChatToBottom();
  }

  async function chooseKnowledge(index: number, c: KnowledgeChoice) {
    const msg = chat.messages[index];
    const k = msg?.knowledge;
    if (!msg || !k || k.chosen || now.modelBusy || chat.buildLoading || chat.pendingDraft) return;
    if (c === 'explore' && refusedByOtherTab()) return;
    k.chosen = c;
    const brief = $state.snapshot(k.brief) as KnowledgeBrief;
    const known = $state.snapshot(k.knowledge) as Knowledge;
    if (c === 'explore') {
      void handleBuildSend({ text: t('knowledge.choice.explore'), prompt: EXPLORE_PROMPT });
      return;
    }
    if (c === 'use' || c === 'plain') {
      draftAlternative(c === 'use' ? known.alternatives[0]! : plainAlternative(brief), msg, `The person chose "${c}" on your brief`);
      return;
    }
    const alts = c === 'compare' ? known.alternatives : optimizeAlternatives(brief, known);
    chat.messages.push({ role: 'ai', text: t(c === 'compare' ? 'knowledge.comparing' : 'knowledge.optimizing'), comparison: 'running', ...(alts.some((a) => a.spec.tubeJoints) ? { hypotheses: [t('knowledge.tubeJoints')] } : {}) });
    const at = chat.messages.length - 1;
    scrollChatToBottom();
    await compareInto(at, asCompareSpec(alts));
    const row = chat.messages[at];
    const results = row?.compareId === undefined ? undefined : comparedModels.get(row.compareId);
    if (!row || !results?.length) return;
    const ranked = rankResults(results, brief.objective);
    row.recommended = ranked[0]!.sound ? ranked[0]!.index : -1;
    noteDraft(msg, rankedDigest(alts, results, ranked, brief.objective, brief.kind === 'truss' ? brief.spanM * (brief.spacingM ?? 6) : null));
  }

  function askFixReview(index: number) {
    const r = chat.messages[index]?.review;
    if (!r || r === 'running') return;
    const review = $state.snapshot(r) as SeniorReview;
    void handleBuildSend({ text: t('senior.askFixMessage'), checks: fixLines(review), digest: modelDigest(review, false) });
  }

  /** What the review and the building's incidences ask to change, each with its ids. */
  function fixLines(review: SeniorReview): string[] {
    return [...reviewFindings(review), ...draftIssueLines().map(findingLine)];
  }

  $effect(() => {
    if (!__PUBLIC_FEATURES__.planReading || !planHandoff.pending || chat.buildLoading || now.modelBusy || !now.aiEnabled) return;
    if (planHandoff.pending.tab !== chat.tabId || aiTabs.askingElsewhere(chat) !== null) return;
    const p = planHandoff.take()!;
    chat.reading = p.reading;
    chat.planFiles = [];
    tray.take();
    if (chat.pendingDraft) handleCancel();
    void handleBuildSend({ text: p.shown, prompt: p.prompt, intent: 'build', keepReading: true });
  });

  function handleCancel() {
    if (chat.applying) return;
    settleDraft(chat.messages[chat.pendingIndex], 'discarded');
    aiTelemetry.discarded();
    finishReplay();
    historyStore.undo();
    restoreSelfWeight();
    restoreDraftView();
    frameModel();
    chat.pendingDraft = null;
    chat.pendingIndex = -1;
    chat.messages.push({
      role: 'system',
      tone: 'info',
      text: t('ai.draftDiscarded'),
    });
    scrollChatToBottom();
  }

  async function handleFixIssues(opts: { retry?: KeptIntent } = {}) {
    if (chat.lastSolverDiagnostics.length === 0 || chat.buildLoading || refusedByOtherTab()) return;
    const retry = opts.retry && panelIntents.kept?.key === opts.retry.key ? opts.retry : undefined;
    if (opts.retry && !retry) return;
    if (!retry) panelIntents.drop();
    chat.buildLoading = true;
    const ac = new AbortController();
    chat.abortController = ac;
    startStream();
    chat.buildError = null;
    chat.justApplied = false;
    const balanceBefore = aiService.account?.balance_micros ?? null;

    chat.messages.push({ role: 'user', text: t('ai.fixRequest') });
    chat.messages.push({ role: 'ai', text: t('ai.fixing'), isBuilding: true });
    scrollChatToBottom();

    try {
      const mode = now.is3DMode ? '3d' : '2d';
      const digest = now.hasModel && now.hasResults ? modelDigest(null) : '';
      const ctx = now.hasModel ? { ...buildModelContext(modelStore), ...(digest ? { resultsDigest: digest } : {}) } : undefined;
      const currentSnap = now.hasModel ? compactSnapshotForAi($state.snapshot(modelStore.snapshot()) as Record<string, unknown>) : undefined;
      const { epoch } = chat.mark;
      streamEpoch = epoch;
      const history = historyToSend(chat.history);
      const resp = await paid(
        { kind: 'fix', text: '', images: [] }, { operation: 'edit_model' }, retry, ac.signal,
        (spend) => buildModel('Fix the solver issues in this model', i18n.locale, mode, ctx, currentSnap, history, chat.lastSolverDiagnostics, ac.signal, { pro: now.inPro, onProgress: onStreamProgress, ...(spend ? { spend } : {}) }),
      );
      if (!resp) return;

      chat.messages = chat.messages.filter(m => !m.isBuilding);
      if (projectChanged(epoch)) return;

      rememberExchange('Fix the solver issues', [], resp);
      recordResponse(resp);

      if (resp.building) {
        showBuildingDraft(resp, t('ai.fixRequest'), balanceBefore);
        return;
      }
      if (resp.generated) {
        showGeneratedDraft(resp, t('ai.fixRequest'), balanceBefore);
        return;
      }

      const snap = resp.snapshot;
      const hasStructure = snap
        && typeof snap === 'object'
        && Array.isArray(snap.nodes) && (snap.nodes as unknown[]).length > 0
        && Array.isArray(snap.elements) && (snap.elements as unknown[]).length > 0;

      if (resp.scopeRefusal || !hasStructure) {
        chat.messages.push({
          role: 'ai',
          text: resp.message || t('ai.couldNotFix'),
          meta: resp.meta ? { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens } : undefined,
        });
        scrollChatToBottom();
        return;
      }

      const validation = validateSnapshot(snap);
      if (!validation.valid) {
        chat.messages.push({ role: 'ai', text: resp.message || t('ai.fixedHasIssues') });
        chat.messages.push({ role: 'system', tone: 'error', text: t('ai.validationFailed'), detail: validation.errors.join('\n') });
        scrollChatToBottom();
        return;
      }

      const normalizedSnap = normalizeSnapshotReleases(snap);

      historyStore.pushState();
      fastRebuild(normalizedSnap as unknown as ModelSnapshot);
      chat.pendingDraft = normalizedSnap;
      chat.lastSolverDiagnostics = [];

      pushDraftMessage({
        role: 'ai',
        text: resp.message,
        changeSummary: resp.changeSummary,
        rawAiResponse: resp.rawAiResponse,
        draft: normalizedSnap,
        request: t('ai.fixRequest'),
        assumptions: snapshotAssumptions(normalizedSnap, ''),
        meta: resp.meta ? { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens } : undefined,
      }, resp.meta, balanceBefore);
      scrollChatToBottom();
    } catch (e: any) {
      chat.messages = chat.messages.filter(m => !m.isBuilding);
      recordFailure(e);
      if (e instanceof AiToolCallError) rememberFailure('Fix the solver issues', [], e);
      const spendKey = spendErrorKey(e);
      if (spendKey) chat.messages.push({ role: 'system', tone: 'warning', text: t(spendKey) });
      else if (e?.name === 'AbortError') chat.messages.push({ role: 'system', tone: 'info', text: t('ai.requestCancelled') });
      else chat.messages.push({ role: 'ai', text: e.message || t('ai.fixFailed') });
      aiTabs.announce(chat);
      scrollChatToBottom();
    } finally {
      if (chat.shown) clearLivePreview();
      chat.buildLoading = false;
      chat.abortController = null;
    }
  }

  function showBuildingDraft(resp: BuildModelResponse, request: string, balanceBefore: number | null, before?: ChatMessage) {
    const spec = resp.building! as AnyBuildingSpec;
    const draft = placeBuilding(spec);
    chat.pendingDraft = draft;
    const kept = carryHandEdits(buildingAssumptions(spec, request, concreteName()), before?.assumptions ?? [], before?.edited ?? []);
    pushDraftMessage({
      role: 'ai',
      text: resp.message,
      changeSummary: resp.changeSummary,
      rawAiResponse: resp.rawAiResponse,
      draft,
      request,
      building: spec,
      assumptions: kept.list,
      ...(kept.edited.length ? { edited: kept.edited } : {}),
      meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
    }, resp.meta, balanceBefore);
    scrollChatToBottom();
  }
  function showBridgeDraft(resp: BuildModelResponse, request: string, balanceBefore: number | null) {
    const spec = $state.snapshot(resp.bridge!) as BridgeSpec;
    const draft = placeDraft(() => placeBridge(spec));
    chat.pendingDraft = draft;
    pushDraftMessage({
      role: 'ai',
      text: resp.message,
      changeSummary: resp.changeSummary,
      rawAiResponse: resp.rawAiResponse,
      draft,
      request,
      meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
    }, resp.meta, balanceBefore);
    scrollChatToBottom();
  }
  function showGeneratedDraft(resp: BuildModelResponse, request: string, balanceBefore: number | null, before?: ChatMessage) {
    const spec = $state.snapshot(resp.generated!) as GeneratedSpec;
    let placed: ReturnType<typeof placeGenerated> | undefined;
    const draft = placeDraft(() => { placed = placeGenerated(spec, new Date().toISOString()); });
    chat.pendingDraft = draft;
    const kept = carryHandEdits(generatedAssumptions(spec, request, placed!.material, now.inPro, placed!.notes), before?.assumptions ?? [], before?.edited ?? []);
    pushDraftMessage({
      role: 'ai',
      text: resp.message,
      changeSummary: resp.changeSummary,
      rawAiResponse: resp.rawAiResponse,
      draft,
      request,
      generated: spec,
      generatorAssumptions: placed!.assumptionKeys,
      assumptions: kept.list,
      ...(kept.edited.length ? { edited: kept.edited } : {}),
      meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
    }, resp.meta, balanceBefore);
    scrollChatToBottom();
  }


  // ─── Fast rebuild (no diff animation) ───

  function fastRebuild(snapshot: ModelSnapshot) {
    // Switch analysis mode if snapshot specifies it
    const snapshotMode = (snapshot as any).analysisMode;
    const snapshotIs3D = is3DWorkspace(snapshotMode);
    if (snapshotIs3D && !now.is3DMode) {
      uiStore.analysisMode = uiStore.appMode === 'pro' ? 'pro' : '3d';
    } else if (snapshotMode === '2d' && now.is3DMode) {
      uiStore.analysisMode = '2d';
    }

    tabManager.dropRestoredSolve();
    // Clear results and restore model atomically (preserves materialId/sectionId on elements)
    resultsStore.clear();
    modelStore.restore(snapshot);

    quietDraftView();
    frameModel();
    revealDraft();
  }

  function handleAbortBuild() {
    if (chat.abortController) {
      chat.abortController.abort();
    }
  }

  $effect(() => {
    const kept = panelIntents.kept;
    if (kept && (kept.tabId !== tabManager.activeTabId || kept.accountId !== (authStore.account?.id ?? null))) panelIntents.drop();
  });

  // ─── Review, in the chat ───

  /** The app's review of the solved model, and the AI's reading of it when an AI is set up; solves first when there are no results. */
  async function reviewTurn(text: string) {
    if (chat.reviewing || chat.buildLoading || chat.pendingDraft || !now.hasModel) return;
    chat.reviewing = true;
    chat.justApplied = false;
    examplesUi.dismissStart(chat.tabId);
    chat.messages.push({ role: 'user', text: text || t('ai.chip.review') });
    scrollChatToBottom();
    try {
      if (!now.hasResults) {
        chat.messages.push({ role: 'system', tone: 'info', text: t('ai.review.solving') });
        scrollChatToBottom();
        const run = await chat.onScreen(() => solveNow());
        if (!run) return;
        const outcome = run.value;
        if (!outcome.ok) {
          chat.messages.push({ role: 'system', tone: 'error', text: t('ai.review.solveFailed'), detail: outcome.error });
          return;
        }
      }
      chat.messages.push({ role: 'ai', text: t('ai.review.intro'), ...(now.aiEnabled ? { aiReview: 'running' as const } : {}) });
      const at = chat.messages.length - 1;
      reviewInto(at);
      if (now.aiEnabled) await aiReviewInto(at);
    } finally {
      chat.reviewing = false;
      scrollChatToBottom();
    }
  }

  async function aiReviewInto(index: number) {
    const msg = chat.messages[index];
    if (!msg) return;
    msg.aiReview = 'running';
    msg.aiReviewError = undefined;
    try {
      // The model concludes under the app's checks: told what they found, and never below their risk.
      const senior = (await reviewsPending.get(msg)) ?? (msg.review && msg.review !== 'running' ? msg.review : undefined);
      const items = senior?.items ?? [];
      const context = checksContext(items);
      // The model's own conclusion is kept as it came; the card raises it to the checks on hand
      // whenever they change (a steel sheet read later, a correction), never at this moment only.
      const read = await chat.onScreen(async () => {
        if (!now.hasResults) await solveNow();
        const results = now.is3DMode ? resultsStore.results3D : resultsStore.results;
        if (!results) throw new Error(t('ai.noResults'));
        return { artifact: buildArtifact(results as never, modelStore.nodes.size, modelStore.elements.size), epoch: chat.mark.epoch };
      });
      if (!read) return;
      const { artifact, epoch } = read.value;
      const other = aiTabs.askingElsewhere(chat);
      if (other !== null) throw new Error(tp('ai.tabs.asking', { name: other }));
      const ac = new AbortController();
      chat.reviewAbort = ac;
      const answer = await aiTabs.ask(chat, () => reviewModel(artifact, i18n.locale, context || undefined, ac.signal));
      aiTabs.announce(chat);
      // Another project opened while the AI read this one: its reading is of a model no longer on hand.
      if (chat.mark.epoch !== epoch) { msg.aiReview = null; msg.aiReviewError = t('ai.projectChanged'); return; }
      msg.aiReview = answer;
    } catch (e) {
      msg.aiReview = null;
      msg.aiReviewError = (e as Error)?.message || t('ai.unknownError');
    }
  }

  /** Lets go of the account's request the service still holds, which one cut on its way leaves behind. */
  async function releaseStuck(index: number) {
    const msg = chat.messages[index];
    if (!msg || msg.release !== 'offered' || refusedByOtherTab()) return;
    msg.release = 'running';
    try {
      await aiApi.releaseInFlight();
      msg.release = 'done';
      chat.messages.push({ role: 'system', tone: 'success', text: t('ai.service.released') });
    } catch {
      msg.release = 'offered';
      chat.messages.push({ role: 'system', tone: 'error', text: t('ai.service.releaseFailed') });
    }
    scrollChatToBottom();
  }

  /** A fresh conversation: the chat and what the AI remembers of it go, the model stays. */
  function newConversation() {
    if (chat.busy) return;
    void chat.reset();
  }

  async function resumeChat(saved: SavedChat) {
    if (chat.busy) return;
    await chat.resume(saved);
    chat.messages.push({ role: 'system', tone: 'info', text: t('ai.chats.resumed') });
    showChats = false;
    scrollChatToBottom();
  }

  /** The person's words, or a leading /mode, sent where the mode says. */
  function send(opts: { text?: string } = {}) {
    const raw = (opts.text ?? chat.input).trim();
    const slash = chat.pendingDraft ? null : slashMode(raw);
    const chosen = slash?.mode ?? chat.mode;
    const text = slash ? slash.rest : raw;
    if (slash && !text && slash.mode !== 'review') {
      chat.mode = slash.mode;
      if (opts.text === undefined) chat.input = '';
      return;
    }
    if (chosen !== 'review' && refusedByOtherTab()) return;
    if (chosen === 'review' && !chat.pendingDraft) {
      if (opts.text === undefined) chat.input = '';
      void reviewTurn(text);
      return;
    }
    if (opts.text === undefined && !chat.buildLoading && !now.modelBusy && tray.pending === 0) chat.input = '';
    void handleBuildSend({ text, intent: chat.pendingDraft || chosen === 'auto' || chosen === 'review' ? undefined : chosen });
  }

  /*
   * Only the undocked form has its own ✕, and nothing renders that any more —
   * the panels provide it. Kept as the one place a standalone drawer would
   * close from, should the component ever be mounted on its own again.
   */
  function close() {
    uiStore.aiDrawerOpen = false;
  }
</script>

<!--
  `docked` — rendered inside a panel rather than as a container of its own.
  ───────────────────────────────────────────────────────────────────────
  The panel already draws a heading and a ✕, and on a phone it is the bottom
  sheet with its drag handle. Keeping our own would be a second title and a
  second close button four millimetres apart, which is what a standalone drawer
  needed and a docked body must not have. Same convention as `KinematicPanel`
  and `WhatIfPanel`.
-->
<svelte:element this={docked ? 'div' : 'aside'} class="ai-drawer" class:ai-docked={docked}>
  {#if !docked}
    <div class="drawer-header">
      <span class="drawer-title">{t('ai.title')}</span>
      <button class="close-btn" onclick={close} title={t('config.close')}>×</button>
    </div>
  {/if}

  {#if now.aiEnabled}
    <AiPanelHeader
      status={aiKeys.active ? (aiKeys.active.service
        ? tp('ai.service.using', { provider: modelName(aiKeys.active.model ?? ''), amount: formatTokens(aiService.account?.balance_micros ?? 0, i18n.locale) })
        : tp('ai.key.using', { provider: PROVIDER_ACCOUNT[aiKeys.active.provider] })) : ''}
      trial={aiKeys.active?.service && aiService.account && !aiService.funded && !aiService.purchasable && !aiService.account.balance_request ? () => feedbackDialog.requestAiTokens(() => void aiService.refresh()) : undefined}
      onManage={() => (showKeySettings = true)}
      manageDisabled={!!chat.pendingDraft || chat.buildLoading}
      onNew={newConversation}
      newDisabled={chat.busy || chat.messages.length === 0}
      onHistory={() => { showKeySettings = false; showChats = true; }}
      historyDisabled={chat.busy}
      onHandoff={now.hasModel && !chat.pendingDraft && !chat.buildLoading ? copyForAssistant : undefined}
    />
  {/if}

  {#if (!now.aiEnabled || showKeySettings) && !chat.pendingDraft}
    <div class="drawer-body">
      <AiKeySettings onDone={now.aiEnabled ? () => (showKeySettings = false) : undefined} />
    </div>
  {:else if showChats && !chat.busy}
    <div class="drawer-body">
      <AiChatHistory open={aiTabs.openIds()} onResume={(c) => void resumeChat(c)} onBack={() => (showChats = false)} />
    </div>
  {:else}
    <div
      class="build-container"
      class:dragging
      role="region"
      aria-label={t('ai.title')}
      ondragover={handleDragOver}
      ondragleave={(e) => { if (e.currentTarget === e.target) dragging = false; }}
      ondrop={handleDrop}
      data-testid="ai-build"
    >
      <!-- Chat messages -->
      <div class="chat-messages" bind:this={chatContainer}>
        {#if chat.messages.length === 0}
          <div class="chat-empty">
            <span class="chat-empty-mark" aria-hidden="true">△</span>
            <p class="chat-empty-title">
              {now.hasModel ? t('ai.emptyChange') : t('ai.emptyBuild')}
            </p>
            {#if examples.bestAt}<p class="chat-empty-hint" data-testid="ai-best-at">{t(examples.bestAt)}</p>{/if}
            {#if now.inPro && takesImages}<p class="chat-empty-hint">{t('ai.attach.hintPro')}</p>{/if}
            <div class="chat-empty-chips">
              {#each examples.keys as k (k)}
                <button
                  class="chat-chip"
                  disabled={!now.aiEnabled}
                  onclick={() => (chat.input = exampleText(k))}
                >{exampleText(k)}</button>
              {/each}
            </div>
          </div>
        {/if}
        {#each chat.messages as msg, i}
          <div class="chat-msg chat-{msg.role}" class:building={msg.isBuilding}>
            {#if msg.role === 'system'}
              <div class="chat-status tone-{msg.tone ?? 'info'}" role={msg.tone === 'error' ? 'alert' : 'status'} data-testid="ai-status">
                <span class="status-icon" aria-hidden="true">{msg.tone === 'success' ? '✓' : msg.tone === 'warning' || msg.tone === 'error' ? '!' : 'i'}</span>
                <span class="status-body">
                  <span class="chat-text">{msg.text}</span>
                  {#if msg.detail}<span class="status-detail">{msg.detail}</span>{/if}
                  {#if msg.spendRetry && panelIntents.kept?.key === msg.spendRetry}
                    <button type="button" class="next-chip release-btn" disabled={chat.buildLoading} onclick={() => void (panelIntents.kept!.kind === 'fix' ? handleFixIssues({ retry: panelIntents.kept! }) : handleBuildSend({ retry: panelIntents.kept! }))} data-testid="ai-spend-retry">{t('spend.retry')}</button>
                  {/if}
                  {#if msg.release && msg.release !== 'done'}
                    <button type="button" class="next-chip release-btn" disabled={msg.release === 'running'} onclick={() => void releaseStuck(i)} data-testid="ai-release">{t('ai.service.release')}</button>
                  {/if}
                </span>
              </div>
            {:else}
            <div class="chat-bubble">
              {#if msg.isBuilding}
                <span class="spinner-sm"></span>
              {/if}
              <span class="chat-text">{msg.text}</span>
            </div>
            {/if}
            {#if msg.images?.length}
              <div class="chat-images">
                {#each msg.images as img, i (i)}<img src={dataUrl(img)} alt={img.name} />{/each}
              </div>
            {/if}
            {#if msg.changeSummary}
              <div class="change-summary">{msg.changeSummary}</div>
            {/if}
            {#if msg.comparison}
              <CompareCard rows={msg.comparison} progress={msg.comparisonNow ?? ''} done={!chat.comparing || msg.recommended !== undefined} recommended={msg.recommended ?? -1} taken={msg.taken ?? -1} hypotheses={msg.hypotheses ?? []} busy={chat.comparing || chat.sizingIndex >= 0 || !!chat.pendingDraft} onTake={(k) => takeCompared(i, k)} />
            {/if}
            {#if msg.review}
              {#if outdated(msg) && msg.review !== 'running'}<p class="review-outdated" data-testid="senior-outdated">{t('ai.review.outdated')}</p>{/if}
              <SeniorReviewCard review={msg.review} sizing={now.modelBusy} blocked={!!chat.pendingDraft || outdated(msg)} progress={chat.sizingIndex === i ? chat.sizingNow : ''} running={chat.sizingIndex === i} pro={uiStore.analysisMode === 'pro'} onVerify={() => verifySteel(i)} onSize={() => sizeSteel(i)} onCancel={() => steelSheets.cancel()} onAskFix={() => askFixReview(i)} />
            {/if}
            {#if msg.aiReview !== undefined}
              <AiReviewCard review={msg.aiReview} checks={msg.review && msg.review !== 'running' ? msg.review.items : []} error={msg.aiReviewError} busy={chat.reviewing || chat.buildLoading} onRerun={() => void aiReviewInto(i)} />
            {/if}
            {#if __PUBLIC_FEATURES__.aiKnowledge && msg.knowledge}
              <KnowledgeCard brief={msg.knowledge.brief} knowledge={msg.knowledge.knowledge} chosen={msg.knowledge.chosen} busy={now.modelBusy || chat.buildLoading || !!chat.pendingDraft} estimate={(c) => knowledgeCost(i, c)} onChoose={(c) => chooseKnowledge(i, c)} />
            {/if}
            {#if msg.ask}
              <AiAskCard ask={msg.ask} answered={!!msg.answered} active={!msg.answered && !chat.buildLoading && i === lastAskIndex} onAnswer={(a) => answerAsk(i, a)} />
            {/if}
            {#if msg.draft}
              <AiDraftCard
                assumptions={msg.assumptions}
                findings={msg.findings}
                trust={msg.trust}
                pending={i === chat.pendingIndex && !!chat.pendingDraft}
                fate={msg.fate}
                editable={!!(msg.building || msg.generated) && !chat.buildLoading}
                onRedraft={(edits) => handleRedraft(i, edits)}
                onEditing={(v) => (editingDraft = v)}
                onAskFix={(checks) => handleBuildSend({ text: t('ai.check.askFixMessage'), checks: [...checks, ...draftIssueLines().map(findingLine)] })}
              />
            {/if}
            {#if msg.rawAiResponse}
              <details class="raw-response">
                <summary>{t('ai.llmResponse')}</summary>
                <pre>{msg.rawAiResponse}</pre>
              </details>
            {/if}
            {#if msg.fate && !msg.draft}
              <div class="chat-meta" data-testid="ai-saved-fate">{t(`ai.draft.fate.${msg.fate}`)}</div>
            {/if}
            {#if msg.meta && !msg.trust}
              <div class="chat-meta">{msg.meta.modelUsed} · {msg.meta.latencyMs}ms · {msg.meta.tokens} tok</div>
            {/if}
          </div>
        {/each}
        {#if spendPrompt.pending && spendPrompt.tabId === chat.tabId}
          <div class="spend-confirm" data-testid="ai-spend-confirm">
            <p>{tp('spend.confirmQuestion', { n: Math.ceil(spendPrompt.pending.micros / 10_000) })}</p>
            <div class="spend-confirm-actions">
              <button class="spend-yes" onclick={() => spendPrompt.answer(true)} data-testid="ai-spend-yes">{t('spend.confirmYes')}</button>
              <button onclick={() => spendPrompt.answer(false)} data-testid="ai-spend-no">{t('spend.confirmNo')}</button>
            </div>
          </div>
        {/if}
        {#if chat.buildError}
          <div class="error-box">{chat.buildError}</div>
        {/if}
      </div>

      {#if chat.pendingDraft}
        <div class="draft-actions">
          <button class="draft-btn draft-apply" onclick={handleApply} disabled={!now.aiEnabled || editingDraft || chat.buildLoading || chat.applying} data-testid="ai-apply">{t('pro.apply')}</button>
          <button class="draft-btn draft-cancel" onclick={handleCancel} disabled={chat.buildLoading || chat.applying} data-testid="ai-discard">{t('ai.draft.discard')}</button>
        </div>
      {/if}

      <AiBuildStatus waiting={chat.buildLoading} phase={chat.streamPhase} counts={chat.streamCounts} startedAt={chat.buildStartedAt} />
      <div class="composer-area">
        {#if !chat.pendingDraft && !chat.buildLoading && !chat.reviewing && chat.messages.length > 0 && (now.hasModel || (chat.justApplied && chat.lastSolverDiagnostics.length > 0))}
          <div class="next-actions" data-testid="ai-next-actions">
            {#if chat.justApplied && chat.lastSolverDiagnostics.length > 0}
              <button type="button" class="next-chip fix-issues-btn" onclick={() => void handleFixIssues()} disabled={!now.aiEnabled} data-testid="ai-fix-issues">
                {chat.lastSolverDiagnostics.length > 1 ? tp('ai.fixIssuesMany', { n: chat.lastSolverDiagnostics.length }) : t('ai.fixIssuesOne')}
              </button>
            {/if}
            {#if now.hasModel}
              <button type="button" class="next-chip" onclick={() => void reviewTurn('')} data-testid="ai-review-now">{now.hasResults ? t('ai.chip.review') : t('ai.chip.solveReview')}</button>
            {/if}
          </div>
        {/if}
        {#if readsPlans && !chat.pendingDraft && !chat.buildLoading && (chat.planFiles.length > 0 || chat.messages.length === 0 || planReading.reading)}
          <div class="plan-offer" data-testid="ai-plan-offer">
            <span>{chat.planFiles.length ? t('planRead.offer.files') : planReading.reading ? t('planRead.offer.open') : t('planRead.offer.start')}</span>
            <button type="button" class="next-chip" onclick={() => { planReading.openWith(chat.planFiles); chat.planFiles = []; tray.take(); }} data-testid="ai-plan-open">{planReading.reading && !chat.planFiles.length ? t('planRead.offer.openBtn') : t('planRead.offer.btn')}</button>
          </div>
        {/if}
        <AiAttachmentStrip {tray} />
        {#if now.hasModel && !chat.pendingDraft && (uiStore.selectedElements.size > 0 || uiStore.selectedNodes.size > 0)}
          <p class="selection-chip" data-testid="ai-selection-chip">{uiStore.selectedElements.size > 0 ? tpn('ai.selectionMembers', uiStore.selectedElements.size) : tpn('ai.selectionNodes', uiStore.selectedNodes.size)}</p>
        {/if}
        <AiComposer
          bind:value={chat.input}
          bind:mode={chat.mode}
          placeholder={chat.pendingDraft ? t('ai.draft.correctPlaceholder') : t('ai.composer.placeholder')}
          disabled={!now.aiEnabled || chat.buildLoading || editingDraft || now.modelBusy}
          canSend={now.aiEnabled && (!!chat.input.trim() || tray.items.length > 0) && tray.pending === 0 && !editingDraft && !now.modelBusy}
          loading={chat.buildLoading}
          correcting={!!chat.pendingDraft}
          {tray}
          {takesImages}
          attachDisabled={!now.aiEnabled || chat.buildLoading || now.modelBusy}
          onSend={() => send()}
          onStop={handleAbortBuild}
          onPaste={handlePaste}
        />
      </div>
    </div>
  {/if}
</svelte:element>

<style>
  .review-outdated { margin: 0 0 4px; font-size: 0.68rem; color: var(--st-text-2); }
  .plan-offer { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin: 0 0 0.4rem; padding: 0.35rem 0.5rem; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); font-size: 0.68rem; color: var(--st-text-2); line-height: 1.35; }
  .plan-offer .next-chip { flex: none; }
  .release-btn { align-self: flex-start; margin-top: 0.35rem; }
  .ai-drawer {
    width: 380px;
    height: 100%;
    background: var(--st-surface);
    border-left: 1px solid var(--st-hair);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex-shrink: 0;
  }

  /* Docked: the panel owns the box, so this contributes no chrome of its own. */
  .ai-drawer.ai-docked {
    width: auto;
    background: none;
    border-left: none;
    /*
       Takes the height the panel offers, when the panel is a column that has
       height to offer — which is the phone sheet, and PRO's desktop drawer.
       Where the parent is ordinary flow the `flex` shorthand is simply
       ignored and the drawer stays content-sized, as it was.
    */
    flex: 1 1 auto;
    min-height: 0;
  }
  

  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--st-hair);
    flex-shrink: 0;
  }

  .drawer-title {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--st-text);
    letter-spacing: 0.03em;
  }

  .close-btn {
    background: none;
    border: none;
    color: var(--st-text-3);
    font-size: 1.2rem;
    cursor: pointer;
    padding: 0 0.2rem;
    line-height: 1;
  }
  .close-btn:hover { color: var(--st-text-2); }

  

  /* ─── Body ─── */
  .drawer-body {
    flex: 1;
    /*
       Required, not decorative. A flex item defaults to `min-height: auto`,
       which refuses to shrink below its content — so the body grew past the
       drawer's box, `overflow: hidden` clipped the tail, and on a 300 px PRO
       sheet the lower half of the panel became unreachable. With this the
       body scrolls inside the drawer and the footnote keeps its place at the
       bottom edge.
    */
    min-height: 0;
    overflow-y: auto;
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .spinner {
    display: inline-block;
    width: 16px;
    height: 16px;
    border: 2px solid var(--st-hair);
    border-top-color: var(--st-accent);
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  .spinner-sm {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px solid var(--st-hair);
    border-top-color: var(--st-accent);
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  .error-box {
    background: color-mix(in srgb, var(--st-accent) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--st-accent) 40%, transparent);
    border-radius: 4px;
    padding: 0.5rem 0.6rem;
    color: var(--st-text-2);
    font-size: 0.73rem;
    word-break: break-word;
  }

  /* ─── Build / Chat ─── */
  .build-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .chat-messages {
    flex: 1;
    overflow-y: auto;
    padding: 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .chat-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    flex: 1;
    text-align: center;
    gap: 0.3rem;
    padding: 2rem 0;
  }

  /* The brand mark, held well back — it identifies the surface without
     asking to be looked at, which is the whole job of an empty state. */
  .chat-empty-mark {
    font-size: 2rem;
    line-height: 1;
    color: var(--st-accent);
    opacity: 0.28;
    margin-bottom: 0.15rem;
  }

  .chat-empty-title {
    color: var(--st-text-2);
    font-size: 0.85rem;
    font-weight: 600;
    margin: 0 0 0.55rem;
  }

  .chat-empty-chips {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 5px;
    width: 100%;
    max-width: 260px;
  }

  /* Stated as things you could pick, and greyed because you cannot yet. The
     italic hint lines this replaces looked like an apology for the panel. */
  .chat-chip {
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text-2);
    font-size: 0.7rem;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s, color 0.15s;
  }
  .chat-chip:hover:not(:disabled) { border-color: var(--st-hair-strong); color: var(--st-text); }
  .chat-chip:disabled { opacity: 0.55; cursor: default; }

  .chat-msg {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .chat-user { align-items: flex-end; }
  .chat-ai { align-items: flex-start; }
  .chat-system { align-items: center; }

  .chat-bubble {
    max-width: 88%;
    padding: 7px 11px;
    border-radius: 10px;
    font-size: 0.76rem;
    line-height: 1.5;
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  .chat-text {
    white-space: pre-wrap;
    word-break: break-word;
  }

  .chat-user .chat-bubble {
    background: var(--st-surface-3);
    color: var(--st-text);
    border-bottom-right-radius: 3px;
  }

  .chat-ai .chat-bubble {
    max-width: 100%;
    padding: 0 2px;
    background: none;
    color: var(--st-text);
  }

  .chat-system { align-items: stretch; }
  .chat-status {
    display: flex;
    align-items: flex-start;
    gap: 0.45rem;
    padding: 0.35rem 0.55rem;
    border-radius: 6px;
    font-size: 0.68rem;
    line-height: 1.45;
    color: var(--st-text-2);
  }
  .status-icon {
    flex-shrink: 0;
    width: 15px;
    height: 15px;
    margin-top: 1px;
    display: inline-grid;
    place-items: center;
    border-radius: 50%;
    font-size: 0.58rem;
    font-weight: 700;
    color: var(--st-text-3);
    border: 1px solid currentColor;
  }
  .status-body { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
  .status-detail { color: var(--st-text-3); white-space: pre-wrap; }
  .tone-info { padding-left: 0.2rem; }
  .tone-success { background: color-mix(in srgb, var(--st-ok) 9%, transparent); }
  .tone-success .status-icon { color: var(--st-ok); }
  .tone-success .chat-text { color: var(--st-text); font-weight: 500; }
  .tone-warning { background: var(--st-warn-bg); }
  .tone-warning .status-icon, .tone-warning .chat-text { color: var(--st-warn); }
  .tone-error { background: var(--st-danger-bg); }
  .tone-error .status-icon, .tone-error .chat-text { color: var(--st-danger); }

  .chat-msg.building .chat-bubble {
    color: var(--st-text-3);
    font-style: italic;
  }

  .change-summary {
    font-size: 0.62rem;
    color: var(--st-text-2);
    padding: 0 0.2rem;
    font-weight: 500;
  }

  .raw-response {
    font-size: 0.6rem;
    color: var(--st-text-3);
    padding: 0.15rem 0.2rem;
  }
  .raw-response summary {
    cursor: pointer;
    user-select: none;
  }
  .raw-response pre {
    margin: 0.25rem 0 0;
    padding: 0.4rem;
    background: var(--st-surface-2);
    border-radius: 4px;
    white-space: pre-wrap;
    word-break: break-all;
    font-size: 0.55rem;
    max-height: 200px;
    overflow-y: auto;
  }

  .chat-meta {
    color: var(--st-text-3);
    font-size: 0.58rem;
    padding: 0 0.2rem;
  }


  /* ─── Draft actions (Apply / Retry / Cancel) ─── */
  .draft-actions {
    display: flex;
    gap: 0.4rem;
    padding: 0.45rem 0.75rem;
    border-top: 1px solid var(--st-hair);
    flex-shrink: 0;
  }

  .draft-btn {
    flex: 1;
    padding: 0.4rem 0;
    border: 1px solid;
    border-radius: 5px;
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }

  .draft-apply {
    flex: 1.4;
    background: var(--st-accent-fill);
    border-color: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }
  .draft-apply:hover:not(:disabled) { background: var(--st-accent-fill-hover); border-color: var(--st-accent-fill-hover); }

  .draft-cancel {
    background: none;
    border-color: var(--st-hair-strong);
    color: var(--st-text-2);
  }
  .draft-cancel:hover:not(:disabled) { color: var(--st-text); border-color: var(--st-text-3); }
  .draft-btn:disabled { opacity: 0.45; cursor: not-allowed; }

  .build-container.dragging { outline: 2px dashed var(--st-accent); outline-offset: -4px; }
  .chat-images { display: flex; flex-wrap: wrap; gap: 4px; max-width: 90%; justify-content: flex-end; }
  .chat-images img { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; border: 1px solid var(--st-surface-3); }
  .chat-empty-hint { margin: 0; font-size: 0.68rem; color: var(--st-text-3); text-align: center; max-width: 18rem; }

  .selection-chip { margin: 0 0 0.3rem; font-size: 0.64rem; color: var(--st-text-2); }

  .composer-area {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--st-hair);
  }
  .next-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .next-chip {
    min-height: 28px;
    padding: 4px 11px;
    border-radius: 14px;
    border: 1px solid var(--st-hair-strong);
    background: none;
    color: var(--st-interactive);
    font: inherit;
    font-size: 0.68rem;
    cursor: pointer;
  }
  .next-chip:hover:not(:disabled) { background: var(--st-surface-2); border-color: var(--st-interactive); }
  .next-chip:disabled { opacity: 0.45; cursor: not-allowed; }
  .next-chip.fix-issues-btn { color: var(--st-warn); border-color: color-mix(in srgb, var(--st-warn) 45%, transparent); }
  .spend-confirm { margin: 6px 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--st-warn); background: var(--st-warn-bg); font-size: 0.82rem; }
  .spend-confirm p { margin: 0 0 6px; }
  .spend-confirm-actions { display: flex; gap: 6px; }
  .spend-confirm-actions button { padding: 4px 10px; border-radius: 6px; border: 1px solid var(--st-border); background: transparent; color: inherit; cursor: pointer; }
  .spend-confirm-actions .spend-yes { background: var(--st-accent-fill); border-color: transparent; color: var(--st-text-on-accent); }

  /* The phone's sheet: one conversation to read and one row to write in, at sizes a thumb and an eye can use. */
  @media (max-width: 767px) {
    .chat-messages { min-height: 0; padding: 10px 12px; overscroll-behavior: contain; }
    .chat-bubble { font-size: 0.9rem; line-height: 1.45; padding: 9px 13px; border-radius: 14px; }
    .chat-user .chat-bubble { background: color-mix(in srgb, var(--st-interactive) 14%, var(--st-surface)); }
    .chat-ai .chat-bubble { padding: 0; }
    .chat-msg > :global(:is(.ask-card, .draft-card, .senior, .ai-review, .knowledge, .compare)) { zoom: 1.18; }
    .chat-status { font-size: 0.8rem; }
    .change-summary, .chat-meta, .selection-chip, .raw-response { font-size: 0.75rem; }
    .chat-empty { flex: none; margin: auto 0; padding: 4px 0; }
    .chat-empty-mark { display: none; }
    .chat-empty-title { font-size: 0.95rem; }
    .chat-empty-hint { font-size: 0.78rem; max-width: 22rem; }
    .chat-empty-chips { max-width: none; gap: 6px; margin-top: 6px; }
    .chat-chip { min-height: 44px; padding: 8px 12px; border-radius: 10px; font-size: 0.82rem; line-height: 1.35; }
    .composer-area { gap: 8px; padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)); }
    .next-actions { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -10px; padding: 0 10px; }
    .next-chip { flex: none; min-height: 40px; padding: 6px 14px; border-radius: 20px; font-size: 0.82rem; }
    .plan-offer { margin: 0; padding: 4px 6px 4px 10px; font-size: 0.78rem; }
    .draft-actions { gap: 8px; padding: 8px 10px 0; }
    .draft-btn { min-height: 44px; border-radius: 10px; font-size: 0.88rem; }
    .draft-actions ~ .composer-area { border-top: 0; }
  }
</style>
