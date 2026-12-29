/**
 * AI backend client for Dedaliano capabilities.
 *
 * Talks to the Rust/Axum backend at /api/ai/*.
 * Configuration is via environment variables:
 *   VITE_AI_BACKEND_URL — base URL (default http://localhost:3001)
 *   VITE_AI_API_KEY     — optional bearer token
 */

import { getElevation, hasElevation, VERTICAL_AXIS, type CoordinateNode } from '../geometry/coordinate-system';
import { APP_VERSION } from '../build-info';
import { t } from '../i18n';
import { aiKeys } from './keys.svelte';
import { SandboxRouteUnavailable, type SpendRun } from './reservation';
import type { AiIntent } from './modes';
import type { LlmImage, LlmProgress } from './providers/types';
import type { BuildingSpec } from '../pro/ai-building/spec';
import type { PlanBuildingSpec } from '../pro/ai-building/plan-spec';

const BACKEND_URL = import.meta.env.VITE_AI_BACKEND_URL || 'http://localhost:3001';
const API_KEY = import.meta.env.VITE_AI_API_KEY || '';

export const aiBackendConfigured = Boolean(import.meta.env.VITE_AI_BACKEND_URL);

function browserProvider() {
  return import('./browser-provider');
}

// ─── Types ─────────────────────────────────────────────────────

export interface ReviewFinding {
  title: string;
  severity: string;
  explanation: string;
  relatedDiagnostics: string[];
  affectedIds: number[];
  recommendation: string;
}

export interface ReviewMeta {
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  requestId: string;
}

export interface ReviewModelResponse {
  findings: ReviewFinding[];
  riskLevel: string;
  reviewOrder: string[];
  riskyAssumptions: string[];
  summary: string;
  meta: ReviewMeta;
}

export interface ExplainDiagnosticResponse {
  title: string;
  explanation: string;
  cause: string;
  fixSteps: string[];
  severityMeaning: string;
  meta: ReviewMeta;
}

export interface InterpretResultsResponse {
  answer: string;
  assessment: string;
  codeReferences: string[];
  warnings: string[];
  meta: ReviewMeta;
}

export interface BuildModelResponse {
  snapshot: Record<string, unknown> | null;
  /** A building to place with the Building commands (PRO), in place of a snapshot. */
  building?: BuildingSpec | PlanBuildingSpec;
  /** A structure of the app's generators (a shed, a truss, a vault…), in place of a snapshot. */
  generated?: import('./capabilities/parametric').GeneratedSpec;
  bridge?: import('../bridge/spec').BridgeSpec;
  system?: import('./knowledge/system-spec').SystemSpec;
  brief?: import('./knowledge/brief').KnowledgeBrief;
  /** What the AI read and asks before building, in place of a model. */
  ask?: import('./capabilities/ask').AskSpec;
  /** The two ways to take a change of the model, for the person to choose, in place of a model. */
  scope?: import('./capabilities/choose-scope').ScopeSpec;
  /** What the answer does to the model on the canvas. */
  effect?: import('./capabilities/tool-effect').ToolEffect;
  /** Steps to run in the app, in place of a model. */
  app?: import('./capabilities/app-tool').AppCall;
  /** Variants of a shed to build, size and compare, in place of a model. */
  compare?: import('./capabilities/compare').CompareSpec;
  message: string;
  changeSummary?: string;
  scopeRefusal?: boolean;
  rawAiResponse?: string;
  meta: ReviewMeta;
}

/** Compact model summary sent to the AI prompt for edit reasoning. */
export interface ModelContext {
  nodeCount: number;
  elementCount: number;
  supportCount: number;
  loadCount: number;
  bounds: { xMin: number; xMax: number; zMin: number; zMax: number; yMin?: number; yMax?: number };
  verticalAxis: typeof VERTICAL_AXIS;
  sections: Array<{ id: number; name: string }>;
  materials: Array<{ id: number; name: string }>;
  supportTypes: string[];
  elementTypes: string[];
  floorHeights: number[];
  bayWidths: number[];
  /** What the person has selected (`selection-context.ts`). */
  selection?: import('./selection-prompt').SelectionContext;
  /** The solved model in numbers, with the ids they are about (`model-digest.ts`). */
  resultsDigest?: string;
}

/** Inputs for buildModelContext — decoupled from store for testability. */
export interface ModelStoreView {
  nodes: Map<number, CoordinateNode & { id: number }>;
  elements: Map<number, { id: number; type: string }>;
  sections: Map<number, { id: number; name: string }>;
  materials: Map<number, { id: number; name: string }>;
  supports: Map<number, { id: number; type: string }>;
  loads: readonly unknown[];
}

/** Build a compact ModelContext from store data. */
export function buildModelContext(store: ModelStoreView): ModelContext {
  let xMin = Infinity, xMax = -Infinity;
  let yMin = Infinity, yMax = -Infinity;
  let zMin = Infinity, zMax = -Infinity;
  let hasZ = false;
  for (const n of store.nodes.values()) {
    if (n.x < xMin) xMin = n.x;
    if (n.x > xMax) xMax = n.x;
    if (hasElevation(n)) {
      // 3D node: n.y is depth axis, elevation (n.z) is vertical axis
      hasZ = true;
      if (n.y < yMin) yMin = n.y;
      if (n.y > yMax) yMax = n.y;
      const elev = getElevation(n);
      if (elev < zMin) zMin = elev;
      if (elev > zMax) zMax = elev;
    } else {
      // 2D node: n.y is vertical — map to z bounds (Z-up convention)
      if (n.y < zMin) zMin = n.y;
      if (n.y > zMax) zMax = n.y;
    }
  }

  const sections: Array<{ id: number; name: string }> = [];
  for (const [id, s] of store.sections) sections.push({ id, name: s.name });
  const materials: Array<{ id: number; name: string }> = [];
  for (const [id, m] of store.materials) materials.push({ id, name: m.name });

  const supTypes = new Set<string>();
  for (const s of store.supports.values()) supTypes.add(s.type);
  const elemTypes = new Set<string>();
  for (const e of store.elements.values()) elemTypes.add(e.type);

  const verticalAxis = VERTICAL_AXIS;
  const levelCounts = new Map<number, number>();
  const xSet = new Set<number>();
  for (const n of store.nodes.values()) {
    const level = hasZ ? getElevation(n) : n.y;
    levelCounts.set(level, (levelCounts.get(level) ?? 0) + 1);
    xSet.add(n.x);
  }
  const floorHeights = [...levelCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([level]) => level)
    .sort((a, b) => a - b);
  const xSorted = [...xSet].sort((a, b) => a - b);
  const bayWidths: number[] = [];
  for (let i = 1; i < xSorted.length; i++) {
    const w = +(xSorted[i] - xSorted[i - 1]).toFixed(4);
    if (w > 0) bayWidths.push(w);
  }

  return {
    nodeCount: store.nodes.size,
    elementCount: store.elements.size,
    supportCount: store.supports.size,
    loadCount: store.loads.length,
    bounds: { xMin, xMax, zMin, zMax, ...(hasZ ? { yMin, yMax } : {}) },
    verticalAxis,
    sections,
    materials,
    supportTypes: [...supTypes],
    elementTypes: [...elemTypes],
    floorHeights,
    bayWidths,
  };
}

// ─── Artifact construction ─────────────────────────────────────

// All fields are camelCase to match the Rust backend's #[serde(rename_all = "camelCase")]
export interface ArtifactView { kind: string; name: string | null; count: number; modelRevision: number; note: string }

interface SolverRunArtifact {
  meta: {
    engineVersion: string;
    buildTimestamp: string;
    buildSha: string;
    solverPath: string;
    nFreeDofs: number;
    nElements: number;
    nNodes: number;
  };
  diagnostics: Array<{
    code: string;
    severity: string;
    message: string;
    elementIds: number[];
    nodeIds: number[];
    dofIndices: number[];
    phase: string | null;
    value: number | null;
    threshold: number | null;
  }>;
  equilibrium: null;
  timings: null;
  resultSummary: null;
  /** Which results the figures below are of, and the revision of the model they were solved for. */
  resultsOf: ArtifactView | null;
  fingerprint: {
    nDisplacements: number;
    nReactions: number;
    nElementForces: number;
    maxAbsDisplacement: number;
    maxAbsReaction: number;
  };
}

interface SolverDiagnostic {
  severity: string;
  code: string;
  message: string;
  elementIds?: number[];
  nodeIds?: number[];
}

interface AnalysisResultsLike {
  displacements: Array<{ ux: number; uy?: number; uz?: number; ry?: number; rz?: number }>;
  // 2D Reaction has rx/rz/my; 3D has fx/fy/fz/mx/my/mz — accept both
  reactions: Array<{ rx?: number; rz?: number; fx?: number; fy?: number; fz?: number; my?: number; mz?: number }>;
  elementForces: Array<Record<string, unknown>>;
  solverDiagnostics?: SolverDiagnostic[];
  timings?: { solverType?: string; nFree?: number };
}

export function buildArtifact(
  results: AnalysisResultsLike,
  nNodes: number,
  nElements: number,
  resultsOf: ArtifactView | null = null,
): SolverRunArtifact {
  const diags = (results.solverDiagnostics ?? []).map(d => ({
    code: d.code,
    severity: d.severity,
    message: d.message,
    elementIds: d.elementIds ?? [],
    nodeIds: d.nodeIds ?? [],
    dofIndices: [] as number[],
    phase: null,
    value: null,
    threshold: null,
  }));

  const maxDisp = results.displacements.reduce((max, d) => {
    const v = Math.max(Math.abs(d.ux), Math.abs(d.uz ?? 0), Math.abs(d.ry ?? 0));
    return v > max ? v : max;
  }, 0);

  const maxReact = results.reactions.reduce((max, r) => {
    // 2D reactions: rx/rz/my; 3D reactions: fx/fy/fz
    const horizontal = r.rx ?? r.fx ?? 0;
    const vertical = r.rz ?? r.fz ?? 0;
    const v = Math.sqrt(horizontal * horizontal + vertical * vertical);
    return v > max ? v : max;
  }, 0);

  return {
    meta: {
      engineVersion: APP_VERSION,
      buildTimestamp: new Date().toISOString(),
      buildSha: 'web-frontend',
      solverPath: results.timings?.solverType ?? 'unknown',
      nFreeDofs: results.timings?.nFree ?? (results.displacements.length * 3),
      nElements: nElements,
      nNodes: nNodes,
    },
    diagnostics: diags,
    equilibrium: null,
    timings: null,
    resultSummary: null,
    resultsOf,
    fingerprint: {
      nDisplacements: results.displacements.length,
      nReactions: results.reactions.length,
      nElementForces: results.elementForces.length,
      maxAbsDisplacement: maxDisp,
      maxAbsReaction: maxReact,
    },
  };
}

// ─── API calls ─────────────────────────────────────────────────

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (API_KEY) {
    headers['Authorization'] = `Bearer ${API_KEY}`;
  }

  const resp = await fetch(`${BACKEND_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    let message = text;
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) message = parsed.error;
    } catch { /* use raw text */ }
    throw new Error(message || `AI backend error ${resp.status}`);
  }

  return resp.json();
}

export async function reviewModel(
  artifact: SolverRunArtifact,
  locale: string,
  context?: string,
  signal?: AbortSignal,
): Promise<ReviewModelResponse> {
  const creds = aiKeys.active;
  const r: ReviewModelResponse = creds
    ? await (await browserProvider()).reviewModel(creds, artifact, locale, context, signal)
    : await post('/api/ai/review-model', { artifact, locale, context }, signal);
  return { ...r, findings: withContent(r.findings) };
}

/** The findings that say something: a model sometimes returns one with every field empty. */
export function withContent(findings: readonly ReviewFinding[]): ReviewFinding[] {
  return findings.filter((f) => [f.title, f.explanation, f.recommendation].some((x) => typeof x === 'string' && x.trim() !== ''));
}

export async function explainDiagnostic(
  code: string,
  severity: string,
  message?: string,
  locale?: string,
): Promise<ExplainDiagnosticResponse> {
  const creds = aiKeys.active;
  if (creds) return (await browserProvider()).explainDiagnostic(creds, code, severity, message, locale ?? 'en');
  return post('/api/ai/explain-diagnostic', {
    code,
    severity,
    message,
    locale: locale ?? 'en',
  });
}

export async function interpretResults(
  resultSummary: Record<string, unknown>,
  question: string,
  locale?: string,
  modelInfo?: { nElements?: number; nNodes?: number; maxSpan?: number; structureType?: string },
): Promise<InterpretResultsResponse> {
  const creds = aiKeys.active;
  if (creds) return (await browserProvider()).interpretResults(creds, resultSummary, question, locale ?? 'en', modelInfo);
  return post('/api/ai/interpret-results', {
    resultSummary,
    question,
    modelInfo,
    locale: locale ?? 'en',
  });
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: LlmImage[];
}

export interface BuildOptions {
  /** Images attached to this turn: only the browser providers take them. */
  images?: LlmImage[];
  pro?: boolean;
  onProgress?: (p: LlmProgress) => void;
  /** What the assistant can run in the app, where the person is now. */
  commands?: readonly import('./capabilities/app-tool').AppCommandDoc[];
  /** A mode the person chose: `build` always answers with a tool, `modify` never gets one that builds the model again, `ask` never gets one. */
  intent?: AiIntent;
  /** The AI may first put to the person whether to change the model or build it again. */
  mayAskScope?: boolean;
  /** The person already chose, in this conversation, to have only what they ask changed. */
  keepsScope?: 'modify' | 'adapt';
  /** The model sent is not the one on the canvas: only tools that answer with a whole model work on it. */
  detached?: boolean;
  /** The held run every call of this build spends from. */
  spend?: SpendRun;
}

export const aiTakesImages = (): boolean => aiKeys.active !== null;

export interface SolverDiagnosticMsg {
  code: string;
  severity: string;
  message: string;
}

export async function readPlanImage(image: LlmImage, hint: string, locale: string, brief: string, signal?: AbortSignal, onProgress?: (p: LlmProgress) => void) {
  const creds = aiKeys.active;
  if (!creds) throw new Error(t('planRead.err.noAi'));
  return (await browserProvider()).readPlan(creds, image, hint, locale, brief, signal, onProgress);
}

export async function editPlanReadingText(digest: string, request: string, locale: string, signal?: AbortSignal) {
  const creds = aiKeys.active;
  if (!creds) throw new Error(t('planRead.err.noAi'));
  return (await browserProvider()).editPlanReading(creds, digest, request, locale, signal);
}

export async function buildModel(
  description: string,
  locale?: string,
  analysisMode?: string,
  modelContext?: ModelContext,
  currentSnapshot?: Record<string, unknown>,
  messages?: ConversationMessage[],
  solverDiagnostics?: SolverDiagnosticMsg[],
  signal?: AbortSignal,
  opts: BuildOptions = {},
): Promise<BuildModelResponse> {
  const creds = aiKeys.active;
  if (creds) {
    return (await browserProvider()).buildModel(
      creds, description, locale ?? 'en', analysisMode ?? '2d', modelContext, currentSnapshot, messages, solverDiagnostics, signal, opts,
    );
  }
  if (opts.spend) throw new SandboxRouteUnavailable();
  if (opts.images?.length || messages?.some((m) => m.images?.length)) throw new Error(t('ai.attach.backendNoImages'));
  // The earlier service takes no mode: it cannot be held to changing the model only, so Modify does not go through it.
  if (opts.intent === 'modify') throw new Error(t('ai.err.modifyNeedsKey'));
  const body: Record<string, unknown> = {
    description,
    locale: locale ?? 'en',
    analysisMode: analysisMode ?? '2d',
  };
  if (modelContext) body.modelContext = modelContext;
  if (currentSnapshot) body.currentSnapshot = currentSnapshot;
  if (messages && messages.length > 0) body.messages = messages.map(({ role, content }) => ({ role, content }));
  if (solverDiagnostics && solverDiagnostics.length > 0) body.solverDiagnostics = solverDiagnostics;

  const raw: any = await post('/api/ai/build-model', body, signal);
  if (opts.intent === 'ask') return { snapshot: null, message: raw.snapshot ? t('ai.ask.nothingChanged') : raw.message ?? raw.interpretation ?? '', rawAiResponse: raw.rawAiResponse, meta: raw.meta, effect: 'none' };
  // Normalize: old backend returns { snapshot, interpretation }, new returns { snapshot, message }
  return {
    snapshot: raw.snapshot ?? null,
    message: raw.message ?? raw.interpretation ?? '',
    changeSummary: raw.changeSummary,
    scopeRefusal: raw.scopeRefusal,
    rawAiResponse: raw.rawAiResponse,
    meta: raw.meta,
  };
}
