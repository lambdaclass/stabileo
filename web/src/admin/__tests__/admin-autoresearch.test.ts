import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AdminSession, AutoresearchOverview, AutoresearchRun } from '../../lib/api/admin';
import { auditSentence } from '../audit-text';
import '../../lib/i18n/full-dictionaries';

const SESSION: AdminSession = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: {
    id: 'a0',
    email: 'admin@stabileo.com',
    name: 'Stabileo Admin',
    company: null,
    job_title: null,
    country: null,
    locale: 'en',
    email_verified_at: null,
    inserted_at: '2026-10-15T12:00:00Z',
  },
};

const OVERVIEW: AutoresearchOverview = {
  config: {
    enabled: false,
    default_preset: 'openrouter-qwen-coder',
    default_problem: 'OP-07',
    model_override: '',
    base_url_override: '',
    max_usd_per_run: 2.0,
    max_usd_per_day: 5.0,
    max_gpu_minutes_per_day: 120,
    max_attempts_per_problem: 16,
    rounds: 3,
    samples_per_round: 2,
    lean_timeout_s: 120,
    forward_hf_token: false,
  },
  keys: [
    {
      provider: 'openrouter_api_key',
      env_var: 'OPENROUTER_API_KEY',
      configured: false,
      source: 'none',
      hint: null,
      updated_at: null,
      updated_by: null,
      verifiable: true,
    },
    {
      provider: 'vast_api_key',
      env_var: 'VAST_API_KEY',
      configured: false,
      source: 'none',
      hint: null,
      updated_at: null,
      updated_by: null,
      verifiable: true,
    },
  ],
  worker: { configured: false, source: 'none', hint: null, updated_at: null, updated_by: null },
  worker_configured: false,
  summary: {
    usd_today: 0,
    usd_total: 0,
    gpu_minutes_today: 0,
    gpu_minutes_total: 0,
    prompt_tokens_total: 0,
    completion_tokens_total: 0,
    attempts_total: 0,
    proved_count: 0,
    queued_count: 0,
    running_count: 0,
  },
  presets: [
    {
      name: 'openrouter-qwen-coder',
      provider: 'openrouter',
      model: 'qwen/qwen3-coder',
      base_url: 'https://openrouter.ai/api/v1',
      cost_label: '$0.30 / $1.20 per 1M tok',
      required_key: 'openrouter_api_key',
    },
  ],
  problems: ['OP-07', 'ALL'],
};

const SAMPLE_RUN: AutoresearchRun = {
  id: 'run-1',
  status: 'queued',
  preset: 'openrouter-qwen-coder',
  provider: 'openrouter',
  problem: 'OP-07',
  model_override: '',
  base_url_override: '',
  dry_run: false,
  rounds: 3,
  samples_per_round: 2,
  max_usd_per_run: 2.0,
  max_usd_per_day: 5.0,
  max_gpu_minutes_per_day: 120,
  max_attempts_per_problem: 16,
  lean_timeout_s: 120,
  forward_hf_token: false,
  usd_spent: 0,
  gpu_minutes: 0,
  prompt_tokens: 0,
  completion_tokens: 0,
  attempts: 0,
  proved: false,
  stop_reason: null,
  output_file: null,
  error_message: null,
  worker_id: null,
  requested_by: { id: 'a0', email: 'admin@stabileo.com' },
  started_at: null,
  finished_at: null,
  inserted_at: '2026-12-07T15:00:00Z',
  updated_at: '2026-12-07T15:00:00Z',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type Route = (body: unknown) => Response | Promise<Response>;
type Seen = { route: string; body: unknown; auth: string | undefined };

let routes: Map<string, Route[]>;
let seen: Seen[];

function on(route: string, ...responses: Route[]) {
  routes.set(route, [...(routes.get(route) ?? []), ...responses]);
}

async function signedIn() {
  vi.resetModules();
  const { adminAuth } = await import('../admin-auth.svelte');
  const { adminAutoresearch } = await import('../admin-autoresearch.svelte');
  on('POST /auth/login', () => json(200, SESSION));
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  seen = [];
  return { adminAuth, adminAutoresearch };
}

beforeEach(() => {
  routes = new Map();
  seen = [];
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://localhost:4100/api/v1/admin', '')}`;
    const headers = init.headers as Record<string, string>;
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body));
    seen.push({ route, body, auth: headers.Authorization });
    const next = routes.get(route)?.shift();
    if (!next) throw new Error(`unexpected request ${route}`);
    return next(body);
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('adminAutoresearch store', () => {
  it('loads overview + runs and saves, verifies, and clears an encrypted provider key', async () => {
    const { adminAutoresearch } = await signedIn();
    on('GET /autoresearch', () => json(200, { data: OVERVIEW }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));

    await adminAutoresearch.load();
    expect(adminAutoresearch.overview?.config.enabled).toBe(false);
    expect(adminAutoresearch.runs).toEqual([]);

    on('PUT /autoresearch/keys/openrouter_api_key', () =>
      json(200, {
        data: {
          ...OVERVIEW.keys[0],
          configured: true,
          source: 'db',
          hint: 'sk-o…9f2a',
          updated_at: '2026-12-07T15:01:00Z',
          updated_by: 'admin@stabileo.com',
        },
      }),
    );
    expect(await adminAutoresearch.setKey('openrouter_api_key', 'sk-or-v1-secret9f2a')).toBe(true);
    expect(adminAutoresearch.overview?.keys[0].hint).toBe('sk-o…9f2a');

    on('POST /autoresearch/keys/openrouter_api_key/verify', () =>
      json(200, {
        data: {
          provider: 'openrouter_api_key',
          source: 'db',
          ok: true,
          status: 200,
          detail: 'stabileo · $18.50 remaining',
          balance_usd: 18.5,
        },
      }),
    );
    const verified = await adminAutoresearch.verifyKey('openrouter_api_key');
    expect(verified?.ok).toBe(true);
    expect(adminAutoresearch.verifyResults.openrouter_api_key?.balance_usd).toBe(18.5);

    on('DELETE /autoresearch/keys/openrouter_api_key', () => json(200, { data: OVERVIEW.keys[0] }));
    expect(await adminAutoresearch.clearKey('openrouter_api_key')).toBe(true);
    expect(adminAutoresearch.overview?.keys[0].configured).toBe(false);
    expect(adminAutoresearch.verifyResults.openrouter_api_key).toBeUndefined();
  });

  it('mints and revokes a one-time worker token and clears it on reset', async () => {
    const { adminAutoresearch } = await signedIn();
    on('GET /autoresearch', () => json(200, { data: OVERVIEW }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));
    await adminAutoresearch.load();

    on('POST /autoresearch/worker-token', () =>
      json(201, {
        data: {
          token: 'stbl_ar_once_secret_token',
          status: { configured: true, source: 'db', hint: 'stbl…oken', updated_at: '2026-12-07T15:02:00Z', updated_by: 'admin@stabileo.com' },
        },
      }),
    );
    const minted = await adminAutoresearch.generateWorkerToken();
    expect(minted).toBe('stbl_ar_once_secret_token');
    expect(adminAutoresearch.mintedWorkerToken).toBe('stbl_ar_once_secret_token');
    expect(adminAutoresearch.overview?.worker_configured).toBe(true);

    adminAutoresearch.dismissMintedToken();
    expect(adminAutoresearch.mintedWorkerToken).toBeNull();

    on('DELETE /autoresearch/worker-token', () =>
      json(200, { data: { configured: false, source: 'none', hint: null, updated_at: null, updated_by: null } }),
    );
    expect(await adminAutoresearch.revokeWorkerToken()).toBe(true);
    expect(adminAutoresearch.overview?.worker_configured).toBe(false);

    adminAutoresearch.reset();
    expect(adminAutoresearch.overview).toBeNull();
  });

  it('enqueues and cancels runs cleanly', async () => {
    const { adminAutoresearch } = await signedIn();
    on('GET /autoresearch', () => json(200, { data: { ...OVERVIEW, config: { ...OVERVIEW.config, enabled: true } } }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));
    await adminAutoresearch.load();

    on('POST /autoresearch/runs', () => json(201, { data: SAMPLE_RUN }));
    on('GET /autoresearch', () => json(200, { data: { ...OVERVIEW, config: { ...OVERVIEW.config, enabled: true }, summary: { ...OVERVIEW.summary, queued_count: 1 } } }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [SAMPLE_RUN], meta: { total: 1, limit: 25, offset: 0 } }));

    const run = await adminAutoresearch.enqueueRun({ preset: 'openrouter-qwen-coder', problem: 'OP-07' });
    expect(run?.id).toBe('run-1');
    expect(adminAutoresearch.runs).toHaveLength(1);

    on('POST /autoresearch/runs/run-1/cancel', () => json(200, { data: { ...SAMPLE_RUN, status: 'cancelled', stop_reason: 'admin_cancelled' } }));
    on('GET /autoresearch', () => json(200, { data: { ...OVERVIEW, config: { ...OVERVIEW.config, enabled: true } } }));
    expect(await adminAutoresearch.cancelRun('run-1')).toBe(true);
    expect(adminAutoresearch.runs[0].status).toBe('cancelled');
  });

  it('formats all autoresearch audit actions cleanly', () => {
    const base = { id: '1', target_type: 'autoresearch', target_id: 'x', admin: null, inserted_at: '2026-12-07T15:00:00Z' };
    expect(auditSentence({ ...base, action: 'autoresearch.config', details: { enabled: true } })).toContain('enabled');
    expect(auditSentence({ ...base, action: 'autoresearch.key_set', details: { provider: 'vast_api_key', hint: 'vast…1234' } })).toContain('vast_api_key');
    expect(auditSentence({ ...base, action: 'autoresearch.key_clear', details: { provider: 'vast_api_key' } })).toContain('vast_api_key');
    expect(auditSentence({ ...base, action: 'autoresearch.worker_token_rotate', details: { hint: 'stbl…abcd' } })).toContain('stbl…abcd');
    expect(auditSentence({ ...base, action: 'autoresearch.worker_token_revoke', details: {} })).not.toContain('autoresearch.worker_token_revoke');
    expect(auditSentence({ ...base, action: 'autoresearch.run_enqueue', details: { preset: 'vast-goedel-v3-fp8', problem: 'OP-07' } })).toContain('OP-07');
    expect(auditSentence({ ...base, action: 'autoresearch.batch_enqueue', details: { preset: 'vast-goedel-v3-fp8', enqueued_count: 5 } })).toContain('5');
    expect(auditSentence({ ...base, action: 'autoresearch.run_priority', details: { problem: 'OP-08', priority: 50 } })).toContain('50');
    expect(auditSentence({ ...base, action: 'autoresearch.run_requeue', details: { preset: 'vast-goedel-v3-fp8', problem: 'OP-04' } })).toContain('OP-04');
    expect(auditSentence({ ...base, action: 'autoresearch.run_cancel', details: { preset: 'vast-goedel-v3-fp8', problem: 'OP-07' } })).toContain('OP-07');
    expect(auditSentence({ ...base, action: 'autoresearch.submission_triage', details: { category: 'code_clause', status: 'triaged' } })).toContain('triaged');
    expect(auditSentence({ ...base, action: 'autoresearch.submission_promote', details: { category: 'open_problem', preset: 'vast-goedel-v3-fp8', problem: 'OP-04' } })).toContain('OP-04');
  });

  it('supports batch enqueue, priority update, requeue, and proof inspector', async () => {
    const { adminAutoresearch } = await signedIn();
    on('POST /autoresearch/runs/batch', () => json(201, { data: { enqueued: [SAMPLE_RUN], skipped: ['OP-09'] } }));
    on('GET /autoresearch', () => json(200, { data: OVERVIEW }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [SAMPLE_RUN], meta: { total: 1, limit: 25, offset: 0 } }));
    on('GET /autoresearch/runs?status=running&limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));
    on('GET /autoresearch/runs?status=queued&limit=50&offset=0', () => json(200, { data: [SAMPLE_RUN], meta: { total: 1, limit: 50, offset: 0 } }));

    const batch = await adminAutoresearch.enqueueBatch({ preset: 'vast-goedel-v3-fp8', workers: 4 });
    expect(batch?.enqueued).toHaveLength(1);
    expect(batch?.skipped).toEqual(['OP-09']);
    expect(adminAutoresearch.queuedRuns).toHaveLength(1);

    on('PATCH /autoresearch/runs/run-1/priority', () => json(200, { data: { ...SAMPLE_RUN, priority: 25 } }));
    on('GET /autoresearch/runs?status=running&limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));
    on('GET /autoresearch/runs?status=queued&limit=50&offset=0', () => json(200, { data: [{ ...SAMPLE_RUN, priority: 25 }], meta: { total: 1, limit: 50, offset: 0 } }));

    const bumped = await adminAutoresearch.updatePriority('run-1', 25);
    expect(bumped?.priority).toBe(25);

    on('GET /autoresearch/runs/run-1/proof', () =>
      json(200, {
        data: {
          id: 'run-1',
          problem: 'OP-07',
          preset: 'vast-goedel-v3-fp8',
          provider: 'vast',
          status: 'completed',
          proved: true,
          proof_code: 'theorem op07 : True := trivial',
          axioms: ['propext', 'Classical.choice', 'Quot.sound'],
          output_file: 'OP_07.lean',
          stop_reason: 'proved',
          error_message: null,
          finished_at: '2026-12-07T18:00:00Z',
        },
      }),
    );
    const proof = await adminAutoresearch.loadProof('run-1');
    expect(proof?.proof_code).toContain('theorem op07');
    expect(adminAutoresearch.inspectingProof?.axioms).toContain('propext');
    adminAutoresearch.closeProof();
    expect(adminAutoresearch.inspectingProof).toBeNull();
  });

  it('loads, triages, and promotes community engineer submissions', async () => {
    const { adminAutoresearch } = await signedIn();
    const sampleSub = {
      id: 'sub-1',
      category: 'code_clause' as const,
      target: 'NBR 6118:2023 §17.4.2',
      inputs: 'bw = 300 mm, d = 600 mm',
      expected_vs_actual: 'Discontinuity at fck = 35 MPa',
      contact_email: 'eng@studio.com.br',
      locale: 'pt',
      status: 'pending' as const,
      admin_notes: '',
      linked_run_id: null,
      linked_run: null,
      reviewed_by: null,
      reviewed_at: null,
      inserted_at: '2026-12-08T15:00:00Z',
      updated_at: '2026-12-08T15:00:00Z',
    };

    on('GET /autoresearch/submissions?status=pending&limit=20&offset=0', () =>
      json(200, { data: [sampleSub], meta: { total: 1, limit: 20, offset: 0 } }),
    );
    await adminAutoresearch.loadSubmissions();
    expect(adminAutoresearch.submissions).toHaveLength(1);
    expect(adminAutoresearch.submissions[0].target).toContain('NBR 6118');

    on('PATCH /autoresearch/submissions/sub-1', () =>
      json(200, { data: { ...sampleSub, status: 'triaged', admin_notes: 'Confirmed edition' } }),
    );
    on('GET /autoresearch/submissions?status=pending&limit=20&offset=0', () =>
      json(200, { data: [], meta: { total: 0, limit: 20, offset: 0 } }),
    );
    on('GET /autoresearch', () => json(200, { data: OVERVIEW }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));

    const triaged = await adminAutoresearch.triageSubmission('sub-1', { status: 'triaged', admin_notes: 'Confirmed edition' });
    expect(triaged?.status).toBe('triaged');

    on('POST /autoresearch/submissions/sub-1/promote', () =>
      json(201, {
        data: {
          submission: { ...sampleSub, status: 'queued', linked_run_id: 'run-1' },
          run: SAMPLE_RUN,
        },
      }),
    );
    on('GET /autoresearch/submissions?status=pending&limit=20&offset=0', () =>
      json(200, { data: [], meta: { total: 0, limit: 20, offset: 0 } }),
    );
    on('GET /autoresearch', () => json(200, { data: OVERVIEW }));
    on('GET /autoresearch/runs?limit=25&offset=0', () => json(200, { data: [SAMPLE_RUN], meta: { total: 1, limit: 25, offset: 0 } }));
    on('GET /autoresearch/runs?status=running&limit=25&offset=0', () => json(200, { data: [], meta: { total: 0, limit: 25, offset: 0 } }));
    on('GET /autoresearch/runs?status=queued&limit=50&offset=0', () => json(200, { data: [SAMPLE_RUN], meta: { total: 1, limit: 50, offset: 0 } }));

    const promoted = await adminAutoresearch.promoteSubmission('sub-1', { problem: 'OP-07', preset: 'openrouter-qwen-coder' });
    expect(promoted?.run.id).toBe('run-1');
    expect(promoted?.submission.linked_run_id).toBe('run-1');
  });
});
