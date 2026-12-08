import { API_URL } from '../../../lib/api/client';

export type PublicSubmissionCategory =
  | 'code_clause'
  | 'solver_disagreement'
  | 'open_problem'
  | 'committee_reply';

export interface PublicActiveRun {
  id: string;
  status: string;
  problem: string;
  preset: string;
  attempts: number;
  started_at: string | null;
}

export interface PublicQueuedRun {
  id: string;
  status: string;
  problem: string;
  preset: string;
  priority: number;
  inserted_at: string;
}

export interface PublicProvedRun {
  id: string;
  problem: string;
  preset: string;
  attempts: number;
  axioms: string[];
  output_file: string | null;
  finished_at: string | null;
}

export interface PublicAutoresearchSummary {
  engine_enabled: boolean;
  workers_online: number;
  workers_gpus: string[];
  queue: {
    queued_count: number;
    running_count: number;
    completed_count: number;
    proved_count: number;
    attempts_total: number;
    pending_submissions: number;
  };
  active_runs: PublicActiveRun[];
  queued_runs: PublicQueuedRun[];
  recent_proved: PublicProvedRun[];
  updated_at: string;
}

export interface PublicSubmissionInput {
  category: PublicSubmissionCategory;
  target: string;
  inputs: string;
  expected_vs_actual: string;
  contact_email?: string;
  locale: 'en' | 'es' | 'pt';
  ar_company_fax_check?: string;
}

export interface PublicSubmissionReceipt {
  id: string;
  status: string;
  category: PublicSubmissionCategory;
  target: string;
  inserted_at: string;
}

export type SubmitReportResult =
  | { ok: true; receipt: PublicSubmissionReceipt }
  | { ok: false; kind: 'validation' | 'rate_limited' | 'offline' | 'server' };

const FRESH_MS = 15_000;
let cached: { until: number; promise: Promise<PublicAutoresearchSummary | null> } | null = null;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumber(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function asNullableString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function parsePublicSummary(raw: unknown): PublicAutoresearchSummary | null {
  if (!isRecord(raw) || !isRecord(raw.data)) return null;
  const d = raw.data;
  if (!isRecord(d.queue)) return null;

  const activeRuns = Array.isArray(d.active_runs)
    ? d.active_runs.filter(isRecord).map((r) => ({
        id: asString(r.id),
        status: asString(r.status),
        problem: asString(r.problem),
        preset: asString(r.preset),
        attempts: asNumber(r.attempts),
        started_at: asNullableString(r.started_at),
      }))
    : [];

  const queuedRuns = Array.isArray(d.queued_runs)
    ? d.queued_runs.filter(isRecord).map((r) => ({
        id: asString(r.id),
        status: asString(r.status),
        problem: asString(r.problem),
        preset: asString(r.preset),
        priority: asNumber(r.priority),
        inserted_at: asString(r.inserted_at),
      }))
    : [];

  const recentProved = Array.isArray(d.recent_proved)
    ? d.recent_proved.filter(isRecord).map((r) => ({
        id: asString(r.id),
        problem: asString(r.problem),
        preset: asString(r.preset),
        attempts: asNumber(r.attempts),
        axioms: Array.isArray(r.axioms) ? r.axioms.filter((a): a is string => typeof a === 'string') : [],
        output_file: asNullableString(r.output_file),
        finished_at: asNullableString(r.finished_at),
      }))
    : [];

  return {
    engine_enabled: d.engine_enabled === true,
    workers_online: asNumber(d.workers_online),
    workers_gpus: Array.isArray(d.workers_gpus)
      ? d.workers_gpus.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      : [],
    queue: {
      queued_count: asNumber(d.queue.queued_count),
      running_count: asNumber(d.queue.running_count),
      completed_count: asNumber(d.queue.completed_count),
      proved_count: asNumber(d.queue.proved_count),
      attempts_total: asNumber(d.queue.attempts_total),
      pending_submissions: asNumber(d.queue.pending_submissions),
    },
    active_runs: activeRuns,
    queued_runs: queuedRuns,
    recent_proved: recentProved,
    updated_at: asString(d.updated_at),
  };
}

export function resetPublicAutoresearchCache(): void {
  cached = null;
}

/**
 * Loads the live sanitized Autoresearch status from the backend.
 * Returns `null` during SSR, static prerender capture, or when the API is unreachable.
 */
export function loadPublicAutoresearch(force = false): Promise<PublicAutoresearchSummary | null> {
  if (typeof window === 'undefined' || (window as { __prerenderCapture?: boolean }).__prerenderCapture) {
    return Promise.resolve(null);
  }
  const now = Date.now();
  if (!force && cached && now < cached.until) return cached.promise;

  const promise = fetch(`${API_URL}/api/v1/autoresearch/public`, {
    headers: { accept: 'application/json' },
    cache: force ? 'no-store' : 'default',
  })
    .then((r) => (r.ok ? r.json() : null))
    .then(parsePublicSummary)
    .catch(() => null);

  const entry = { until: now + FRESH_MS, promise };
  cached = entry;
  void promise.then((value) => {
    if (cached === entry && !value) cached = null;
  });
  return promise;
}

/**
 * Submits a practicing-engineer report straight into the Admin Autoresearch triage inbox.
 * Branches purely on HTTP status codes (never matches error message text).
 */
export async function submitAutoresearchReport(input: PublicSubmissionInput): Promise<SubmitReportResult> {
  if (typeof window === 'undefined') return { ok: false, kind: 'offline' };
  try {
    const res = await fetch(`${API_URL}/api/v1/autoresearch/public/submissions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        category: input.category,
        target: input.target.trim(),
        inputs: input.inputs.trim(),
        expected_vs_actual: input.expected_vs_actual.trim(),
        contact_email: (input.contact_email ?? '').trim(),
        locale: input.locale,
        ar_company_fax_check: input.ar_company_fax_check ?? '',
      }),
    });

    if (res.status === 429) return { ok: false, kind: 'rate_limited' };
    if (res.status === 422 || res.status === 400) return { ok: false, kind: 'validation' };
    if (!res.ok) return { ok: false, kind: 'server' };

    const body = (await res.json()) as unknown;
    if (!isRecord(body) || !isRecord(body.data)) return { ok: false, kind: 'server' };
    const d = body.data;
    resetPublicAutoresearchCache();
    return {
      ok: true,
      receipt: {
        id: asString(d.id),
        status: asString(d.status),
        category: (asString(d.category) || input.category) as PublicSubmissionCategory,
        target: asString(d.target),
        inserted_at: asString(d.inserted_at),
      },
    };
  } catch {
    return { ok: false, kind: 'offline' };
  }
}
