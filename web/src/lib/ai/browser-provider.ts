import type {
  BuildOptions,
  BuildModelResponse,
  ConversationMessage,
  ExplainDiagnosticResponse,
  InterpretResultsResponse,
  ModelContext,
  ReviewFinding,
  ReviewMeta,
  ReviewModelResponse,
  SolverDiagnosticMsg,
} from './client';
import { uiStore } from '../store';
import { accessToken, renewSession } from '../api/client';
import { aiService, serviceBaseUrl } from './service.svelte';
import { authStore } from '../store/auth.svelte';
import { axesStore } from '../axes/axes.svelte';
import { OPENROUTER_MODELS, type AiCredentials } from './keys.svelte';
import { t, tp } from '../i18n';
import { PLANE_PROTOCOL } from './capabilities/protocol';
import { projectAids, type ProjectAids } from './project-aids';
import { userUnitsSection } from './said-units';
import type { AppCommandDoc } from './capabilities/app-tool';
import { withReadableSites } from './capabilities/readable-sites';
import { is3DWorkspace } from '../utils/workspace';
import {
  AiActionError, AiToolCallError,
  buildConversation,
  buildPromptParts,
  userAxesSection,
  checkPromptSize,
  checkText,
  checkListLen,
  MAX_LIST_LEN,
  outcomeFromText,
  textAsksToRun,
  ofOtherDimension,
  outcomeFromToolCall,
  promptLabel,
  sanitizeLocale,
  toolDefinitions,
  toolEffect,
  toolsFor,
  refuseReplacing,
  KEEP_THE_MODEL,
  SCOPE_KEPT_NOTE,
  SCOPE_NOTE,
  validateBuildRequest,
  isSpaceProtocol,
  type AnalysisMode,
  type ToolOutcome,
} from './capabilities';
import {
  EXPLAIN_SCHEMA,
  INTERPRET_SCHEMA,
  REVIEW_SCHEMA,
  explainSystemPrompt,
  interpretSystemPrompt,
  reviewSystemPrompt,
} from './prompts';
import { failedCallTurn } from './conversation';
import { MODE_NOTE } from './modes';
import { AiInterruptedError, AiProviderError, AiServiceError, abortError, withoutKey, type LlmImage, type LlmProgress, type LlmProvider, type LlmRequest, type LlmResponse } from './providers/types';
import { systemWithoutRepeats, toolsWithoutRepeats } from './capabilities/say-once';

async function providerFor(creds: AiCredentials): Promise<LlmProvider> {
  if (creds.provider === 'anthropic') return (await import('./providers/anthropic')).anthropicProvider;
  const openai = await import('./providers/openai');
  if (creds.provider === 'openrouter') return openai.openrouterProvider(creds.model ?? OPENROUTER_MODELS[0]);
  return openai.openaiProvider;
}

async function complete(creds: AiCredentials, req: LlmRequest): Promise<LlmResponse> {
  const provider = await providerFor(creds);
  if (creds.service) return completeOnService(provider, creds, req);
  try {
    return await provider.complete(creds.apiKey, req);
  } catch (err) {
    throw withoutKey(err, creds.apiKey);
  }
}

const SERVICE_ERRORS: Record<number, string> = {
  401: 'ai.service.err.session',
  402: 'ai.service.err.balance',
  403: 'ai.service.err.off',
  409: 'ai.service.err.busy',
  429: 'ai.service.err.rate',
};

function serviceError(err: unknown, token: string): unknown {
  const clean = withoutKey(err, token);
  if (clean instanceof AiInterruptedError) return new AiServiceError(t('ai.service.err.interrupted'), clean.status);
  if (clean instanceof AiProviderError && clean.status !== undefined && SERVICE_ERRORS[clean.status]) {
    return new AiServiceError(t(SERVICE_ERRORS[clean.status]), clean.status);
  }
  return clean;
}

/** Waits before asking again while the service still holds the account's previous request: one cut off on the way frees it within seconds. */
export const SERVICE_BUSY_WAITS_MS = [3_000, 6_000, 12_000];

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    const stop = () => { clearTimeout(timer); reject(abortError()); };
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** Keeps many people whom one limit turned away from asking again in the same instant. */
const RESEND_SPREAD_MS = 1_500;

const signedInAs = () => authStore.account?.id ?? null;

class ServiceCall {
  private readonly url = serviceBaseUrl();
  private readonly account = signedInAs();
  private resent = false;

  constructor(private readonly provider: LlmProvider, private readonly req: LlmRequest) {}

  /** Another tab may have signed someone else in: this request is not theirs to send, nor to pay. */
  stillTheirs(): boolean {
    return signedInAs() === this.account;
  }

  /** Waits out the account's previous request, and once a limit of the service's that it says will pass. */
  async answer(token: string): Promise<LlmResponse> {
    const busy = [...SERVICE_BUSY_WAITS_MS];
    for (;;) {
      try {
        return await this.provider.complete(token, this.req, this.url, this.resent);
      } catch (err) {
        if (err instanceof AiInterruptedError && err.resendAfterMs !== null && !this.resent) {
          this.resent = true;
          this.req.onProgress?.({ phase: 'waiting' });
          await pause(err.resendAfterMs + Math.random() * RESEND_SPREAD_MS, this.req.signal);
          if (!this.stillTheirs()) throw err;
          this.req.onProgress?.({ phase: 'thinking' });
          continue;
        }
        const wait = err instanceof AiProviderError && err.status === 409 ? busy.shift() : undefined;
        if (wait === undefined) throw err;
        await pause(wait, this.req.signal);
      }
    }
  }
}

async function completeOnService(provider: LlmProvider, creds: AiCredentials, req: LlmRequest): Promise<LlmResponse> {
  const call = new ServiceCall(provider, req);
  let token = creds.apiKey;
  try {
    try {
      return await call.answer(token);
    } catch (err) {
      const expired = err instanceof AiProviderError && err.status === 401;
      if (!expired || (await renewSession()) !== 'ok' || !call.stillTheirs()) throw err;
      token = accessToken() ?? token;
      return await call.answer(token);
    }
  } catch (err) {
    throw serviceError(err, token);
  } finally {
    void aiService.refresh();
  }
}

function metaOf(resp: LlmResponse): ReviewMeta {
  return {
    modelUsed: resp.model,
    inputTokens: resp.inputTokens,
    outputTokens: resp.outputTokens,
    latencyMs: resp.latencyMs,
    requestId: resp.requestId,
  };
}

function stripFences(content: string): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed.replace(/^```(?:json)?/, '').replace(/```$/, '').trim();
}

export function parseJsonObject(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFences(text));
  } catch {
    throw new AiProviderError('badResponse');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AiProviderError('badResponse');
  return parsed as Record<string, unknown>;
}

function str(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  if (typeof v !== 'string') throw new AiProviderError('badResponse');
  return v;
}

function oneOf(obj: Record<string, unknown>, key: string, allowed: readonly string[]): string {
  const v = str(obj, key);
  if (!allowed.includes(v)) throw new AiProviderError('badResponse');
  return v;
}

const enumOf = (schema: Record<string, unknown>, ...path: string[]): string[] =>
  path.reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], schema) as string[];

function strList(obj: Record<string, unknown>, key: string, optional = false): string[] {
  const v = obj[key];
  if (v === undefined && optional) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new AiProviderError('badResponse');
  return v as string[];
}

function idList(obj: Record<string, unknown>, key: string): number[] {
  const v = obj[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((x) => Number.isInteger(x) && x >= 0)) throw new AiProviderError('badResponse');
  return v as number[];
}

export function parseReview(text: string): Omit<ReviewModelResponse, 'meta'> {
  const raw = parseJsonObject(text);
  if (!Array.isArray(raw.findings)) throw new AiProviderError('badResponse');
  const findings: ReviewFinding[] = raw.findings.map((f) => {
    if (!f || typeof f !== 'object') throw new AiProviderError('badResponse');
    const o = f as Record<string, unknown>;
    return {
      title: str(o, 'title'),
      severity: oneOf(o, 'severity', enumOf(REVIEW_SCHEMA, 'properties', 'findings', 'items', 'properties', 'severity', 'enum')),
      explanation: str(o, 'explanation'),
      relatedDiagnostics: strList(o, 'relatedDiagnostics', true),
      affectedIds: idList(o, 'affectedIds'),
      recommendation: str(o, 'recommendation'),
    };
  });
  return {
    findings,
    riskLevel: oneOf(raw, 'riskLevel', enumOf(REVIEW_SCHEMA, 'properties', 'riskLevel', 'enum')),
    reviewOrder: strList(raw, 'reviewOrder'),
    riskyAssumptions: strList(raw, 'riskyAssumptions'),
    summary: str(raw, 'summary'),
  };
}

export async function reviewModel(
  creds: AiCredentials,
  artifact: unknown,
  locale: string,
  context?: string,
  signal?: AbortSignal,
): Promise<ReviewModelResponse> {
  if (context !== undefined) checkText('context', context);
  const system = reviewSystemPrompt(sanitizeLocale(locale)) + userAxesSection(axesStore.frame, uiStore.analysisMode, 'The solver run artifact') + userUnitsSection(uiStore.unitSystem, 'The solver run artifact');
  const artifactJson = JSON.stringify(artifact, null, 2);
  const user = context !== undefined
    ? `## Solver Run Artifact\n\n\`\`\`json\n${artifactJson}\n\`\`\`\n\n## User Notes\n\n${context}`
    : `## Solver Run Artifact\n\n\`\`\`json\n${artifactJson}\n\`\`\``;
  checkPromptSize(system, user);
  const resp = await complete(creds, {
    system,
    messages: [{ role: 'user', content: user }],
    maxTokens: 16000,
    json: { name: 'model_review', schema: REVIEW_SCHEMA },
    ...(signal ? { signal } : {}),
  });
  return { ...parseReview(resp.text), meta: metaOf(resp) };
}

export async function explainDiagnostic(
  creds: AiCredentials,
  code: string,
  severity: string,
  message?: string,
  locale?: string,
): Promise<ExplainDiagnosticResponse> {
  if (message !== undefined) checkText('message', message);
  const system = explainSystemPrompt(sanitizeLocale(locale)) + userAxesSection(axesStore.frame, uiStore.analysisMode, 'The diagnostic') + userUnitsSection(uiStore.unitSystem, 'The diagnostic');
  let details = `Diagnostic code: ${promptLabel(code)}\nSeverity: ${promptLabel(severity)}`;
  if (message !== undefined) details += `\nMessage: ${message}`;
  const resp = await complete(creds, {
    system,
    messages: [{ role: 'user', content: details }],
    maxTokens: 8000,
    json: { name: 'diagnostic_explanation', schema: EXPLAIN_SCHEMA },
  });
  const raw = parseJsonObject(resp.text);
  return {
    title: str(raw, 'title'),
    explanation: str(raw, 'explanation'),
    cause: str(raw, 'cause'),
    fixSteps: strList(raw, 'fixSteps'),
    severityMeaning: str(raw, 'severityMeaning'),
    meta: metaOf(resp),
  };
}

export async function interpretResults(
  creds: AiCredentials,
  resultSummary: Record<string, unknown>,
  question: string,
  locale?: string,
  modelInfo?: { nElements?: number; nNodes?: number; maxSpan?: number; structureType?: string },
): Promise<InterpretResultsResponse> {
  checkText('question', question);
  const system = interpretSystemPrompt(sanitizeLocale(locale)) + userAxesSection(axesStore.frame, uiStore.analysisMode, 'The result summary') + userUnitsSection(uiStore.unitSystem, 'The result summary');
  let user = `## Result Summary\n\n\`\`\`json\n${JSON.stringify(resultSummary, null, 2)}\n\`\`\`\n\n## Question\n\n${question}`;
  if (modelInfo) {
    user += '\n\n## Model Info\n';
    if (modelInfo.nElements !== undefined) user += `- Elements: ${modelInfo.nElements}\n`;
    if (modelInfo.nNodes !== undefined) user += `- Nodes: ${modelInfo.nNodes}\n`;
    if (modelInfo.maxSpan !== undefined) user += `- Max span: ${modelInfo.maxSpan} m\n`;
    if (modelInfo.structureType !== undefined) user += `- Structure type: ${promptLabel(modelInfo.structureType)}\n`;
  }
  checkPromptSize(system, user);
  const resp = await complete(creds, {
    system,
    messages: [{ role: 'user', content: user }],
    maxTokens: 8000,
    json: { name: 'results_interpretation', schema: INTERPRET_SCHEMA },
  });
  const raw = parseJsonObject(resp.text);
  return {
    answer: str(raw, 'answer'),
    assessment: oneOf(raw, 'assessment', enumOf(INTERPRET_SCHEMA, 'properties', 'assessment', 'enum')),
    codeReferences: strList(raw, 'codeReferences', true),
    warnings: strList(raw, 'warnings', true),
    meta: metaOf(resp),
  };
}

const SPACE_ONLY: ReadonlySet<ToolOutcome['kind']> = new Set(['generated', 'building', 'bridge', 'system']);

function inMode(outcome: ToolOutcome, mode: AnalysisMode): ToolOutcome {
  if (outcome.kind === 'snapshot' && isSpaceProtocol(outcome.snapshot.analysisMode) !== isSpaceProtocol(mode)) {
    throw new AiActionError(t(isSpaceProtocol(mode) ? 'ai.err.planarInSpace' : 'ai.err.spaceInPlane'));
  }
  const planeTruss = outcome.kind === 'generated' && outcome.spec.generator === 'truss';
  if (SPACE_ONLY.has(outcome.kind) && !planeTruss && !isSpaceProtocol(mode)) throw new AiActionError(t('ai.err.spaceInPlane'));
  return outcome;
}

function toBuildResponse(outcome: ToolOutcome, raw: string, meta: ReviewMeta): BuildModelResponse {
  if (outcome.kind === 'building') {
    return { snapshot: null, building: outcome.spec, message: outcome.message, changeSummary: outcome.changeSummary, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'ask') {
    return { snapshot: null, ask: outcome.ask, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'scope') {
    return { snapshot: null, scope: outcome.scope, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'app') {
    return { snapshot: null, app: outcome.call, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'compare') {
    return { snapshot: null, compare: outcome.compare, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'system') {
    return { snapshot: null, system: outcome.spec, message: outcome.message, changeSummary: outcome.changeSummary, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'brief') {
    return { snapshot: null, brief: outcome.brief, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (__PUBLIC_FEATURES__.aiFloors && outcome.kind === 'floors') {
    return { snapshot: null, floors: outcome.brief, message: outcome.message, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'bridge') {
    return { snapshot: null, bridge: outcome.spec, message: outcome.message, changeSummary: outcome.changeSummary, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'generated') {
    return { snapshot: null, generated: outcome.spec, message: outcome.message, changeSummary: outcome.changeSummary, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'snapshot') {
    return { snapshot: outcome.snapshot, message: outcome.message, changeSummary: outcome.changeSummary, rawAiResponse: raw, meta };
  }
  if (outcome.kind === 'refusal') {
    return { snapshot: null, message: outcome.message, scopeRefusal: true, rawAiResponse: raw, meta };
  }
  return { snapshot: null, message: outcome.message, rawAiResponse: raw, meta };
}

export const BUILD_MAX_TOKENS = 64000;

export async function readPlan(creds: AiCredentials, image: LlmImage, hint: string, locale: string, brief: string, signal?: AbortSignal, onProgress?: (p: LlmProgress) => void): Promise<{ raw: Record<string, unknown>; meta: ReviewMeta }> {
  const { READ_PLAN_TOOL, readPlanSystemPrompt, readPlanToolDefinition } = await import('../plan-reading/read-tool');
  const resp = await completeWithinLimit(creds, {
    system: readPlanSystemPrompt(sanitizeLocale(locale), brief),
    messages: [{ role: 'user', content: hint || 'Read this drawing.', images: [image] }],
    maxTokens: 24000,
    tools: [readPlanToolDefinition()],
    effort: 'medium',
    ...(signal ? { signal } : {}),
    ...(onProgress ? { onProgress } : {}),
  });
  const call = resp.toolCalls.find((c) => c.name === READ_PLAN_TOOL);
  if (!call || !isPlainObjectValue(call.input)) throw new AiActionError(t('planRead.err.noReading'));
  return { raw: call.input as Record<string, unknown>, meta: metaOf(resp) };
}

export async function editPlanReading(creds: AiCredentials, digest: string, request: string, locale: string, signal?: AbortSignal): Promise<{ raw: Record<string, unknown>; meta: ReviewMeta }> {
  const { EDIT_PLAN_TOOL, editPlanSystemPrompt, editPlanToolDefinition } = await import('../plan-reading/edit-tool');
  const resp = await completeWithinLimit(creds, {
    system: editPlanSystemPrompt(sanitizeLocale(locale)),
    messages: [{ role: 'user', content: `${digest}\n\nThe engineer asks: ${request}` }],
    maxTokens: 4000,
    tools: [editPlanToolDefinition()],
    ...(signal ? { signal } : {}),
  });
  const call = resp.toolCalls.find((c) => c.name === EDIT_PLAN_TOOL);
  if (!call || !isPlainObjectValue(call.input)) throw new AiActionError(resp.text?.trim() || t('planRead.err.noEdit'));
  return { raw: call.input as Record<string, unknown>, meta: metaOf(resp) };
}

const isPlainObjectValue = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const OFF_XY_NOTE = 'The model on the canvas is a 2D one drawn in the {plane} plane. You can read it and answer about it, but you have no tool that edits it there: if a change is asked, say so in one sentence; if a new structure is asked, build it, which replaces this one.';

/** A tool call the app could not use is sent back once with what was wrong, before the person sees an error. */
export const TOOL_FIX_RETRY = 'Correct that call and send it again: fix exactly what the app reported and keep everything else as it was.';

export const CUT_OFF_RETRY = 'Your previous answer to this request reached the output limit before it was complete, so none of it was used. Answer again, much shorter: use a generator if one fits; with create_model, write one repeating sector or bay and copy it with repeat, use longer panels and only the members that carry load; keep the interpretation to two sentences.';

/** A build cut off at the output limit is asked once more, shorter, rather than lost. */
async function completeWithinLimit(creds: AiCredentials, req: LlmRequest): Promise<LlmResponse> {
  try {
    return await complete(creds, req);
  } catch (err) {
    if (!(err instanceof AiProviderError && err.kind === 'truncated') || req.signal?.aborted) throw err;
  }
  const messages = req.messages.map((m, i) => (i === req.messages.length - 1 ? { ...m, content: `${m.content}\n\n${CUT_OFF_RETRY}` } : m));
  return complete(creds, { ...req, messages });
}

export async function buildModel(
  creds: AiCredentials,
  description: string,
  locale: string,
  analysisMode: string,
  modelContext?: ModelContext,
  currentSnapshot?: Record<string, unknown>,
  messages?: ConversationMessage[],
  solverDiagnostics?: SolverDiagnosticMsg[],
  signal?: AbortSignal,
  opts: BuildOptions = {},
): Promise<BuildModelResponse> {
  validateBuildRequest(description, analysisMode, messages, solverDiagnostics);
  if (modelContext) {
    for (const field of ['sections', 'materials', 'supportTypes', 'elementTypes', 'floorHeights', 'bayWidths'] as const) {
      checkListLen(`modelContext.${field}`, modelContext[field].length, MAX_LIST_LEN);
    }
  }
  const mode = analysisMode as AnalysisMode;
  const declared = currentSnapshot?.analysisMode;
  if (declared !== undefined) {
    if (!(typeof declared === 'string' && ['2d', '3d', 'pro', 'edu'].includes(declared))) {
      throw new AiActionError(`the model on the canvas has an unknown analysis mode ${JSON.stringify(declared)}; nothing was built`);
    }
    if (is3DWorkspace(declared) !== isSpaceProtocol(mode)) {
      throw new AiActionError(`the model on the canvas is ${is3DWorkspace(declared) ? '3D' : '2D'} but the request is ${isSpaceProtocol(mode) ? '3D' : '2D'}; nothing was built`);
    }
  }
  const current = currentSnapshot ? { ...currentSnapshot, analysisMode: mode } : undefined;
  const pro = opts.pro === true;
  const aids = projectAids();
  // With nothing on the canvas there is nothing to keep: what they ask is built.
  const intent = opts.intent === 'modify' && !current ? undefined : opts.intent;
  const commands = intent === 'ask' ? [] : opts.commands ?? [];
  const { system, context } = buildPromptParts(sanitizeLocale(locale), mode, modelContext, current, axesStore.frame, pro, aids, commands);
  const said = buildConversation(description, messages, solverDiagnostics, opts.images);
  const mayAskScope = opts.mayAskScope === true && current !== undefined && !intent;
  const note = intent ? MODE_NOTE[intent] : mayAskScope ? SCOPE_NOTE : opts.keepsScope && current !== undefined ? SCOPE_KEPT_NOTE[opts.keepsScope] : '';
  // The tools write a plane model in XY: one drawn in another plane is read and answered about, or replaced, never edited.
  const offXY = planeOffXY(mode, current);
  if (offXY && intent === 'modify') throw new AiActionError(tp('ai.err.planeNotXY', { plane: offXY }));
  const notes = [note, offXY ? OFF_XY_NOTE.replace('{plane}', offXY) : ''].filter(Boolean).join('\n\n');
  const conversation = notes ? said.map((m, i) => (i === said.length - 1 ? { ...m, content: `${m.content}\n\n${notes}` } : m)) : said;
  const tools = intent === 'ask' ? [] : toolsFor(toolDefinitions(mode, current !== undefined && !offXY, pro, aids, commands), intent, mayAskScope && !offXY, opts.detached === true);
  checkPromptSize(system, context + conversation.map((m) => m.content).join(''));
  const request: LlmRequest = {
    system: __PUBLIC_FEATURES__.aiSayOnce ? systemWithoutRepeats(system, mode, tools) : system,
    ...(context ? { context: context.trim() } : {}),
    messages: conversation,
    maxTokens: BUILD_MAX_TOKENS,
    ...(tools.length ? { tools: __PUBLIC_FEATURES__.aiSayOnce ? toolsWithoutRepeats(tools) : tools } : {}),
    signal,
    effort: 'medium',
    onProgress: opts.onProgress,
  };
  const offered = new Set(tools.map((tool) => tool.name));
  const parse = (r: LlmResponse, again = false): BuildModelResponse => {
    try {
      return buildFromResponse(r, mode, current, pro, aids, commands, again, intent === 'modify', offered, intent === 'ask');
    } catch (err) {
      if (err instanceof AiActionError && mentionsKey(err.message, creds.apiKey)) throw new AiActionError(t('ai.err.keyInAnswer'));
      if (err instanceof AiActionError) throw new AiToolCallError(err.message, scrubKey(rawOf(r), creds.apiKey), metaOf(r));
      throw err;
    }
  };
  let resp = await completeWithinLimit(creds, request);
  let built: BuildModelResponse;
  try {
    built = parse(resp);
  } catch (err) {
    if (!(err instanceof AiToolCallError) || signal?.aborted) throw err;
    const first = resp;
    const fixed = await completeWithinLimit(creds, {
      ...request,
      messages: [...conversation, { role: 'assistant', content: failedCallTurn(err.rawAiResponse, err.message) }, { role: 'user', content: TOOL_FIX_RETRY }],
    });
    // The turn costs both calls: what the session counts and the person pays.
    resp = { ...fixed, inputTokens: first.inputTokens + fixed.inputTokens, outputTokens: first.outputTokens + fixed.outputTokens, latencyMs: first.latencyMs + fixed.latencyMs };
    built = parse(resp, true);
  }
  if ((built.snapshot || built.building || built.generated) && mentionsKey(JSON.stringify(built.snapshot ?? built.building ?? built.generated), creds.apiKey)) throw new AiActionError(t('ai.err.keyInAnswer'));
  const clean = (v: string | undefined): string | undefined => (v === undefined ? v : scrubKey(v, creds.apiKey));
  return { ...built, message: scrubKey(built.message, creds.apiKey), changeSummary: clean(built.changeSummary), rawAiResponse: clean(built.rawAiResponse) };
}

const keyParts = (apiKey: string): string[] => (apiKey ? [apiKey, apiKey.slice(0, 12)] : []);
const mentionsKey = (text: string, apiKey: string): boolean => keyParts(apiKey).some((part) => text.includes(part));
const scrubKey = (text: string, apiKey: string): string => keyParts(apiKey).reduce((out, part) => out.split(part).join('[key]'), text);

function rawOf(resp: LlmResponse): string {
  const call = resp.toolCalls[0];
  return call ? `tool_call: ${call.name}(${JSON.stringify(call.input)})` : resp.text.trim();
}

/** An edit that takes out every node of the model and puts others in is the model built again by hand. */
function refuseStartingOver(edited: Record<string, unknown>, before: Record<string, unknown>): void {
  const ids = (s: Record<string, unknown>) => (Array.isArray(s.nodes) ? s.nodes : []).map((n) => (Array.isArray(n) ? n[0] : undefined));
  const was = new Set(ids(before)), now = ids(edited);
  if (was.size > 0 && now.length > 0 && !now.some((id) => was.has(id))) throw new AiActionError(`that edit takes the whole model out and draws another; ${KEEP_THE_MODEL}. If the request does mean replacing all of it, send the same call again`);
}

/** The drawing plane of a plane project that holds a model and is not drawn in the tools' own plane, as it is said to the person; null otherwise. */
function planeOffXY(mode: AnalysisMode, current: Record<string, unknown> | undefined): string | null {
  const plane = uiStore.analysisPlane2D;
  return !isSpaceProtocol(mode) && current !== undefined && plane !== undefined && plane !== PLANE_PROTOCOL ? plane.toUpperCase() : null;
}

/**
 * What the answer to a request comes to. Only what the request offered is run: with no tools
 * (Ask) the answer is words whatever it carries, and a tool the request left out is refused
 * whether it comes as a call or written as text.
 */
function buildFromResponse(resp: LlmResponse, mode: AnalysisMode, current: Record<string, unknown> | undefined, pro: boolean, aids: ProjectAids, commands: readonly AppCommandDoc[], again: boolean, keeping: boolean, offered: ReadonlySet<string>, asking: boolean): BuildModelResponse {
  const meta = metaOf(resp);
  const offXY = planeOffXY(mode, current);
  if (asking) {
    const said = resp.text.trim();
    const words = resp.toolCalls.length > 0 || textAsksToRun(said) ? t('ai.ask.nothingChanged') : said;
    return { ...toBuildResponse({ kind: 'text', message: words }, said, meta), effect: 'none' };
  }
  if (resp.toolCalls.length > 1) throw new AiActionError(t('ai.err.oneChange'));
  const checked = (outcome: ToolOutcome): ToolOutcome => inMode(outcome, mode);
  let written: string | null = null;
  const permit = (tool: string): void => {
    written = tool;
    if (offered.has(tool)) return;
    if (offXY && toolEffect(tool) === 'edits') throw new AiActionError(tp('ai.err.planeNotXY', { plane: offXY }));
    if (keeping) refuseReplacing(tool);
    if (ofOtherDimension(tool, mode)) throw new AiActionError(t(isSpaceProtocol(mode) ? 'ai.err.planarInSpace' : 'ai.err.spaceInPlane'));
    throw new AiActionError(`${JSON.stringify(tool)} is not one of the tools this request offers; nothing was built`);
  };
  const call = resp.toolCalls[0];
  if (call) {
    const raw = rawOf(resp);
    permit(call.name);
    const outcome = outcomeFromToolCall(call.name, again ? withReadableSites(call.input, aids.site.codes) : call.input, current, pro, aids, commands);
    if (!outcome) throw new AiActionError(`the ${JSON.stringify(call.name)} call could not be read as a tool with valid parameters; nothing was built`);
    if (keeping && !again && outcome.kind === 'snapshot') refuseStartingOver(outcome.snapshot, current!);
    return { ...toBuildResponse(checked(outcome), raw, meta), effect: toolEffect(call.name) };
  }
  const text = resp.text.trim();
  const outcome = checked(outcomeFromText(text, current, permit));
  if (keeping && outcome.kind === 'snapshot') refuseStartingOver(outcome.snapshot, current!);
  return { ...toBuildResponse(outcome, text, meta), effect: outcome.kind !== 'snapshot' ? 'none' : written ? toolEffect(written) : 'replaces' };
}
