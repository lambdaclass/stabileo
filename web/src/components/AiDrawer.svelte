<script lang="ts">
  import { untrack } from 'svelte';
  import { is3DWorkspace } from '../lib/utils/workspace';
  import { resultsStore, modelStore, uiStore, historyStore } from '../lib/store';
  import { solveProgress } from '../lib/store/solve-progress.svelte';
  import type { ModelProvenance } from '../lib/model/provenance';
  import { t, tp, tpn, i18n } from '../lib/i18n';
  import { aiKeys } from '../lib/ai/keys.svelte';
  import { aiService, formatTokens } from '../lib/ai/service.svelte';
  import { aiApi } from '../lib/api/ai';
  import { modelName } from '../lib/ai/keys.svelte';
  import { authStore } from '../lib/store/auth.svelte';
  import { feedbackDialog } from '../lib/store/feedback-dialog.svelte';
  import AiKeySettings from './AiKeySettings.svelte';
  import { aiBackendConfigured, buildModel, buildModelContext, type BuildModelResponse } from '../lib/ai/client';
  import { runGlobalSolve } from '../lib/engine/live-calc';
  import type { ModelSnapshot } from '../lib/store/history.svelte';
  import { compactSnapshotForAi, normalizeSnapshotReleases } from '../lib/ai/build-model';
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
  import { planFileKind } from '../lib/plan-reading/file-kind';
  import { draftBuilding } from '../lib/pro/ai-building/draft';
  import { extentOf, frameModel, quietDraftView, restoreDraftView } from '../lib/ai/draft-view';
  import { requestAutosave } from '../lib/store/autosave-service';
  import AiComposer from './ai/AiComposer.svelte';
  import AiPanelHeader from './ai/AiPanelHeader.svelte';
  import AiReviewCard from './ai/AiReviewCard.svelte';
  import { composed } from '../lib/ai/modes';
  import { solveAsking } from '../lib/actions/solve';
  import AiAttachmentStrip from './ai/AiAttachmentStrip.svelte';
  import AiBuildStatus from './ai/AiBuildStatus.svelte';
  import { buildReplay, finishReplay, playReplay } from '../lib/ai/build-replay.svelte';
  import { countDraft, emptyCounts } from '../lib/ai/stream-progress';
  import { clearLivePreview, previewOf, showLivePreview } from '../lib/ai/live-preview.svelte';
  import type { LlmProgress } from '../lib/ai/providers/types';
  import AiDraftCard from './ai/AiDraftCard.svelte';
  import AiAskCard from './ai/AiAskCard.svelte';
  import SeniorReviewCard from './ai/SeniorReviewCard.svelte';
  import AiFlowBar from './ai/AiFlowBar.svelte';
  import AiScopeCard from './ai/AiScopeCard.svelte';
  import AiFootprint from './ai/AiFootprint.svelte';
  import AiMessageTools from './ai/AiMessageTools.svelte';
  import type { Asked } from '../lib/ai/flow/asked';
  import type { AiIntent } from '../lib/ai/modes';
  import type { ToolEffect } from '../lib/ai/capabilities/tool-effect';
  import { beyondSelection, footprintOf, reachesBeyond } from '../lib/ai/flow/footprint';
  import { replayPart } from '../lib/ai/flow/replay-scope';
  import { nextSteps, type StepId } from '../lib/ai/flow/next-step';
  import { modelKey, reviewedAfterLoad, reviewKey } from '../lib/ai/flow/reviewed';
  import { reviewFlow } from '../lib/ai/flow/review-flow';
  import type { ReviewNow } from '../lib/ai/flow/review-run';
  import { hasStructure, snapshotErrors } from '../lib/ai/flow/snapshot-checks';
  import { scopeAnswerPrompt, type Scope } from '../lib/ai/capabilities/choose-scope';
  import { designFingerprint } from '../lib/store/design-fingerprint';
  import { steelBasis } from '../lib/ai/knowledge/project-basis';
  import CompareCard from './ai/CompareCard.svelte';
  import { selectionContext } from '../lib/ai/selection-context';
  import { runComparison, lightestSound, takeOption } from '../lib/review/compare-run';
  import type { CompareSpec } from '../lib/ai/capabilities/compare';
  import { askAnswerPrompt, type AskSpec } from '../lib/ai/capabilities/ask';
  import { buildingAssumptions, snapshotAssumptions, withEdits, type AnyBuildingSpec, type Assumption, type EditableField } from '../lib/ai/assumptions';
  import { draftFindings, noteRefused } from '../lib/ai/draft-check';
  import { saySelfWeight, selfWeightAssumption, selfWeightTold, takeSelfWeight, tieSelfWeight } from '../lib/ai/draft-self-weight';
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
  import { NOTE, type DraftFate, carryHandEdits, correctionPrompt, onlySelectionPrompt, reviewPrompt, smallerPrompt, draftTurn, failedCallTurn, sentHistory, isClearCommand, toolCallOf, withHandEdits, withNote, type ToolCall } from '../lib/ai/conversation';
  import { findingLine } from '../lib/ai/feedback';
  import { draftIssueLines, modelDigest } from '../lib/ai/model-digest';
  import { viewedResults } from '../lib/ai/results-view';
  import { checkedLoad, interpretedLoad, solvedLoad } from '../lib/ai/interpreted-load';
  import { requestCheckOfDraft, requestCheckStands } from '../lib/ai/request-check/held';
  import { appliedLine } from '../lib/ai/request-check/said';
  import type { Target } from '../lib/ai/request-check/compare';
  import AiRequestCheck from './ai/AiRequestCheck.svelte';
  import AiReadFrom from './ai/AiReadFrom.svelte';
  import { aiTelemetry, recordFailure, recordResponse } from '../lib/ai/telemetry';
  import { AiToolCallError } from '../lib/ai/capabilities/limits';
  import KnowledgeCard from './ai/KnowledgeCard.svelte';
  import { optionToUse } from '../lib/ai/knowledge/option-facts';
  import { withRanking } from '../lib/ai/conversation';
  import { unmodelledLines } from '../lib/ai/knowledge/card-text';
  import { asCompareSpec, estimateSeconds, knowledgeFor, optimizeAlternatives, plainAlternative, rankResults, rankRows, rankedDigest, type Alternative, type Knowledge } from '../lib/ai/knowledge/alternatives';
  import type { KnowledgeBrief, KnowledgeChoice, Objective } from '../lib/ai/knowledge/brief';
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
    if (!aiService.introducing) return;
    aiService.introducing = false;
    showKeySettings = true;
  });
  $effect(() => {
    if (authStore.aiServiceEnabled && authStore.isAuthenticated) void aiService.refresh();
    else aiService.account = null;
  });
  const PROVIDER_ACCOUNT = { anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter' } as const;

  $effect(() => {
    const owner = authStore.account?.id ?? null;
    untrack(() => { aiTabs.followAccount(owner); dropLeftDraft(); });
  });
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
    get modelBusy() { return chat.comparing || chat.sizing || chat.reviewing || chat.applying; },
  };

  const flow = reviewFlow(chat, {
    get aiEnabled() { return now.aiEnabled; },
    get hasModel() { return now.hasModel; },
    get hasResults() { return now.hasResults; },
    get modelBusy() { return now.modelBusy; },
    scroll: () => scrollChatToBottom(),
    send: (asked) => void handleBuildSend(asked),
  });
  $effect(() => { void modelStore.loadEpoch; void chat.pendingDraft; untrack(() => reviewedAfterLoad(chat)); });

  $effect(() => {
    const on = uiStore.includeSelfWeight, at = chat.pendingDraft ? chat.messages[chat.pendingIndex] : undefined;
    untrack(() => {
      const row = at?.selfWeight === undefined ? undefined : at.assumptions?.find((a) => a.key === 'selfWeight');
      if (row) Object.assign(row, selfWeightAssumption(at!.selfWeight ?? null, on));
    });
  });

  $effect(() => {
    untrack(() => { if (chat.pendingDraft) quietDraftView(); });
    return () => { if (chat.shown) restoreDraftView(); };
  });
  const takesImages = $derived(aiTakesImages());
  let dragging = $state(false);

  // The drawing reader loads with the first drawing attached, not with the chat.
  const readDrawing = (file: File) => import('../lib/ai/dxf-attachment').then((m) => m.dxfAttachment(file));
  $effect(() => { tray.dxfReader = now.inPro ? readDrawing : null; });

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
  /** The last thing said is a question of the AI's: its card is what comes next, and nothing else is offered over it. */
  const asked = $derived.by(() => { const m = chat.messages.at(-1); return !!m && ((!!m.ask && !m.answered) || (!!m.scope && !m.scope.chosen)); });
  const lastScopeIndex = $derived(chat.messages.findLastIndex((m) => !!m.scope));
  let editingDraft = $state(false);
  let composer = $state<ReturnType<typeof AiComposer>>();
  const SOLVING: ReviewNow = { stage: 'solving', done: 0, total: 0, secondsLeft: null };

  function assistantName(modelUsed: string): string {
    const a = aiKeys.active;
    if (a?.service) return `${t('ai.source.stabileo')} · ${modelName(a.model ?? modelUsed)}`;
    return a ? `${PROVIDER_ACCOUNT[a.provider]} · ${modelUsed}` : modelUsed;
  }

  async function noteTrust(msg: ChatMessage, meta: { modelUsed: string; latencyMs: number; inputTokens: number; outputTokens: number }, balanceBefore: number | null) {
    const seconds = (meta.latencyMs / 1000).toLocaleString(i18n.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
    chat.messages.push({ ...m, findings: [...draftFindings(!!m.building), ...designDraftFindings(m.building)], turn: chat.history.length - 1, call: toolCallOf(m.rawAiResponse), ...drawnOver() });
    chat.pendingIndex = chat.messages.length - 1;
    if (meta) void noteTrust(chat.messages[chat.pendingIndex]!, meta, balanceBefore);
  }

  /** What the draft just put on the canvas does to the model that was there, and what it was asked as. */
  function drawnOver(effect = drawing?.effect ?? 'replaces'): Partial<ChatMessage> {
    const before = chat.beforeDraft;
    const after = before ? ($state.snapshot(modelStore.snapshot()) as unknown as Record<string, unknown>) : null;
    const f = before && after ? footprintOf(before, after) : null;
    const asked = effect === 'edits' && drawing?.asked && (drawing.asked.elements.length || drawing.asked.nodes.length) ? drawing.asked : null;
    return {
      ...(f ? { footprint: { ...f, whole: effect === 'replaces' && f.same * 2 < f.same + f.changed + f.removed } } : {}),
      ...(asked && before && after ? { asked, beyond: beyondSelection(before, after, asked) } : {}),
      ...(drawing?.intent ? { intent: drawing.intent } : {}), ...(drawing?.from ? { [drawing.from]: true } : {}),
    };
  }
  const keepBefore = (from?: Record<string, unknown>) => { chat.beforeDraft = from ?? (now.hasModel ? ($state.snapshot(modelStore.snapshot()) as unknown as Record<string, unknown>) : null); };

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
      { role: 'assistant', content: call ? draftTurn(resp.message || '', call, [], resp.changeSummary ?? '') : resp.message || resp.rawAiResponse || '' },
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
    void handleBuildSend({ text: shown, prompt: askAnswerPrompt(ask, answer), keepReading: true, ...(chat.repair ? { repair: true } : {}), ...(msg.intent ? { intent: msg.intent } : {}) });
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

  /** The canvas as it is becomes what the tab had accepted, unless a draft already waits on it. */
  function holdAccepted() {
    if (!chat.pendingDraft || !chat.accepted) chat.accepted = canvas() as unknown as ModelSnapshot;
  }

  /** Takes the draft off the canvas, back to the model the tab had accepted; true when changes made to it by hand went with it. One undo is not enough then: it would take back the last change and leave the draft. */
  function takeDraftOff(): boolean {
    const accepted = chat.accepted;
    if (!accepted || historyStore.lastStep === chat.draftStep) { historyStore.undo(); return false; }
    historyStore.pushState();
    resultsStore.clear();
    modelStore.restore(accepted);
    return true;
  }

  function showAsked(target: Exclude<Target, { kind: 'selfWeight' }>) {
    if (target.kind === 'node') uiStore.selectNode(target.id);
    else if (target.kind === 'element') uiStore.selectElement(target.id);
    else if (target.kind === 'load') uiStore.selectLoad(target.id);
    else uiStore.selectSupport(target.id);
  }

  if (__PUBLIC_FEATURES__.aiRequestCheck) {
    $effect(() => {
      const at = chat.messages[chat.pendingIndex];
      if (!at?.requestCheck) return;
      if (historyStore.lastStep !== chat.draftStep || !requestCheckStands(at.requestCheck)) untrack(() => { at.requestCheck = null; });
    });
  }

  function replacePending(prev: ChatMessage) {
    finishReplay();
    drawnOn = canvas();
    if (takeDraftOff()) chat.messages.push({ role: 'system', tone: 'info', text: t('ai.draft.handChangesGone') });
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
    drawnOn ??= canvas();
    holdAccepted();
    const before = historyStore.lastStep;
    chat.selfWeightBeforeDraft ??= { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
    noteRefused([]);
    try {
      place();
    } catch (err) {
      if (historyStore.lastStep !== before) historyStore.undo();
      restoreSelfWeight();
      drawnOn = null;
      throw err;
    }
    chat.draftStep = historyStore.lastStep;
    chat.selfWeightAsDrafted = uiStore.selfWeightMark;
    resultsStore.clear();
    const draft = canvas();
    revealDraft(draft, false);
    return draft;
  }

  function handleRedraft(index: number, edits: Partial<Record<EditableField, number>>) {
    const msg = chat.messages[index];
    if (!(msg?.building || msg?.generated) || !chat.pendingDraft || index !== chat.pendingIndex) return;
    finishReplay();
    drawnOn = canvas();
    if (takeDraftOff()) chat.messages.push({ role: 'system', tone: 'info', text: t('ai.draft.handChangesGone') });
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
    Object.assign(msg, drawnOver('replaces'));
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
  const canvas = () => $state.snapshot(modelStore.snapshot()) as unknown as Record<string, unknown>;
  /** What was on the canvas until the draft being placed, the draft it corrects included. */
  let drawnOn: Record<string, unknown> | null = null;
  /** Only what the draft adds or changes goes up; the view stays where it is when that fits in what it frames. */
  function revealDraft(draft: Record<string, unknown>, edits: boolean) {
    const part = replayPart(drawnOn, draft, edits);
    const within = !!part && extentOf(nodesOf(drawnOn!)) === extentOf(nodesOf(draft));
    drawnOn = null;
    quietDraftView();
    if (!within) frameModel();
    if (buildReplay.live) void playReplay({ only: part });
  }
  const nodesOf = (s: Record<string, unknown>) => (s.nodes as Array<[number, { x: number; y: number; z?: number }]>).map(([, n]) => n);

  /** To the end of the conversation, or to the start of its last message when that one is taller than the panel. */
  function scrollChatToBottom() { chat.said = untrack(() => chat.said) + 1; }
  const END_PX = 60;
  let below = $state(false);
  /** The person scrolled away from the end: what comes in does not pull them back until they return or write. */
  let byHand = false;
  function readPlace() {
    if (!chatContainer) return;
    below = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight > END_PX;
    if (!below) byHand = false;
  }
  const heldByHand = () => { byHand = true; };
  $effect(() => {
    const box = chatContainer;
    if (!box) return;
    box.addEventListener('scroll', readPlace, { passive: true });
    box.addEventListener('wheel', heldByHand, { passive: true });
    box.addEventListener('touchmove', heldByHand, { passive: true });
    window.addEventListener('keydown', stopOnEscape);
    window.addEventListener('pointerdown', pressed, true);
    return () => {
      box.removeEventListener('scroll', readPlace);
      box.removeEventListener('wheel', heldByHand);
      box.removeEventListener('touchmove', heldByHand);
      window.removeEventListener('keydown', stopOnEscape);
      window.removeEventListener('pointerdown', pressed, true);
    };
  });
  function toEnd() {
    byHand = false;
    chatContainer?.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
  }
  $effect(() => {
    void chat.said;
    if (!chatContainer) return;
    const timer = setTimeout(() => {
      if (!chatContainer) return;
      if (byHand) { readPlace(); return; }
      const last = [...chatContainer.querySelectorAll('.chat-msg')].at(-1);
      const start = last ? last.getBoundingClientRect().top - chatContainer.getBoundingClientRect().top + chatContainer.scrollTop - 8 : 0;
      chatContainer.scrollTop = Math.min(chatContainer.scrollHeight, start);
      readPlace();
    }, 50);
    return () => clearTimeout(timer);
  });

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
    again: Asked,
    operation: ReturnType<typeof spendOperation>,
    kept: KeptIntent | undefined,
    signal: AbortSignal,
    run: (spend: SpendRun | null) => Promise<BuildModelResponse>,
  ): Promise<BuildModelResponse | null> {
    const key = kept?.key ?? panelIntents.newKey();
    const spend = await aiTabs.ask(chat, async () => guarded({
      control: await spendControlState(),
      ...operation,
      key,
      resume: !!kept?.mayHold,
      signal,
      confirm: (estimate) => spendPrompt.ask(estimate, chat.tabId, signal),
      run,
    }));
    if (chat.shown) clearLivePreview();
    aiTabs.announce(chat);
    if (spend.status !== 'ran' && spend.status !== 'disabled') {
      const stopped = notRunMessage(spend);
      const keep = KEEP_INTENT.has(spend.status);
      if (keep) panelIntents.keep({ again, key, tabId: chat.tabId, accountId: authStore.account?.id ?? null, mayHold: !!kept?.mayHold || mayHold(spend) });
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

  const metaOf = (resp: BuildModelResponse) => (resp.meta ? { modelUsed: resp.meta.modelUsed, latencyMs: resp.meta.latencyMs, tokens: resp.meta.inputTokens + resp.meta.outputTokens } : undefined);

  /**
   * Sends what the person typed. With a draft pending it is a correction to that draft: the draft stays
   * until a corrected one comes back, and a plain answer (a question asked about it) leaves it as it is.
   */
  async function handleBuildSend(opts: Asked = {}, kept?: KeptIntent) {
    if (chat.buildLoading || now.modelBusy || refusedByOtherTab()) return;
    const images = opts.images ?? [];
    const text = (opts.text ?? '').trim() || (images.length > 0 ? t('ai.attach.defaultPrompt') : '');
    if (!text) return;
    if (!kept) panelIntents.drop();
    chat.planFiles = [];
    chat.buildError = null;
    chat.staleAsk = false;
    const asksOfDraft = opts.intent === 'ask' && !!chat.pendingDraft;
    const correcting = chat.pendingDraft && !asksOfDraft ? chat.messages[chat.pendingIndex] : undefined;
    if (!opts.repair && !opts.appTurn && !correcting && !asksOfDraft) chat.repair = null;
    if (!correcting && !asksOfDraft) {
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
    if (!asksOfDraft) chat.lastDescription = request;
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
    escapeStops = true;
    startStream();
    const ac = new AbortController();
    chat.abortController = ac;
    let sent = '', next: string | null = null, landed = false;
    const talk = chat.id;
    const visit = __PUBLIC_FEATURES__.aiRequestCheck ? chat.visit : 0;

    try {
      const mode = now.is3DMode ? '3d' : '2d';
      // A building is corrected from its parameters, which the AI has; the drafted model would only crowd it out.
      const parametric = !!(correcting?.building || correcting?.generated);
      const withModel = now.hasModel && !parametric;
      const selection = withModel && !opts.on ? selectionContext() : null;
      const asked = selection ? { elements: [...uiStore.selectedElements].filter((id) => modelStore.elements.has(id)), nodes: [...uiStore.selectedNodes].filter((id) => modelStore.nodes.has(id)) } : null;
      const digest = withModel && now.hasResults && !opts.on && !opts.checks?.length ? modelDigest(null) : '';
      const mine = digest && !opts.appTurn ? chat.messages.findLast((m) => m.role === 'user') : undefined;
      const read = mine ? viewedResults() : null;
      if (mine && read) mine.read = read;
      const base = opts.on?.snapshot ?? ($state.snapshot(modelStore.snapshot()) as unknown as Record<string, unknown>);
      const ctx = withModel ? { ...(opts.on?.context ?? buildModelContext(modelStore)), ...(selection ? { selection } : {}), ...(digest ? { resultsDigest: digest } : {}) } : undefined;
      const currentSnap = withModel ? compactSnapshotForAi(base) : undefined;
      const contexts = images.map((i) => i.context).filter((c): c is string => !!c);
      // A confirmed reading goes with the request it came with, its answers and its corrections only.
      if (images.length || (!correcting && !opts.keepReading)) chat.reading = null;
      const said = opts.prompt ?? (contexts.length ? `${text}\n\n${contexts.join('\n\n')}` : text);
      const fixing = !correcting && (!!opts.checks?.length || !!opts.solver || !!opts.repair);
      const asGenerated = fixing && chat.generatedAs !== null && (opts.on?.print ?? designFingerprint()) === chat.generatedAs;
      const intent = opts.intent ?? (correcting ? correcting.intent : fixing && !asGenerated ? 'modify' : undefined);
      sent = correcting ? correctionPrompt(said, parametric, opts.checks)
        : !opts.checks?.length ? said
        : opts.smaller ? smallerPrompt(said, opts.checks)
        : reviewPrompt(said, opts.checks, opts.digest, asGenerated);
      const open = !intent && !correcting && !fixing && !opts.prompt && !opts.appTurn;
      const { messages: history, cut } = sentHistory(chat.history);
      if (cut > 0 && !chat.cutTold) {
        chat.cutTold = true;
        chat.messages.push({ role: 'system', tone: 'info', text: tp('ai.history.cut', { n: cut }) });
      }
      const { epoch } = chat.mark, on = modelKey(chat), print = designFingerprint();
      streamEpoch = epoch;
      const resp = await paid({ ...opts, text, ...(images.length ? { images } : {}), keepReading: true }, spendOperation(images.length, withModel, intent), kept, ac.signal, (spend) => buildModel(sent, i18n.locale, mode, ctx, currentSnap, history.length > 0 ? history : undefined, opts.solver ? $state.snapshot(chat.lastSolverDiagnostics) : undefined, ac.signal, {
        images, pro: now.inPro, onProgress: onStreamProgress, ...(opts.on ? {} : { commands: commandDocs() }), ...(intent ? { intent } : {}),
        ...(open && chat.scope === null ? { mayAskScope: true } : {}), ...(open && chat.scope && chat.scope !== 'rebuild' ? { keepsScope: chat.scope } : {}), ...(opts.on ? { detached: true } : {}),
        ...(spend ? { spend } : {}),
      }));
      if (!resp || chat.id !== talk) return;

      chat.messages = chat.messages.filter(m => !m.isBuilding);
      if (projectChanged(epoch)) return;
      rememberExchange(sent, images, resp);
      recordResponse(resp);
      const answer = { rawAiResponse: resp.rawAiResponse, meta: metaOf(resp) };

      if (resp.app) {
        chat.messages.push({ role: 'ai', text: resp.message || t('ai.app.running'), ...answer });
        scrollChatToBottom();
        next = await runAppTurn(chat, resp.app, appHost, opts.appTurn ?? 0, ac.signal);
        landed = true;
        scrollChatToBottom();
        return;
      }

      if (resp.scope) {
        chat.messages.push({ role: 'ai', text: t('ai.scope.intro'), scope: { spec: resp.scope, request: text, chosen: null }, ...answer });
        scrollChatToBottom();
        return;
      }

      if (resp.ask) {
        chat.messages.push({ role: 'ai', text: resp.message || t('ai.ask.intro'), ask: resp.ask, ...(intent ? { intent } : {}), ...answer });
        scrollChatToBottom();
        return;
      }

      if (correcting && (resp.brief || resp.system || resp.compare || resp.building || resp.generated || resp.bridge)) replacePending(correcting);
      const effect = resp.effect ?? 'replaces';
      // Only a new model asked in this turn, on the tab that stayed on screen and the canvas as it was: an answer that waited for the tab is not compared.
      const comparesRequest = __PUBLIC_FEATURES__.aiRequestCheck
        ? !correcting && !fixing && !opts.prompt && !opts.appTurn && !opts.on && !images.length && !withModel && !now.inPro && effect !== 'edits' && chat.visit === visit && modelKey(chat) === on
        : false;
      const from = opts.on ? 'fromReviewed' : effect === 'edits' && modelKey(chat) !== on && designFingerprint() !== print ? 'fromAsked' : undefined;
      if (!chat.pendingDraft && (correcting ? chat.beforeDraft === null : true)) keepBefore(from && base);
      drawing = { effect, ...(intent ? { intent } : {}), ...(from ? { from } : {}), ...(asked ? { asked } : {}) };

      if (__PUBLIC_FEATURES__.aiKnowledge && resp.brief) {
        const brief = $state.snapshot(resp.brief) as KnowledgeBrief;
        const basis = steelBasis();
        if (!basis) {
          chat.messages.push({ role: 'system', tone: 'info', text: t('knowledge.basis.none') });
          draftAlternative(plainAlternative(brief), { request }, 'The project has no basis code to combine loads by, so no option can be sized: the app built your brief with its generator, without loads');
          return;
        }
        chat.messages.push({
          role: 'ai', text: resp.message || t('knowledge.intro'), request, turn: chat.history.length - 1,
          knowledge: { brief, knowledge: knowledgeFor(brief, basis, now.inPro), chosen: null }, ...answer,
        });
        scrollChatToBottom();
        return;
      }
      if (__PUBLIC_FEATURES__.aiKnowledge && resp.system) {
        const spec = $state.snapshot(resp.system) as SystemSpec;
        const draft = placeDraft(() => { applySystemSpec(spec); });
        chat.pendingDraft = draft;
        pushDraftMessage({ role: 'ai', text: resp.message, changeSummary: resp.changeSummary, draft, request, ...answer }, resp.meta, balanceBefore);
        scrollChatToBottom();
        return;
      }
      if (resp.compare) {
        chat.messages.push({ role: 'ai', text: resp.message || t('compare.intro'), comparison: 'running', ...answer });
        scrollChatToBottom();
        void compareInto(chat.messages.length - 1, $state.snapshot(resp.compare) as CompareSpec);
        return;
      }

      if (resp.building) {
        showBuildingDraft(resp, request, balanceBefore, correcting);
        return;
      }
      if (resp.generated) {
        showGeneratedDraft(resp, request, balanceBefore, correcting);
        return;
      }
      if (resp.bridge) {
        showBridgeDraft(resp, request, balanceBefore);
        return;
      }

      const snap = resp.snapshot;
      if (resp.scopeRefusal || !hasStructure(snap)) {
        chat.messages.push({ role: 'ai', text: resp.message || t(opts.solver || opts.repair ? 'ai.couldNotFix' : 'ai.tryDescribing'), ...answer });
        landed = true;
        scrollChatToBottom();
        return;
      }

      const errors = snapshotErrors(snap);
      if (errors.length) {
        chat.messages.push({ role: 'ai', text: resp.message || t('ai.generatedHasIssues'), ...answer });
        noteDraft({ role: 'ai', text: '', turn: chat.history.length - 1 }, `The app could not use it: ${errors.join('; ')}`);
        chat.messages.push({ role: 'system', tone: 'error', text: t('ai.validationFailed'), detail: errors.join('\n'), ...retryOf(opts, text, images, correcting) });
        landed = true;
        scrollChatToBottom();
        return;
      }

      // Normalize typed end releases (drops any extra keys the AI slipped
      // into a well-shaped releaseI/releaseJ) before the draft touches the store.
      const normalizedSnap = normalizeSnapshotReleases(snap);

      if (correcting) replacePending(correcting);
      holdAccepted();
      historyStore.pushState();
      fastRebuild(normalizedSnap as unknown as ModelSnapshot, effect === 'edits');
      chat.draftStep = historyStore.lastStep;
      chat.pendingDraft = normalizedSnap;
      const newPlaneModel = !now.is3DMode && effect === 'replaces';
      const weightTold = newPlaneModel ? selfWeightTold(toolCallOf(resp.rawAiResponse)) : null;
      takeSelfWeight(chat, weightTold);

      pushDraftMessage({
        role: 'ai',
        text: resp.message,
        changeSummary: resp.changeSummary,
        draft: normalizedSnap,
        request,
        assumptions: snapshotAssumptions(normalizedSnap, opts.solver ? '' : request, resp.effect === 'edits' ? chat.beforeDraft : null),
        ...answer,
        ...(__PUBLIC_FEATURES__.aiRequestCheck && comparesRequest ? { requestCheck: requestCheckOfDraft(text, toolCallOf(resp.rawAiResponse)) } : {}),
      }, resp.meta, balanceBefore);
      if (newPlaneModel) saySelfWeight(chat.messages[chat.pendingIndex]!, weightTold);
      scrollChatToBottom();
    } catch (e: any) {
      chat.messages = chat.messages.filter(m => !m.isBuilding);
      if (chat.id !== talk) return;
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
        chat.messages.push({ role: 'system', tone: 'info', text: t('ai.requestCancelled'), ...retryOf(opts, text, images, correcting) });
      } else {
        landed = true;
        const msg = e.message || t('ai.buildFailed');
        const friendly = msg.includes('Could not generate')
          ? t('ai.canBuild')
          : e.name === 'AiActionError' ? `${t('ai.validationFailed')} ${msg}` : msg;
        if (e.name === 'AiServiceError' && e.status === 409) chat.messages.push({ role: 'system', tone: 'warning', text: msg, release: 'offered' });
        else chat.messages.push({ role: 'system', tone: 'error', text: friendly, ...retryOf(opts, text, images, correcting) });
      }
      aiTabs.announce(chat);
      scrollChatToBottom();
    } finally {
      if (chat.shown) clearLivePreview();
      chat.buildLoading = false;
      chat.abortController = null;
      drawing = null;
      if (next !== null && !ac.signal.aborted) void handleBuildSend({ text, prompt: next, appTurn: (opts.appTurn ?? 0) + 1, ...(opts.repair ? { repair: true } : {}) });
      else if (landed && opts.repair && !ac.signal.aborted && !chat.pendingDraft) void flow.carryOn();
    }
  }

  /** What the answer being placed does to the model, and what was asked of it. */
  let drawing: { effect: ToolEffect; intent?: AiIntent; from?: 'fromReviewed' | 'fromAsked'; asked?: { elements: number[]; nodes: number[] } } | null = null;

  /** The request again as it was, on a message that says it failed; none for a correction whose draft is gone, nor for a step of the app's own. */
  function retryOf(opts: Asked, text: string, images: AiImage[], correcting: ChatMessage | undefined): Pick<ChatMessage, 'retry'> {
    if (opts.appTurn || (correcting && !chat.pendingDraft)) return {};
    return { retry: { ...opts, text, ...(images.length ? { images } : {}) } };
  }

  /** Sends again, under its own key, the request spending control left unsettled. */
  function retryKept() {
    const kept = panelIntents.kept;
    if (kept) void handleBuildSend($state.snapshot(kept.again) as Asked, kept);
  }

  /** Sends a failed request again, in the place of the one that failed. */
  function retry(index: number) {
    const asked = chat.messages[index]?.retry;
    if (!asked || chat.buildLoading || now.modelBusy || refusedByOtherTab()) return;
    const again = $state.snapshot(asked) as Asked;
    const mine = chat.messages.slice(0, index).findLastIndex((m) => m.role === 'user');
    const first = mine >= 0 && chat.messages[mine]!.text === again.text ? mine : index;
    const pending = chat.pendingIndex >= 0 ? chat.messages[chat.pendingIndex] : undefined;
    chat.messages = chat.messages.filter((m, k) => k < first || k > index || m === pending);
    chat.pendingIndex = pending ? chat.messages.indexOf(pending) : -1;
    void handleBuildSend(again);
  }

  /** The person's own words back in the composer, to send them changed. */
  function editMessage(index: number) {
    const msg = chat.messages[index];
    if (!msg || msg.role !== 'user') return;
    chat.input = msg.text;
    if (msg.images?.length) tray.items = $state.snapshot(msg.images) as AiImage[];
    composer?.focus();
  }

  function chooseScope(index: number, chosen: Scope) {
    const scope = chat.messages[index]?.scope;
    if (!scope || scope.chosen || chat.buildLoading || chat.pendingDraft || now.modelBusy || refusedByOtherTab()) return;
    scope.chosen = chosen;
    if (scope.repair) { void flow.repair(chosen, scope.repair.onReviewed); return; }
    if (chosen !== 'rebuild') chat.scope = chosen;
    const { spec, request } = $state.snapshot(scope);
    void handleBuildSend({ text: t(`ai.scope.${chosen}`), prompt: scopeAnswerPrompt(request, spec, chosen), intent: chosen === 'rebuild' ? 'build' : 'modify' });
  }

  /** The draft reaches past what was selected when it was asked for: it is left, and asked again of the selection alone. */
  function onlySelection() {
    const msg = chat.messages[chat.pendingIndex];
    if (!msg?.asked || !reachesBeyond(msg.beyond) || chat.applying || chat.buildLoading) return;
    const text = msg.request ?? chat.lastDescription;
    const asked = $state.snapshot(msg.asked);
    handleCancel();
    uiStore.setSelection(new Set(asked.nodes), new Set(asked.elements));
    void handleBuildSend({ text, prompt: onlySelectionPrompt(text, asked), intent: 'modify' });
  }

  /** The draft takes the place of the whole model: it is left, and only what was asked is changed. */
  function onlyAsked() {
    const msg = chat.messages[chat.pendingIndex];
    if (!msg?.footprint?.whole || chat.applying || chat.buildLoading) return;
    const text = msg.request ?? chat.lastDescription;
    handleCancel();
    chat.scope = 'modify';
    void handleBuildSend({ text, intent: 'modify' });
  }

  function step(id: StepId) {
    if (id === 'review' || id === 'review-again') void flow.review();
    else if (id === 'fix') flow.fix();
    else if (id === 'lighten') void flow.steel('lighten');
    else if (id === 'shrink') void flow.shrink();
    else if (!refusedByOtherTab()) void handleBuildSend({ text: t('ai.fixRequest'), prompt: 'Fix what the solver reports in this model.', solver: true });
  }

  const solverIssues = $derived(chat.lastSolverDiagnostics.length > 0 && chat.solverOn === modelKey(chat) ? chat.lastSolverDiagnostics.length : 0);
  const steps = $derived(chat.messages.length === 0 ? [] : nextSteps({ hasModel: now.hasModel, busy: chat.busy || chat.staleAsk || asked, solverIssues, applied: chat.toReview, review: flow.facts() }));
  /** What the checks found in the draft that waits, beside those only to know of. */
  const draftToFix = $derived(chat.pendingDraft ? (chat.messages[chat.pendingIndex]?.findings ?? []).filter((f) => f.severity !== 'info') : []);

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
    if (!chat.pendingDraft) void flow.carryOn();
  }

  async function applyDraft() {
    finishReplay();
    // A draft changed by hand carries what its tool was never told: the load check would read that as a difference.
    const asDraftedByTheTool = historyStore.lastStep === chat.draftStep;
    const pendingAt = chat.pendingIndex;
    const drafted = chat.messages[pendingAt];
    if (drafted?.draft) {
      const changedPart = !drafted.building && !drafted.generated && !!drafted.footprint && !drafted.footprint.whole;
      modelStore.model.provenance = aiProvenance({
        assistant: assistantName(drafted.meta?.modelUsed ?? ''),
        request: drafted.request ?? chat.lastDescription,
        assumptions: $state.snapshot(drafted.assumptions ?? []) as Assumption[],
        ...(drafted.building ? { params: $state.snapshot(drafted.building) as unknown as Record<string, unknown> } : {}),
        ...(drafted.generated ? { params: $state.snapshot(drafted.generated) as unknown as Record<string, unknown>, extraLines: (drafted.generatorAssumptions ?? []).map((k) => t(k)) } : {}),
        atIso: new Date().toISOString(),
      }, changedPart ? (chat.beforeDraft?.provenance as ModelProvenance | undefined) : null);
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
    tieSelfWeight(chat);
    chat.selfWeightBeforeDraft = null;
    restoreDraftView();
    chat.pendingDraft = null;
    if (extentOf(modelStore.nodes.values()) !== extent) frameModel();
    chat.handoffBase = { snapshot: asDrafted, step: historyStore.lastStep };
    chat.beforeDraft = null;
    chat.accepted = null;
    chat.draftStep = null;
    // The solve above saved while the draft still waited, so it wrote the model accepted before it.
    void requestAutosave('solve');
    chat.toReview = true;
    chat.generatedAs = drafted?.building || drafted?.generated ? designFingerprint() : null;

    const is3D = now.is3DMode;
    // Only this solve's results: one superseded by a changed model answers so, and the results on screen are not this draft's.
    const results = solved?.ok ? (is3D ? resultsStore.results3D : resultsStore.results) : null;
    const solvedError = solved && !solved.ok ? solved.error : uiStore.liveCalcError;
    const told = results && !is3D && asDraftedByTheTool ? interpretedLoad(drafted?.call) : null;
    const load = told ? checkedLoad(told, solvedLoad()) : null;
    const stated = __PUBLIC_FEATURES__.aiRequestCheck ? (asDraftedByTheTool && requestCheckStands(drafted?.requestCheck) ? drafted.requestCheck : null) : null;
    const outcome = appliedOutcome({ solvedError: solvedError ?? null, results: !!results, solver: (results as any)?.solverDiagnostics ?? [], findings: drafted?.building || drafted?.generated ? draftFindings(!!drafted.building) : [], ...(__PUBLIC_FEATURES__.aiRequestCheck ? { requestDiffers: !!stated?.differs } : {}), awaitsPerson: !is3D && uiStore.analysisPlane2D === undefined && solvedError === t('svc.savedPlaneRequired'), loadDiffers: !!load && !load.agrees });
    chat.lastSolverDiagnostics = outcome.diagnostics;
    chat.solverOn = modelKey(chat);
    if (results && uiStore.isMobile) solveProgress.dismiss();

    chat.messages.push({
      role: 'system',
      tone: outcome.tone,
      text: tp(outcome.key, { n: outcome.n }),
      ...(!results && (solved && !solved.ok ? solved.error : uiStore.liveCalcError) ? { detail: solved && !solved.ok ? solved.error : uiStore.liveCalcError! }
        : drafted?.draft ? { detail: t('ai.prov.appliedNote') } : {}),
    });
    if (__PUBLIC_FEATURES__.aiRequestCheck) {
      chat.messages.push(...appliedLine(stated));
    }
    if (load) chat.messages.push({ role: 'system', tone: load.agrees ? 'info' : 'warning', text: load.text, check: 'load' });
    scrollChatToBottom();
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
      chat.toReview = true;
      scrollChatToBottom();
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
    if (!chat.pendingDraft) keepBefore();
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
      draftAlternative(c === 'use' ? known.alternatives[optionToUse(known.alternatives, brief.objective).index]! : plainAlternative(brief), msg, `The person chose "${c}" on your brief`);
      return;
    }
    const alts = c === 'compare' ? known.alternatives : optimizeAlternatives(brief, known);
    chat.messages.push({ role: 'ai', text: t(c === 'compare' ? 'knowledge.comparing' : 'knowledge.optimizing'), comparison: 'running', hypotheses: [...unmodelledLines(brief, known), ...(alts.some((a) => a.spec.tubeJoints) ? [t('knowledge.tubeJoints')] : [])] });
    const at = chat.messages.length - 1;
    scrollChatToBottom();
    await compareInto(at, asCompareSpec(alts, brief.deflection));
    const row = chat.messages[at];
    const results = row?.compareId === undefined ? undefined : comparedModels.get(row.compareId);
    if (!row || !results?.length) return;
    const ranked = rankResults(results, brief.objective, known.unmodelled);
    row.recommended = ranked[0]!.sound ? ranked[0]!.index : -1;
    row.rankedBy = brief.objective;
    row.unmodelled = known.unmodelled;
    row.turn = msg.turn;
    noteDraft(msg, rankedDigest(alts, results, ranked, brief.objective, null, known.unmodelled));
  }

  /** A comparison already computed, ranked by another objective: nothing is built, solved or sent to the AI. */
  function rankAgain(index: number, objective: Objective) {
    const row = chat.messages[index];
    if (!row || !Array.isArray(row.comparison)) return;
    const best = rankRows(row.comparison, objective, row.unmodelled)[0];
    row.recommended = best?.sound ? best.index : -1;
    row.rankedBy = objective;
    const entry = row.turn === undefined ? undefined : chat.history[row.turn];
    if (entry && best) chat.history[row.turn!] = { ...entry, content: withRanking(entry.content, `${objective}: ${row.comparison[best.index]!.label}${best.sound ? '' : ', not verified'}`) };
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
    chat.repair = null;
    settleDraft(chat.messages[chat.pendingIndex], 'discarded');
    aiTelemetry.discarded();
    finishReplay();
    const edited = takeDraftOff();
    restoreSelfWeight();
    restoreDraftView();
    frameModel();
    chat.pendingDraft = null;
    chat.pendingIndex = -1;
    chat.beforeDraft = null;
    chat.accepted = null;
    chat.draftStep = null;
    chat.messages.push({
      role: 'system',
      tone: 'info',
      text: t('ai.draftDiscarded'),
      ...(edited ? { detail: t('ai.draft.handChangesGone') } : {}),
    });
    scrollChatToBottom();
  }

  function dropLeftDraft() {
    if (!chat.draftLeft || !chat.shown) return;
    chat.draftLeft = false;
    finishReplay();
    const edited = takeDraftOff();
    restoreSelfWeight();
    restoreDraftView();
    frameModel();
    chat.pendingDraft = null;
    chat.beforeDraft = null;
    chat.accepted = null;
    chat.draftStep = null;
    chat.messages.push({ role: 'system', tone: 'info', text: t('ai.draft.leftWithAccount'), ...(edited ? { detail: t('ai.draft.handChangesGone') } : {}) });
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

  function fastRebuild(snapshot: ModelSnapshot, edits: boolean) {
    // Switch analysis mode if snapshot specifies it
    const snapshotMode = (snapshot as any).analysisMode;
    const snapshotIs3D = is3DWorkspace(snapshotMode);
    if (snapshotIs3D && !now.is3DMode) {
      uiStore.analysisMode = uiStore.appMode === 'pro' ? 'pro' : '3d';
    } else if (snapshotMode === '2d' && now.is3DMode) {
      uiStore.analysisMode = '2d';
    }

    tabManager.dropRestoredSolve();
    drawnOn ??= canvas();
    // Clear results and restore model atomically (preserves materialId/sectionId on elements)
    resultsStore.clear();
    try { modelStore.restore(snapshot); } catch (err) { drawnOn = null; throw err; }
    revealDraft(canvas(), edits);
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
  function send() {
    if (chat.buildLoading || now.modelBusy || tray.pending > 0) return;
    const what = composed(chat.input, chat.mode, !!chat.pendingDraft);
    byHand = false;
    if (what.do === 'mode') {
      chat.mode = what.mode;
      chat.input = '';
      return;
    }
    if (what.do !== 'review' && refusedByOtherTab()) return;
    if (what.do === 'review') {
      chat.input = '';
      if (!now.hasModel) { chat.messages.push({ role: 'user', text: what.text || t('ai.chip.review') }, { role: 'system', tone: 'info', text: t('ai.flow.nothingToReview') }); scrollChatToBottom(); return; }
      void flow.review({ words: what.text });
      return;
    }
    if (what.text.length > MAX_MESSAGE_LENGTH) {
      chat.buildError = tp('ai.msgTooLong', { max: MAX_MESSAGE_LENGTH });
      return;
    }
    if (!what.text && tray.items.length === 0) return;
    chat.input = '';
    void handleBuildSend({ text: what.text, images: tray.take(), ...(what.intent ? { intent: what.intent } : {}) });
  }

  // Sending leaves the focus on the page, and Escape there still stops what was sent, until the person presses on something outside the panel: from then on Escape on the page is the page's (a tool being drawn, the selection).
  let escapeStops = false;
  function pressed(e: PointerEvent) {
    escapeStops = !!chatContainer?.parentElement?.contains(e.target as Node);
  }

  /** Escape while something of the panel runs stops that and nothing else. */
  function stopOnEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const at = document.activeElement;
    const onPage = !at || at === document.body;
    // In another field or dialog it is theirs.
    if (onPage ? !escapeStops : !chatContainer?.parentElement?.contains(at)) return;
    if (chat.buildLoading) handleAbortBuild();
    else if (chat.runNow || chat.reviewing) flow.cancel();
    else return;
    e.preventDefault();
    e.stopPropagation();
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
      <AiChatHistory open={aiTabs.openIds()} owner={chat.owner} project={chat.project} onResume={(c) => void resumeChat(c)} onBack={() => (showChats = false)} />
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
      <div class="chat-messages" bind:this={chatContainer} role="log" aria-live="polite" aria-relevant="additions" data-testid="ai-chat-log">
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
              <div class="chat-status tone-{msg.tone ?? 'info'}" role={msg.tone === 'error' ? 'alert' : 'status'} data-testid={msg.check === 'load' ? 'ai-load-check' : __PUBLIC_FEATURES__.aiRequestCheck && msg.check === 'request' ? 'ai-request-applied' : 'ai-status'}>
                <span class="status-icon" aria-hidden="true">{msg.tone === 'success' ? '✓' : msg.tone === 'warning' || msg.tone === 'error' ? '!' : 'i'}</span>
                <span class="status-body">
                  <span class="chat-text">{msg.text}</span>
                  {#if msg.detail}<span class="status-detail">{msg.detail}</span>{/if}
                  {#if msg.check === 'load'}<details class="status-more" data-testid="ai-load-basis"><summary>{t('ai.load.how')}</summary>{t('ai.load.basis')}</details>{/if}
                  {#if msg.spendRetry && panelIntents.kept?.key === msg.spendRetry}
                    <button type="button" class="next-chip release-btn" disabled={chat.buildLoading} onclick={retryKept} data-testid="ai-spend-retry">{t('spend.retry')}</button>
                  {/if}
                  {#if __PUBLIC_FEATURES__.aiRequestCheck && msg.check === 'request'}<details class="status-more" data-testid="ai-request-applied-scope"><summary>{t('ai.req.scopeTitle')}</summary>{t('ai.req.scope')}</details>{/if}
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
              <CompareCard rows={msg.comparison} progress={msg.comparisonNow ?? ''} done={!chat.comparing || msg.recommended !== undefined} recommended={msg.recommended ?? -1} rankedBy={msg.rankedBy ?? 'weight'} taken={msg.taken ?? -1} hypotheses={msg.hypotheses ?? []} busy={now.modelBusy || !!chat.pendingDraft} onTake={(k) => takeCompared(i, k)} onRank={(o) => rankAgain(i, o)} />
            {/if}
            {#if msg.review}
              <SeniorReviewCard review={msg.review} changed={!!msg.reviewedOn && msg.reviewedOn !== reviewKey(chat)} onReadAi={msg.aiReview === undefined && msg.reviewId !== undefined && msg.reviewId === chat.reviewed?.id && !chat.busy ? () => void flow.readWithAi(msg) : undefined} />
            {/if}
            {#if msg.aiReview !== undefined}
              <AiReviewCard review={msg.aiReview} checks={msg.review && msg.review !== 'running' ? msg.review.items : []} error={msg.aiReviewError} busy={chat.busy} onRerun={() => void flow.readWithAi(msg)} />
            {/if}
            {#if msg.read}
              <AiReadFrom read={msg.read} />
            {/if}
            {#if __PUBLIC_FEATURES__.aiKnowledge && msg.knowledge}
              <KnowledgeCard brief={msg.knowledge.brief} knowledge={msg.knowledge.knowledge} chosen={msg.knowledge.chosen} busy={now.modelBusy || chat.buildLoading || !!chat.pendingDraft} estimate={(c) => knowledgeCost(i, c)} onChoose={(c) => chooseKnowledge(i, c)} />
            {/if}
            {#if msg.ask}
              <AiAskCard ask={msg.ask} answered={!!msg.answered} active={!msg.answered && !chat.buildLoading && i === lastAskIndex} onAnswer={(a) => answerAsk(i, a)} />
            {/if}
            {#if msg.scope}
              <AiScopeCard spec={msg.scope.spec} chosen={msg.scope.chosen} active={!msg.scope.chosen && !chat.busy && i === lastScopeIndex} repair={!!msg.scope.repair} kept={chat.scope !== null && !msg.scope.repair && i === lastScopeIndex} onChoose={(way) => chooseScope(i, way)} onAskAgain={() => (chat.scope = null)} />
            {/if}
            {#if msg.fromReviewed}<p class="starts-from" data-testid="ai-from-reviewed">{t('ai.flow.fromReviewed')}</p>
            {:else if msg.fromAsked}<p class="starts-from" data-testid="ai-from-asked">{t('ai.flow.fromAsked')}</p>{/if}
            {#if msg.footprint && msg.draft && (!msg.fate || msg.fate === 'applied')}
              <AiFootprint footprint={msg.footprint} beyond={msg.beyond} pending={i === chat.pendingIndex && !!chat.pendingDraft && !chat.buildLoading} onOnlyAsked={msg.intent === 'build' ? undefined : onlyAsked} onOnlySelection={onlySelection} />
            {/if}
            {#if __PUBLIC_FEATURES__.aiRequestCheck && msg.requestCheck && i === chat.pendingIndex && !!chat.pendingDraft && !chat.buildLoading}
              <AiRequestCheck check={msg.requestCheck} onShow={showAsked} />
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
              />
            {/if}
            {#if msg.fate && !msg.draft}
              <div class="chat-meta" data-testid="ai-saved-fate">{t(`ai.draft.fate.${msg.fate}`)}</div>
            {/if}
            {#if !msg.isBuilding && (msg.role !== 'system' || msg.retry)}
              <AiMessageTools {msg} busy={chat.busy && !chat.pendingDraft} onRetry={msg.retry ? () => retry(i) : undefined} onEdit={msg.role === 'user' ? () => editMessage(i) : undefined} />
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

      <AiBuildStatus waiting={chat.buildLoading} phase={chat.streamPhase} counts={chat.streamCounts} startedAt={chat.buildStartedAt} />
      <div class="composer-area">
        {#if below && chat.messages.length}
          <button type="button" class="to-end" onclick={toEnd} title={t('ai.msg.toEnd')} aria-label={t('ai.msg.toEnd')} data-testid="ai-to-end">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v9.5M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        {/if}
        <AiFlowBar
          {steps}
          now={chat.applying ? SOLVING : chat.runNow}
          working={chat.reviewing}
          keeps={chat.reviewing}
          stale={chat.staleAsk && !chat.busy}
          solved={now.hasResults}
          pending={chat.pendingDraft ? {
            applyDisabled: !now.aiEnabled || editingDraft || chat.buildLoading,
            beyond: reachesBeyond(chat.messages[chat.pendingIndex]?.beyond) && chat.messages[chat.pendingIndex]?.intent !== 'build',
            onOnlySelection: onlySelection,
            discardDisabled: chat.buildLoading,
            toFix: editingDraft ? 0 : draftToFix.reduce((n, f) => n + f.count, 0),
            onApply: () => void handleApply(),
            onDiscard: handleCancel,
            onFix: () => void handleBuildSend({ text: t('ai.check.askFixMessage'), checks: [...draftToFix, ...draftIssueLines()].map(findingLine) }),
          } : null}
          onStep={step}
          onContinue={() => flow.fixReviewed()}
          onReviewAgain={() => void flow.review()}
          onCancel={chat.applying ? undefined : () => flow.cancel()}
        />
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
          bind:this={composer}
          bind:value={chat.input}
          bind:mode={chat.mode}
          placeholder={chat.pendingDraft ? t('ai.draft.correctPlaceholder') : t('ai.composer.placeholder')}
          hint={uiStore.isMobile ? (chat.pendingDraft ? t('ai.draft.correctShort') : t('ai.composer.short')) : undefined}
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
    background: var(--st-danger-bg);
    border: 1px solid color-mix(in srgb, var(--st-danger) 40%, transparent);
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
  .status-more { color: var(--st-text-3); }
  .status-more summary { cursor: pointer; }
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

  .chat-meta {
    color: var(--st-text-3);
    font-size: 0.58rem;
    padding: 0 0.2rem;
  }


  .build-container.dragging { outline: 2px dashed var(--st-accent); outline-offset: -4px; }
  .chat-images { display: flex; flex-wrap: wrap; gap: 4px; max-width: 90%; justify-content: flex-end; }
  .chat-images img { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; border: 1px solid var(--st-surface-3); }
  .chat-empty-hint { margin: 0; font-size: 0.68rem; color: var(--st-text-3); text-align: center; max-width: 18rem; }

  .selection-chip { margin: 0 0 0.3rem; font-size: 0.64rem; color: var(--st-text-2); }

  .starts-from { margin: 0; font-size: 0.68rem; line-height: 1.45; color: var(--st-text-2); }
  .to-end { position: absolute; right: 14px; bottom: calc(100% + 10px); z-index: 5; width: 30px; height: 30px; display: grid; place-items: center; padding: 0; border-radius: 50%; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; box-shadow: 0 2px 8px color-mix(in srgb, var(--st-bg) 60%, transparent); }
  .to-end:hover { color: var(--st-text); background: var(--st-surface-3); }

  .composer-area {
    position: relative;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--st-hair);
  }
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
    .change-summary, .chat-meta, .selection-chip { font-size: 0.75rem; }
    .chat-empty { flex: none; margin: auto 0; padding: 4px 0; }
    .chat-empty-mark { display: none; }
    .chat-empty-title { font-size: 0.95rem; }
    .chat-empty-hint { font-size: 0.78rem; max-width: 22rem; }
    .chat-empty-chips { max-width: none; gap: 6px; margin-top: 6px; }
    .chat-chip { min-height: 44px; padding: 8px 12px; border-radius: 10px; font-size: 0.82rem; line-height: 1.35; }
    .composer-area { gap: 8px; padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)); }
    .to-end { width: 40px; height: 40px; }
    .starts-from { font-size: 0.78rem; }
    .next-chip { flex: none; min-height: 40px; padding: 6px 14px; border-radius: 20px; font-size: 0.82rem; }
    .plan-offer { margin: 0; padding: 4px 6px 4px 10px; font-size: 0.78rem; }
  }
</style>
