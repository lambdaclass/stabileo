<script lang="ts">
  import { is3DWorkspace } from '../lib/utils/workspace';
  import { resultsStore, modelStore, uiStore, historyStore } from '../lib/store';
  import { t, tp, tpn, i18n } from '../lib/i18n';
  import { aiKeys } from '../lib/ai/keys.svelte';
  import { aiService, formatTokens } from '../lib/ai/service.svelte';
  import { modelName } from '../lib/ai/keys.svelte';
  import { authStore } from '../lib/store/auth.svelte';
  import { feedbackDialog } from '../lib/store/feedback-dialog.svelte';
  import AiKeySettings from './AiKeySettings.svelte';
  import { aiBackendConfigured, reviewModel, buildArtifact, buildModel, buildModelContext, type ReviewModelResponse, type BuildModelResponse, type ConversationMessage, type SolverDiagnosticMsg } from '../lib/ai/client';
  import { runGlobalSolve } from '../lib/engine/live-calc';
  import type { ModelSnapshot } from '../lib/store/history.svelte';
  import { compactSnapshotForAi, isValidReleaseShape, normalizeSnapshotReleases } from '../lib/ai/build-model';
  import { aiTakesImages } from '../lib/ai/client';
  import { AttachmentTray, dataUrl, isDxfFile, type AiImage } from '../lib/ai/attachments.svelte';
  import { planReading } from '../lib/plan-reading/store.svelte';
  import { planHandoff } from '../lib/plan-reading/handoff.svelte';
  import { planFileKind } from '../lib/plan-reading/ingest';
  import { dxfAttachment } from '../lib/ai/dxf-attachment';
  import { draftBuilding } from '../lib/pro/ai-building/draft';
  import { extentOf, frameModel, quietDraftView, restoreDraftView } from '../lib/ai/draft-view';
  import AiComposer from './ai/AiComposer.svelte';
  import AiPanelHeader from './ai/AiPanelHeader.svelte';
  import AiReviewCard from './ai/AiReviewCard.svelte';
  import { slashMode, type AiMode } from '../lib/ai/modes';
  import { solveNow } from '../lib/actions/solve';
  import AiAttachmentStrip from './ai/AiAttachmentStrip.svelte';
  import AiBuildStatus from './ai/AiBuildStatus.svelte';
  import { buildReplay, finishReplay, playReplay } from '../lib/ai/build-replay.svelte';
  import { countDraft, emptyCounts, type DraftCounts } from '../lib/ai/stream-progress';
  import { clearLivePreview, previewOf, showLivePreview } from '../lib/ai/live-preview.svelte';
  import type { LlmProgress } from '../lib/ai/providers/types';
  import AiDraftCard from './ai/AiDraftCard.svelte';
  import AiAskCard from './ai/AiAskCard.svelte';
  import SeniorReviewCard from './ai/SeniorReviewCard.svelte';
  import { reviewFindings, seniorReview, type SeniorReview } from '../lib/review/senior-review';
  import CompareCard from './ai/CompareCard.svelte';
  import { selectionContext } from '../lib/ai/selection-context';
  import { runComparison, lightestSound, takeOption, type OptionResult, type OptionRow } from '../lib/review/compare-run';
  import type { CompareSpec } from '../lib/ai/capabilities/compare';
  import { autoSizeSteel, type SizingPass } from '../lib/review/auto-size';
  import { askAnswerPrompt, type AskSpec } from '../lib/ai/capabilities/ask';
  import { buildingAssumptions, snapshotAssumptions, withEdits, type AnyBuildingSpec, type Assumption, type EditableField } from '../lib/ai/assumptions';
  import { draftFindings, type DraftFinding } from '../lib/ai/draft-check';
  import { designDraftFindings } from '../lib/ai/knowledge/design-findings';
  import { aiProvenance } from '../lib/ai/ai-provenance';
  import { assistantBrief } from '../lib/ai/handoff';
  import { concreteId } from '../lib/pro/ai-building/draft';
  import { buildingSummary } from '../lib/pro/ai-building/spec';
  import { planBuildingSummary } from '../lib/pro/ai-building/plan-spec';
  import { examplesUi } from '../lib/store/examples-ui.svelte';
  import { aiExamples } from '../lib/ai/examples';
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

  const aiEnabled = $derived(aiKeys.active !== null || aiBackendConfigured);
  let showKeySettings = $state(false);
  $effect(() => {
    if (authStore.aiServiceEnabled && authStore.isAuthenticated) void aiService.refresh();
    else aiService.account = null;
  });
  const PROVIDER_ACCOUNT = { anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter' } as const;

  let mode = $state<AiMode>('auto');

  // ─── Internal limits ───
  const MAX_MESSAGE_LENGTH = 2000;
  const MAX_CHAT_HISTORY = 50;

  const is3DMode = $derived(uiStore.is3DWorkspace);
  const aiAnalysisMode = $derived(is3DMode ? '3d' : '2d');
  const hasResults = $derived(
    is3DMode
      ? resultsStore.results3D !== null
      : resultsStore.results !== null
  );

  // ─── Build state ───
  interface ChatMessage {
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
    /** Where the AI's own answer for this draft sits in `conversationHistory`. */
    turn?: number;
    call?: ToolCall | null;
    fate?: DraftFate;
    generated?: GeneratedSpec;
    /** What the AI read and asks before building; `answered` once the person replied. */
    ask?: AskSpec;
    answered?: boolean;
    /** What a senior engineer would check on the model just solved. */
    review?: SeniorReview | 'running';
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
  }

  const tray = new AttachmentTray();
  $effect(() => () => restoreDraftView());
  const takesImages = $derived(aiTakesImages());
  const inPro = $derived(uiStore.analysisMode === 'pro');
  let dragging = $state(false);

  $effect(() => { tray.dxfReader = inPro ? dxfAttachment : null; });

  const readsPlans = $derived(__PUBLIC_FEATURES__.planReading && inPro);
  let planFiles = $state<File[]>([]);

  function routePlans(files: File[]): File[] {
    const plans = files.filter((f) => planFileKind(f));
    if (plans.length) planFiles = plans;
    if (plans.some((f) => planFileKind(f) === 'pdf')) { planReading.openWith(plans); return files.filter((f) => planFileKind(f) !== 'pdf'); }
    return files;
  }
  $effect(() => { tray.planRouter = readsPlans ? routePlans : null; });

  function offerFiles(files: File[]) {
    if (readsPlans && files.some((f) => planFileKind(f) === 'pdf')) { void tray.add(files); return true; }
    const images = files.filter((f) => f.type.startsWith('image/') || (inPro && isDxfFile(f)));
    if (images.length === 0) return false;
    if (!aiEnabled || buildLoading || pendingDraft) return true;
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

  let chatMessages = $state<ChatMessage[]>([]);
  let chatInput = $state('');
  let buildLoading = $state(false);
  let buildError = $state<string | null>(null);
  let chatContainer = $state<HTMLDivElement>(undefined as any);
  /** Track the last user description so Retry can resend it. */
  let lastDescription = $state('');
  /** Whether a draft is pending Apply/Cancel. */
  let pendingDraft = $state<Record<string, unknown> | null>(null);
  let pendingIndex = $state(-1);
  /** The question card the person can still answer: the last one asked. */
  const lastAskIndex = $derived(chatMessages.findLastIndex((m) => !!m.ask));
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
    chatMessages.push({ ...m, findings: [...draftFindings(), ...designDraftFindings(m.building)], turn: conversationHistory.length - 1, call: toolCallOf(m.rawAiResponse) });
    pendingIndex = chatMessages.length - 1;
    if (meta) void noteTrust(chatMessages[pendingIndex]!, meta, balanceBefore);
  }

  const concreteName = () => modelStore.materials.get(concreteId())?.name ?? '';

  /** Tells the AI, and shows in the chat, what became of a draft. */
  function settleDraft(msg: ChatMessage | undefined, fate: DraftFate) {
    noteDraft(msg, NOTE[fate]);
    if (msg?.draft) msg.fate = fate;
  }

  function noteDraft(msg: ChatMessage | undefined, note: string) {
    const turn = msg?.turn;
    const entry = turn === undefined ? undefined : conversationHistory[turn];
    if (entry) conversationHistory[turn!] = { ...entry, content: withNote(entry.content, note) };
  }

  function rememberExchange(sent: string, images: AiImage[], resp: BuildModelResponse) {
    const call = toolCallOf(resp.rawAiResponse);
    conversationHistory = [
      ...conversationHistory,
      { role: 'user', content: sent, ...(images.length ? { images } : {}) },
      { role: 'assistant', content: call ? draftTurn(resp.message || '', call) : resp.message || resp.rawAiResponse || '' },
    ];
  }

  /** Keeps the request and the call the app refused in the history, so the next request can correct it. */
  function rememberFailure(sent: string, images: AiImage[], err: AiToolCallError) {
    conversationHistory = [
      ...conversationHistory,
      { role: 'user', content: sent, ...(images.length ? { images } : {}) },
      { role: 'assistant', content: failedCallTurn(err.rawAiResponse, err.message) },
    ];
  }

  function answerAsk(index: number, answer: { reading: string[]; choices: string[]; decideForMe: boolean }) {
    const msg = chatMessages[index];
    if (!msg?.ask || msg.answered || buildLoading) return;
    msg.answered = true;
    const ask = $state.snapshot(msg.ask) as AskSpec;
    const corrected = ask.reading.flatMap((r, k) => { const now = answer.reading[k]?.trim() || r.value; return now !== r.value ? [`${r.label}: ${now}`] : []; });
    const shown = answer.decideForMe ? t('ai.ask.decided') : [
      ...(ask.reading.length && !corrected.length ? [t('ai.ask.readingOk')] : corrected),
      ...ask.questions.map((q, k) => `${q.question} ${answer.choices[k]}`),
    ].join(' · ');
    void handleBuildSend({ text: shown, prompt: askAnswerPrompt(ask, answer) });
  }

  /** Takes the draft being corrected off the canvas, as the corrected one is about to take its place. */
  // A Basic draft turns self-weight on, which is view state outside the undo history.
  let selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null = null;
  function restoreSelfWeight() {
    if (selfWeightBeforeDraft) {
      uiStore.includeSelfWeight = selfWeightBeforeDraft.on;
      uiStore.selfWeightCaseId = selfWeightBeforeDraft.caseId;
    }
    selfWeightBeforeDraft = null;
  }

  function replacePending(prev: ChatMessage) {
    finishReplay();
    historyStore.undo();
    restoreSelfWeight();
    settleDraft(prev, 'replaced');
    pendingDraft = null;
    pendingIndex = -1;
  }

  function placeBuilding(spec: AnyBuildingSpec): Record<string, unknown> {
    return placeDraft(() => { draftBuilding(spec); });
  }

  /** Puts a draft on the canvas as one undo step and shows it; undone again when placing throws. */
  function placeDraft(place: () => void): Record<string, unknown> {
    const before = historyStore.lastStep;
    selfWeightBeforeDraft ??= { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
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
    const msg = chatMessages[index];
    if (!(msg?.building || msg?.generated) || !pendingDraft || index !== pendingIndex) return;
    finishReplay();
    historyStore.undo();
    const generated = msg.generated ? generatedWithEdits($state.snapshot(msg.generated) as GeneratedSpec, edits) : null;
    const spec = generated ?? withEdits($state.snapshot(msg.building) as AnyBuildingSpec, edits);
    let draft: Record<string, unknown>;
    let material = concreteName();
    try {
      draft = generated ? placeDraft(() => { material = placeGenerated(generated, new Date().toISOString()).material; }) : placeBuilding(spec as AnyBuildingSpec);
    } catch (e: any) {
      restoreDraftView();
      frameModel();
      pendingDraft = null;
      pendingIndex = -1;
      chatMessages.push({ role: 'system', tone: 'error', text: e.message || t('ai.buildFailed') });
      scrollChatToBottom();
      return;
    }
    pendingDraft = draft;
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
    msg.assumptions = (generated ? generatedAssumptions(generated, msg.request ?? '', material, inPro) : buildingAssumptions(spec as AnyBuildingSpec, msg.request ?? '', concreteName()))
      .map((a) => (a.edit?.some((e) => changed.has(e.field)) ? { ...a, source: 'message' as const } : a));
    msg.findings = [...draftFindings(), ...designDraftFindings(generated ? undefined : spec as AnyBuildingSpec)];
    const entry = msg.turn === undefined ? undefined : conversationHistory[msg.turn];
    if (entry && msg.call) conversationHistory[msg.turn!] = { ...entry, content: draftTurn(msg.text, withHandEdits($state.snapshot(msg.call) as ToolCall, spec as AnyBuildingSpec, msg.edited), msg.edited) };
    chatMessages.push({ role: 'system', tone: 'info', text: t('ai.draft.updated') });
    scrollChatToBottom();
  }

  let handoffBase: { snapshot: ModelSnapshot; step: unknown } | null = null;

  async function copyForAssistant() {
    const untouched = handoffBase && historyStore.lastStep === handoffBase.step;
    const snapshot = untouched ? handoffBase!.snapshot : ($state.snapshot(modelStore.snapshot()) as unknown as ModelSnapshot);
    try {
      await navigator.clipboard.writeText(assistantBrief(snapshot, lastDescription));
      uiStore.toast(t('ai.handoff.copied'), 'success');
    } catch {
      uiStore.toast(t('ai.handoff.failed'), 'error');
    }
  }

  let streamPhase = $state<LlmProgress['phase'] | null>(null);
  let streamCounts = $state<DraftCounts>(emptyCounts());
  let buildStartedAt = $state(0);
  let lastCountAt = 0;
  $effect(() => () => { finishReplay(); clearLivePreview(); });

  function startStream() {
    streamPhase = null;
    streamCounts = emptyCounts();
    buildStartedAt = Date.now();
    lastCountAt = 0;
  }
  function onStreamProgress(p: LlmProgress) {
    streamPhase = p.phase;
    if (p.input === undefined) return;
    const now = performance.now();
    if (now - lastCountAt < 200) return;
    lastCountAt = now;
    streamCounts = countDraft(p.input);
    if (buildReplay.live) showLivePreview(previewOf(p.tool, p.input));
  }
  function revealDraft() {
    if (buildReplay.live) void playReplay();
  }
  /** Whether model was just applied and solved — enables "Review this model". */
  let justApplied = $state(false);
  /** AbortController for cancelling in-flight AI requests. */
  let abortController = $state<AbortController | null>(null);
  /** Multi-turn conversation history sent to the backend. */
  let conversationHistory = $state<ConversationMessage[]>([]);
  /** Solver diagnostics from the last solve, available for "Fix issues". */
  let lastSolverDiagnostics = $state<SolverDiagnosticMsg[]>([]);

  function scrollChatToBottom() {
    if (chatContainer) {
      setTimeout(() => chatContainer.scrollTop = chatContainer.scrollHeight, 50);
    }
  }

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

  const hasModelOnCanvas = $derived(modelStore.nodes.size > 0 && modelStore.elements.size > 0);
  const examples = $derived(aiExamples(inPro ? 'pro' : uiStore.is3DWorkspace ? 'space' : 'plane', hasModelOnCanvas));

  // ─── Build handler ───

  /**
   * Sends what the person typed. With a draft pending it is a correction to that draft: the draft stays
   * until a corrected one comes back, and a plain answer (a question asked about it) leaves it as it is.
   */
  async function handleBuildSend(opts: { text?: string; checks?: string[]; prompt?: string; digest?: string; intent?: 'build' | 'ask' } = {}) {
    if (buildLoading || tray.pending > 0 || modelBusy) return;
    const images = tray.items;
    const text = (opts.text ?? chatInput).trim() || (images.length > 0 ? t('ai.attach.defaultPrompt') : '');
    if (!text) return;
    if (text.length > MAX_MESSAGE_LENGTH) {
      buildError = tp('ai.msgTooLong', { max: MAX_MESSAGE_LENGTH });
      return;
    }

    if (opts.text === undefined) chatInput = '';
    tray.take();
    planFiles = [];
    buildError = null;
    justApplied = false;
    const correcting = pendingDraft ? chatMessages[pendingIndex] : undefined;
    if (!correcting) {
      pendingDraft = null;
      pendingIndex = -1;
    }
    examplesUi.dismissStart(tabManager.activeTabId);
    const balanceBefore = aiService.account?.balance_micros ?? null;

    chatMessages.push({ role: 'user', text, ...(images.length ? { images } : {}) });
    if (chatMessages.length > MAX_CHAT_HISTORY && pendingIndex !== 0) {
      chatMessages.shift();
      if (pendingIndex > 0) pendingIndex--;
    }
    const request = correcting?.request ? `${correcting.request} · ${text}` : text;
    lastDescription = request;
    scrollChatToBottom();

    if (isClearCommand(text)) {
      if (correcting) handleCancel();
      historyStore.pushState();
      resultsStore.clear();
      modelStore.clear();
      chatMessages.push({ role: 'system', tone: 'info', text: t('ai.modelCleared') });
      scrollChatToBottom();
      return;
    }

    chatMessages.push({ role: 'ai', text: t('ai.building'), isBuilding: true });
    scrollChatToBottom();
    buildLoading = true;
    startStream();
    const ac = new AbortController();
    abortController = ac;
    let sent = '';

    try {
      const mode = aiAnalysisMode;
      // A building is corrected from its parameters, which the AI has; the drafted model would only crowd it out.
      const parametric = !!(correcting?.building || correcting?.generated);
      const withModel = hasModelOnCanvas && !parametric;
      const selection = withModel ? selectionContext() : null;
      const digest = withModel && hasResults && !opts.checks?.length ? modelDigest(null) : '';
      const ctx = withModel ? { ...buildModelContext(modelStore), ...(selection ? { selection } : {}), ...(digest ? { resultsDigest: digest } : {}) } : undefined;
      const currentSnap = withModel ? compactSnapshotForAi($state.snapshot(modelStore.snapshot()) as Record<string, unknown>) : undefined;
      const contexts = images.map((i) => i.context).filter((c): c is string => !!c);
      const said = opts.prompt ?? (contexts.length ? `${text}\n\n${contexts.join('\n\n')}` : text);
      sent = correcting ? correctionPrompt(said, parametric, opts.checks) : opts.checks?.length ? reviewPrompt(said, opts.checks, opts.digest) : said;
      const history = historyToSend(conversationHistory);
      const resp = await buildModel(sent, i18n.locale, mode, ctx, currentSnap, history.length > 0 ? history : undefined, undefined, ac.signal, { images, pro: inPro, onProgress: onStreamProgress, ...(opts.intent ? { intent: opts.intent } : {}) });

      clearLivePreview();
      chatMessages = chatMessages.filter(m => !m.isBuilding);
      rememberExchange(sent, images, resp);
      recordResponse(resp);

      if (resp.ask) {
        chatMessages.push({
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
        chatMessages.push({
          role: 'ai', text: resp.message || t('knowledge.intro'), request, turn: conversationHistory.length - 1,
          knowledge: { brief, knowledge: knowledgeFor(brief), chosen: null },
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
        pendingDraft = draft;
        pushDraftMessage({
          role: 'ai', text: resp.message, changeSummary: resp.changeSummary, rawAiResponse: resp.rawAiResponse, draft, request,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        }, resp.meta, balanceBefore);
        scrollChatToBottom();
        return;
      }
      if (resp.compare) {
        if (correcting) replacePending(correcting);
        chatMessages.push({
          role: 'ai',
          text: resp.message || t('compare.intro'),
          comparison: 'running',
          rawAiResponse: resp.rawAiResponse,
          meta: { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens },
        });
        scrollChatToBottom();
        void compareInto(chatMessages.length - 1, $state.snapshot(resp.compare) as CompareSpec);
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
        chatMessages.push({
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
        chatMessages.push({
          role: 'ai',
          text: resp.message || t('ai.generatedHasIssues'),
        });
        chatMessages.push({
          role: 'system',
          tone: 'error',
          text: t('ai.validationFailed'),
          detail: validation.errors.join('\n'),
        });
        noteDraft({ role: 'ai', text: '', turn: conversationHistory.length - 1 }, `The app could not use it: ${validation.errors.join('; ')}`);
        scrollChatToBottom();
        return;
      }

      // Normalize typed end releases (drops any extra keys the AI slipped
      // into a well-shaped releaseI/releaseJ) before the draft touches the store.
      const normalizedSnap = normalizeSnapshotReleases(snap);

      if (correcting) replacePending(correcting);
      historyStore.pushState();
      fastRebuild(normalizedSnap as unknown as ModelSnapshot);
      pendingDraft = normalizedSnap;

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
      chatMessages = chatMessages.filter(m => !m.isBuilding);
      recordFailure(e);
      if (e instanceof AiToolCallError && sent) rememberFailure(sent, images, e);
      if (correcting && !pendingDraft) {
        restoreDraftView();
        frameModel();
      }
      if (e.name === 'AbortError') {
        chatMessages.push({ role: 'system', tone: 'info', text: t('ai.requestCancelled') });
      } else {
        const msg = e.message || t('ai.buildFailed');
        const friendly = msg.includes('Could not generate')
          ? t('ai.canBuild')
          : e.name === 'AiActionError' ? `${t('ai.validationFailed')} ${msg}` : msg;
        chatMessages.push({ role: 'ai', text: friendly });
      }
      scrollChatToBottom();
    } finally {
      clearLivePreview();
      buildLoading = false;
      abortController = null;
    }
  }

  // ─── Apply / Retry / Cancel ───

  async function handleApply() {
    if (!pendingDraft) return;
    finishReplay();
    const drafted = chatMessages[pendingIndex];
    settleDraft(drafted, 'applied');
    aiTelemetry.applied();
    if (drafted?.draft) {
      modelStore.model.provenance = aiProvenance({
        assistant: assistantName(drafted.meta?.modelUsed ?? ''),
        request: drafted.request ?? lastDescription,
        assumptions: $state.snapshot(drafted.assumptions ?? []) as Assumption[],
        ...(drafted.building ? { params: $state.snapshot(drafted.building) as unknown as Record<string, unknown> } : {}),
        ...(drafted.generated ? { params: $state.snapshot(drafted.generated) as unknown as Record<string, unknown>, extraLines: (drafted.generatorAssumptions ?? []).map((k) => t(k)) } : {}),
        atIso: new Date().toISOString(),
      });
    }
    pendingIndex = -1;
    const asDrafted = $state.snapshot(modelStore.snapshot()) as unknown as ModelSnapshot;

    // Model is already on canvas — just solve
    const extent = extentOf(modelStore.nodes.values());
    try {
      await runGlobalSolve();
    } catch (e: any) {
      // The draft stays pending, so it can still be applied again or cancelled.
      buildError = e?.message || t('ai.fixFailed');
      return;
    }
    selfWeightBeforeDraft = null;
    restoreDraftView();
    pendingDraft = null;
    if (extentOf(modelStore.nodes.values()) !== extent) frameModel();
    handoffBase = { snapshot: asDrafted, step: historyStore.lastStep };
    justApplied = true;

    // Capture solver diagnostics for potential "Fix issues"
    const is3D = is3DMode;
    const results = is3D ? resultsStore.results3D : resultsStore.results;
    const solverDiags = (results as any)?.solverDiagnostics ?? [];
    lastSolverDiagnostics = solverDiags
      .filter((d: any) => d.severity === 'error' || d.severity === 'warning')
      .map((d: any) => ({ code: d.code, severity: d.severity, message: d.message }));

    chatMessages.push({
      role: 'system',
      tone: !results || lastSolverDiagnostics.length > 0 ? 'warning' : 'success',
      text: !results ? t('ai.appliedNotSolved')
        : lastSolverDiagnostics.length > 0 ? tp('ai.appliedWithIssues', { n: lastSolverDiagnostics.length })
        : t('ai.applied'),
      ...(drafted?.draft ? { detail: t('ai.prov.appliedNote') } : {}),
    });
    if (results) reviewInto(chatMessages.length - 1, true);
    scrollChatToBottom();
  }

  /** Runs the senior review on the model on hand into a chat message, after the page has drawn the result. */
  function reviewInto(index: number, startingProfiles = false) {
    const msg = chatMessages[index];
    if (!msg) return;
    msg.review = 'running';
    setTimeout(async () => {
      let review: SeniorReview | undefined;
      try { review = await seniorReview({ startingProfiles }); } catch { review = undefined; }
      msg.review = review;
      scrollChatToBottom();
    }, 30);
  }

  let sizingIndex = $state(-1);
  let sizingNow = $state('');

  const passLine = (p: SizingPass) => {
    const kg = (p.kg / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 1 });
    if (!p.changed.length) return tp('sizing.passNone', { pass: p.pass, kg });
    const changes = p.changed.map((c) => `${c.from} → ${c.to} (${tpn('senior.members', c.members)})`).join('; ');
    return tp('sizing.pass', { pass: p.pass, changes, kg });
  };

  /** Sizes the steel by CIRSOC 301 pass by pass, each pass told in the chat, and reviews the result. */
  async function sizeSteel(index: number) {
    if (modelBusy || buildLoading || pendingDraft) return;
    sizingIndex = index;
    chatMessages.push({ role: 'system', tone: 'info', text: t('sizing.start') });
    scrollChatToBottom();
    let last: SizingPass | null = null;
    try {
      const run = await autoSizeSteel((p) => {
        last = p;
        chatMessages.push({ role: 'system', tone: 'info', text: passLine(p) });
        scrollChatToBottom();
      }, undefined, (g) => {
        sizingNow = tp(g.certifying ? 'sizing.certifying' : 'sizing.progress', { pass: g.pass, done: g.done, total: g.total, name: g.name });
      });
      const kg = ((last as SizingPass | null)?.kg ?? 0) / 1000;
      const unresolved = (last as SizingPass | null)?.unresolved ?? [];
      chatMessages.push({
        role: 'system',
        tone: run.failed ? 'error' : run.converged && !unresolved.length ? 'success' : 'warning',
        text: run.failed ?? (run.converged ? tp('sizing.converged', { passes: run.passes.length, kg: kg.toLocaleString(i18n.locale, { maximumFractionDigits: 1 }) }) : tp('sizing.notConverged', { passes: run.passes.length })),
        ...(unresolved.length ? { detail: tp('sizing.unresolved', { list: unresolved.map((u) => `${u.name} (${tpn('senior.members', u.members)}${u.ratio !== null ? `, ${u.ratio.toFixed(2)}` : ''})`).join('; ') }) } : {}),
      });
      if (!run.failed) reviewInto(chatMessages.length - 1);
    } finally {
      sizingIndex = -1;
      sizingNow = '';
      scrollChatToBottom();
    }
  }

  // The sized model of each option, kept out of the chat's state: a model per row is heavy to track.
  const comparedModels = new Map<number, OptionResult[]>();
  let compareSeq = 0;
  let comparing = $state(false);
  // Sizing and comparing rewrite the model pass by pass: while either runs, nothing else may touch it.
  let reviewing = $state(false);
  const modelBusy = $derived(comparing || sizingIndex >= 0 || reviewing);

  async function compareInto(index: number, spec: CompareSpec) {
    const at = chatMessages[index];
    if (modelBusy || pendingDraft || !at) return;
    const id = ++compareSeq;
    at.compareId = id;
    comparing = true;
    try {
      const results = await runComparison(spec, (p) => {
        at.comparisonNow = p.sizing
          ? tp('compare.progressSizing', { option: p.option, total: p.total, label: p.label, pass: p.sizing.pass, done: p.sizing.done, groups: p.sizing.total })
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
      comparing = false;
    }
  }

  async function takeCompared(index: number, k: number) {
    const at = chatMessages[index];
    const r = at?.compareId === undefined ? undefined : comparedModels.get(at.compareId)?.[k];
    if (!r || !at || modelBusy || pendingDraft) return;
    comparing = true;
    try {
      await takeOption(r);
      at.taken = k;
      chatMessages.push({ role: 'system', tone: 'success', text: tp('compare.takenMessage', { label: r.label }) });
      reviewInto(chatMessages.length - 1);
    } finally {
      comparing = false;
    }
  }

  const EXPLORE_PROMPT = 'Build it now with create_shed or create_roof_truss as you judge best, outside the configurations studied before; do not call knowledge_brief again. The app still checks and sizes what you build.';

  /** What an option costs beyond its draft: seconds of sizing on this device, or the tokens of another AI call. */
  function knowledgeCost(index: number, c: KnowledgeChoice): { seconds?: number; options?: number; tokens?: number } | null {
    const k = chatMessages[index]?.knowledge;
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
  function draftAlternative(alt: Alternative, from: ChatMessage, choice: KnowledgeChoice) {
    conversationHistory = [
      ...conversationHistory,
      { role: 'user', content: `[The person chose "${choice}" on your brief: ${alt.label}]` },
      { role: 'assistant', content: draftTurn(alt.summary, alt.call) },
    ];
    let placed = { material: '', assumptionKeys: [] as string[] };
    const draft = placeDraft(() => { placed = placeGenerated(alt.spec, new Date().toISOString()); });
    pendingDraft = draft;
    pushDraftMessage({
      role: 'ai', text: alt.summary, changeSummary: alt.summary, rawAiResponse: `tool_call: ${alt.call.name}(${JSON.stringify(alt.call.input)})`,
      draft, request: from.request ?? '', generated: alt.spec, generatorAssumptions: placed.assumptionKeys,
      assumptions: generatedAssumptions(alt.spec, from.request ?? '', placed.material, inPro),
    }, undefined, null);
    scrollChatToBottom();
  }

  async function chooseKnowledge(index: number, c: KnowledgeChoice) {
    const msg = chatMessages[index];
    const k = msg?.knowledge;
    if (!msg || !k || k.chosen || modelBusy || buildLoading || pendingDraft) return;
    k.chosen = c;
    const brief = $state.snapshot(k.brief) as KnowledgeBrief;
    const known = $state.snapshot(k.knowledge) as Knowledge;
    if (c === 'explore') {
      void handleBuildSend({ text: t('knowledge.choice.explore'), prompt: EXPLORE_PROMPT });
      return;
    }
    if (c === 'use' || c === 'plain') {
      draftAlternative(c === 'use' ? known.alternatives[0]! : plainAlternative(brief), msg, c);
      return;
    }
    const alts = c === 'compare' ? known.alternatives : optimizeAlternatives(brief, known);
    chatMessages.push({ role: 'ai', text: t(c === 'compare' ? 'knowledge.comparing' : 'knowledge.optimizing'), comparison: 'running', ...(alts.some((a) => a.spec.tubeJoints) ? { hypotheses: [t('knowledge.tubeJoints')] } : {}) });
    const at = chatMessages.length - 1;
    scrollChatToBottom();
    await compareInto(at, asCompareSpec(alts));
    const row = chatMessages[at];
    const results = row?.compareId === undefined ? undefined : comparedModels.get(row.compareId);
    if (!row || !results?.length) return;
    const ranked = rankResults(results, brief.objective);
    row.recommended = ranked[0]!.sound ? ranked[0]!.index : -1;
    noteDraft(msg, rankedDigest(alts, results, ranked, brief.objective, brief.kind === 'truss' ? brief.spanM * (brief.spacingM ?? 6) : null));
  }

  function askFixReview(index: number) {
    const r = chatMessages[index]?.review;
    if (!r || r === 'running') return;
    const review = $state.snapshot(r) as SeniorReview;
    void handleBuildSend({ text: t('senior.askFixMessage'), checks: fixLines(review), digest: modelDigest(review, false) });
  }

  /** What the review and the building's incidences ask to change, each with its ids. */
  function fixLines(review: SeniorReview): string[] {
    return [...reviewFindings(review), ...draftIssueLines().map(findingLine)];
  }

  $effect(() => {
    if (!__PUBLIC_FEATURES__.planReading || !planHandoff.pending || buildLoading || modelBusy || !aiEnabled) return;
    const p = planHandoff.take()!;
    planFiles = [];
    tray.take();
    if (pendingDraft) handleCancel();
    void handleBuildSend({ text: p.shown, prompt: p.prompt, intent: 'build' });
  });

  function handleCancel() {
    settleDraft(chatMessages[pendingIndex], 'discarded');
    aiTelemetry.discarded();
    finishReplay();
    historyStore.undo();
    restoreSelfWeight();
    restoreDraftView();
    frameModel();
    pendingDraft = null;
    pendingIndex = -1;
    chatMessages.push({
      role: 'system',
      tone: 'info',
      text: t('ai.draftDiscarded'),
    });
    scrollChatToBottom();
  }

  async function handleFixIssues() {
    if (lastSolverDiagnostics.length === 0 || buildLoading) return;
    buildLoading = true;
    startStream();
    buildError = null;
    justApplied = false;
    const balanceBefore = aiService.account?.balance_micros ?? null;

    chatMessages.push({ role: 'user', text: t('ai.fixRequest') });
    chatMessages.push({ role: 'ai', text: t('ai.fixing'), isBuilding: true });
    scrollChatToBottom();

    try {
      const mode = aiAnalysisMode;
      const digest = hasModelOnCanvas && hasResults ? modelDigest(null) : '';
      const ctx = hasModelOnCanvas ? { ...buildModelContext(modelStore), ...(digest ? { resultsDigest: digest } : {}) } : undefined;
      const currentSnap = hasModelOnCanvas ? compactSnapshotForAi($state.snapshot(modelStore.snapshot()) as Record<string, unknown>) : undefined;
      const resp = await buildModel(
        'Fix the solver issues in this model',
        i18n.locale,
        mode,
        ctx,
        currentSnap,
        historyToSend(conversationHistory),
        lastSolverDiagnostics,
        undefined,
        { pro: inPro, onProgress: onStreamProgress },
      );

      clearLivePreview();
      chatMessages = chatMessages.filter(m => !m.isBuilding);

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
        chatMessages.push({
          role: 'ai',
          text: resp.message || t('ai.couldNotFix'),
          meta: resp.meta ? { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens } : undefined,
        });
        scrollChatToBottom();
        return;
      }

      const validation = validateSnapshot(snap);
      if (!validation.valid) {
        chatMessages.push({ role: 'ai', text: resp.message || t('ai.fixedHasIssues') });
        chatMessages.push({ role: 'system', tone: 'error', text: t('ai.validationFailed'), detail: validation.errors.join('\n') });
        scrollChatToBottom();
        return;
      }

      const normalizedSnap = normalizeSnapshotReleases(snap);

      historyStore.pushState();
      fastRebuild(normalizedSnap as unknown as ModelSnapshot);
      pendingDraft = normalizedSnap;
      lastSolverDiagnostics = [];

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
      chatMessages = chatMessages.filter(m => !m.isBuilding);
      recordFailure(e);
      if (e instanceof AiToolCallError) rememberFailure('Fix the solver issues', [], e);
      chatMessages.push({ role: 'ai', text: e.message || t('ai.fixFailed') });
      scrollChatToBottom();
    } finally {
      clearLivePreview();
      buildLoading = false;
    }
  }

  function showBuildingDraft(resp: BuildModelResponse, request: string, balanceBefore: number | null, before?: ChatMessage) {
    const spec = resp.building! as AnyBuildingSpec;
    const draft = placeBuilding(spec);
    pendingDraft = draft;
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
    pendingDraft = draft;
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
    const spec = resp.generated!;
    let placed = { material: '', assumptionKeys: [] as string[] };
    const draft = placeDraft(() => { placed = placeGenerated(spec, new Date().toISOString()); });
    pendingDraft = draft;
    const kept = carryHandEdits(generatedAssumptions(spec, request, placed.material, inPro), before?.assumptions ?? [], before?.edited ?? []);
    pushDraftMessage({
      role: 'ai',
      text: resp.message,
      changeSummary: resp.changeSummary,
      rawAiResponse: resp.rawAiResponse,
      draft,
      request,
      generated: spec,
      generatorAssumptions: placed.assumptionKeys,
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
    if (snapshotIs3D && !is3DMode) {
      uiStore.analysisMode = uiStore.appMode === 'pro' ? 'pro' : '3d';
    } else if (snapshotMode === '2d' && is3DMode) {
      uiStore.analysisMode = '2d';
    }

    // Clear results and restore model atomically (preserves materialId/sectionId on elements)
    resultsStore.clear();
    modelStore.restore(snapshot);

    quietDraftView();
    frameModel();
    revealDraft();
  }

  function handleAbortBuild() {
    if (abortController) {
      abortController.abort();
    }
  }

  // ─── Review, in the chat ───

  /** The app's review of the solved model, and the AI's reading of it when an AI is set up; solves first when there are no results. */
  async function reviewTurn(text: string) {
    if (reviewing || buildLoading || pendingDraft || !hasModelOnCanvas) return;
    reviewing = true;
    justApplied = false;
    examplesUi.dismissStart(tabManager.activeTabId);
    chatMessages.push({ role: 'user', text: text || t('ai.chip.review') });
    scrollChatToBottom();
    try {
      if (!hasResults) {
        chatMessages.push({ role: 'system', tone: 'info', text: t('ai.review.solving') });
        scrollChatToBottom();
        const outcome = await solveNow();
        if (!outcome.ok) {
          chatMessages.push({ role: 'system', tone: 'error', text: t('ai.review.solveFailed'), detail: outcome.error });
          return;
        }
      }
      chatMessages.push({ role: 'ai', text: t('ai.review.intro'), ...(aiEnabled ? { aiReview: 'running' as const } : {}) });
      const at = chatMessages.length - 1;
      reviewInto(at);
      if (aiEnabled) await aiReviewInto(at);
    } finally {
      reviewing = false;
      scrollChatToBottom();
    }
  }

  async function aiReviewInto(index: number) {
    const msg = chatMessages[index];
    if (!msg) return;
    msg.aiReview = 'running';
    msg.aiReviewError = undefined;
    try {
      const results = is3DMode ? resultsStore.results3D : resultsStore.results;
      if (!results) throw new Error(t('ai.noResults'));
      msg.aiReview = await reviewModel(buildArtifact(results as never, modelStore.nodes.size, modelStore.elements.size), i18n.locale);
    } catch (e) {
      msg.aiReview = null;
      msg.aiReviewError = (e as Error)?.message || t('ai.unknownError');
    }
  }

  /** A fresh conversation: the chat and what the AI remembers of it go, the model stays. */
  function newConversation() {
    if (pendingDraft || buildLoading || modelBusy) return;
    chatMessages = [];
    conversationHistory = [];
    buildError = null;
    justApplied = false;
    lastSolverDiagnostics = [];
    mode = 'auto';
  }

  /** The person's words, or a leading /mode, sent where the mode says. */
  function send(opts: { text?: string } = {}) {
    const raw = (opts.text ?? chatInput).trim();
    const slash = pendingDraft ? null : slashMode(raw);
    const chosen = slash?.mode ?? mode;
    const text = slash ? slash.rest : raw;
    if (slash && !text && slash.mode !== 'review') {
      mode = slash.mode;
      if (opts.text === undefined) chatInput = '';
      return;
    }
    if (chosen === 'review' && !pendingDraft) {
      if (opts.text === undefined) chatInput = '';
      void reviewTurn(text);
      return;
    }
    if (opts.text === undefined && !buildLoading && !modelBusy && tray.pending === 0) chatInput = '';
    void handleBuildSend({ text, intent: pendingDraft || chosen === 'auto' || chosen === 'review' ? undefined : chosen });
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

  {#if aiEnabled}
    <AiPanelHeader
      status={aiKeys.active ? (aiKeys.active.service
        ? tp('ai.service.using', { provider: modelName(aiKeys.active.model ?? ''), amount: formatTokens(aiService.account?.balance_micros ?? 0, i18n.locale) })
        : tp('ai.key.using', { provider: PROVIDER_ACCOUNT[aiKeys.active.provider] })) : ''}
      trial={aiKeys.active?.service && aiService.account && !aiService.funded && !aiService.purchasable && !aiService.account.balance_request ? () => feedbackDialog.requestAiTokens(() => void aiService.refresh()) : undefined}
      onManage={() => (showKeySettings = true)}
      manageDisabled={!!pendingDraft || buildLoading}
      onNew={newConversation}
      newDisabled={!!pendingDraft || buildLoading || modelBusy || chatMessages.length === 0}
      onHandoff={hasModelOnCanvas && !pendingDraft && !buildLoading ? copyForAssistant : undefined}
    />
  {/if}

  {#if (!aiEnabled || showKeySettings) && !pendingDraft}
    <div class="drawer-body">
      <AiKeySettings onDone={aiEnabled ? () => (showKeySettings = false) : undefined} />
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
        {#if chatMessages.length === 0}
          <div class="chat-empty">
            <span class="chat-empty-mark" aria-hidden="true">△</span>
            <p class="chat-empty-title">
              {hasModelOnCanvas ? t('ai.emptyChange') : t('ai.emptyBuild')}
            </p>
            {#if examples.bestAt}<p class="chat-empty-hint" data-testid="ai-best-at">{t(examples.bestAt)}</p>{/if}
            {#if inPro && takesImages}<p class="chat-empty-hint">{t('ai.attach.hintPro')}</p>{/if}
            <div class="chat-empty-chips">
              {#each examples.keys as k (k)}
                <button
                  class="chat-chip"
                  disabled={!aiEnabled}
                  onclick={() => (chatInput = t(k))}
                >{t(k)}</button>
              {/each}
            </div>
          </div>
        {/if}
        {#each chatMessages as msg, i}
          <div class="chat-msg chat-{msg.role}" class:building={msg.isBuilding}>
            {#if msg.role === 'system'}
              <div class="chat-status tone-{msg.tone ?? 'info'}" role={msg.tone === 'error' ? 'alert' : 'status'} data-testid="ai-status">
                <span class="status-icon" aria-hidden="true">{msg.tone === 'success' ? '✓' : msg.tone === 'warning' || msg.tone === 'error' ? '!' : 'i'}</span>
                <span class="status-body">
                  <span class="chat-text">{msg.text}</span>
                  {#if msg.detail}<span class="status-detail">{msg.detail}</span>{/if}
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
              <CompareCard rows={msg.comparison} progress={msg.comparisonNow ?? ''} done={!comparing || msg.recommended !== undefined} recommended={msg.recommended ?? -1} taken={msg.taken ?? -1} hypotheses={msg.hypotheses ?? []} busy={comparing || sizingIndex >= 0 || !!pendingDraft} onTake={(k) => takeCompared(i, k)} />
            {/if}
            {#if msg.review}
              <SeniorReviewCard review={msg.review} sizing={modelBusy} blocked={!!pendingDraft} progress={sizingIndex === i ? sizingNow : ''} onSize={() => sizeSteel(i)} onAskFix={() => askFixReview(i)} />
            {/if}
            {#if msg.aiReview !== undefined}
              <AiReviewCard review={msg.aiReview} error={msg.aiReviewError} busy={reviewing || buildLoading} onRerun={() => void aiReviewInto(i)} />
            {/if}
            {#if __PUBLIC_FEATURES__.aiKnowledge && msg.knowledge}
              <KnowledgeCard brief={msg.knowledge.brief} knowledge={msg.knowledge.knowledge} chosen={msg.knowledge.chosen} busy={modelBusy || buildLoading || !!pendingDraft} estimate={(c) => knowledgeCost(i, c)} onChoose={(c) => chooseKnowledge(i, c)} />
            {/if}
            {#if msg.ask}
              <AiAskCard ask={msg.ask} answered={!!msg.answered} active={!msg.answered && !buildLoading && i === lastAskIndex} onAnswer={(a) => answerAsk(i, a)} />
            {/if}
            {#if msg.draft}
              <AiDraftCard
                assumptions={msg.assumptions}
                findings={msg.findings}
                trust={msg.trust}
                pending={i === pendingIndex && !!pendingDraft}
                fate={msg.fate}
                editable={!!(msg.building || msg.generated) && !buildLoading}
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
            {#if msg.meta && !msg.trust}
              <div class="chat-meta">{msg.meta.modelUsed} · {msg.meta.latencyMs}ms · {msg.meta.tokens} tok</div>
            {/if}
          </div>
        {/each}
        {#if buildError}
          <div class="error-box">{buildError}</div>
        {/if}
      </div>

      {#if pendingDraft}
        <div class="draft-actions">
          <button class="draft-btn draft-apply" onclick={handleApply} disabled={!aiEnabled || editingDraft || buildLoading} data-testid="ai-apply">{t('pro.apply')}</button>
          <button class="draft-btn draft-cancel" onclick={handleCancel} disabled={buildLoading} data-testid="ai-discard">{t('ai.draft.discard')}</button>
        </div>
      {/if}

      <AiBuildStatus waiting={buildLoading} phase={streamPhase} counts={streamCounts} startedAt={buildStartedAt} />
      <div class="composer-area">
        {#if !pendingDraft && !buildLoading && !reviewing && chatMessages.length > 0 && (hasModelOnCanvas || (justApplied && lastSolverDiagnostics.length > 0))}
          <div class="next-actions" data-testid="ai-next-actions">
            {#if justApplied && lastSolverDiagnostics.length > 0}
              <button type="button" class="next-chip fix-issues-btn" onclick={handleFixIssues} disabled={!aiEnabled}>
                {lastSolverDiagnostics.length > 1 ? tp('ai.fixIssuesMany', { n: lastSolverDiagnostics.length }) : t('ai.fixIssuesOne')}
              </button>
            {/if}
            {#if hasModelOnCanvas}
              <button type="button" class="next-chip" onclick={() => void reviewTurn('')} data-testid="ai-review-now">{hasResults ? t('ai.chip.review') : t('ai.chip.solveReview')}</button>
            {/if}
          </div>
        {/if}
        {#if readsPlans && !pendingDraft && !buildLoading && (planFiles.length > 0 || chatMessages.length === 0 || planReading.reading)}
          <div class="plan-offer" data-testid="ai-plan-offer">
            <span>{planFiles.length ? t('planRead.offer.files') : planReading.reading ? t('planRead.offer.open') : t('planRead.offer.start')}</span>
            <button type="button" class="next-chip" onclick={() => { planReading.openWith(planFiles); planFiles = []; tray.take(); }} data-testid="ai-plan-open">{planReading.reading && !planFiles.length ? t('planRead.offer.openBtn') : t('planRead.offer.btn')}</button>
          </div>
        {/if}
        <AiAttachmentStrip {tray} />
        {#if hasModelOnCanvas && !pendingDraft && (uiStore.selectedElements.size > 0 || uiStore.selectedNodes.size > 0)}
          <p class="selection-chip" data-testid="ai-selection-chip">{uiStore.selectedElements.size > 0 ? tpn('ai.selectionMembers', uiStore.selectedElements.size) : tpn('ai.selectionNodes', uiStore.selectedNodes.size)}</p>
        {/if}
        <AiComposer
          bind:value={chatInput}
          bind:mode
          placeholder={pendingDraft ? t('ai.draft.correctPlaceholder') : t('ai.composer.placeholder')}
          disabled={!aiEnabled || buildLoading || editingDraft || modelBusy}
          canSend={aiEnabled && (!!chatInput.trim() || tray.items.length > 0) && tray.pending === 0 && !editingDraft && !modelBusy}
          loading={buildLoading}
          correcting={!!pendingDraft}
          {tray}
          {takesImages}
          attachDisabled={!aiEnabled || buildLoading || modelBusy}
          onSend={() => send()}
          onStop={handleAbortBuild}
          onPaste={handlePaste}
        />
      </div>
    </div>
  {/if}
</svelte:element>

<style>
  .plan-offer { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin: 0 0 0.4rem; padding: 0.35rem 0.5rem; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); font-size: 0.68rem; color: var(--st-text-2); line-height: 1.35; }
  .plan-offer .next-chip { flex: none; }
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
</style>
