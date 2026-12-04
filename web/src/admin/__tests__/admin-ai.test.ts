import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AdminAiProvider, AdminAiSummaryRow } from '../../lib/api/admin';
import { aiTotals, aiTotalsByModel, perMillionTokens } from '../ai-totals';

const SESSION = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Stabileo Admin', company: null, job_title: null, country: null, locale: 'en', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};

const row = (patch: Partial<AdminAiSummaryRow>): AdminAiSummaryRow => ({
  day: '2026-12-04', provider: 'anthropic', model: 'claude-opus-5-5', requests: 0, failed: 0, input_tokens: 0, output_tokens: 0, provider_cost_micros: 0, charged_micros: 0, ...patch,
});

const SUMMARY: AdminAiSummaryRow[] = [
  row({ requests: 3, failed: 1, input_tokens: 900, output_tokens: 300, provider_cost_micros: 200_000, charged_micros: 260_000 }),
  row({ day: '2026-12-03', requests: 2, input_tokens: 100, output_tokens: 50, provider_cost_micros: 100_000, charged_micros: 130_000 }),
  row({ model: 'claude-sonnet-5-5', requests: 7, input_tokens: 70, output_tokens: 7, provider_cost_micros: 10_000, charged_micros: 13_000 }),
];

const opus = { id: 'claude-opus-5-5', input: 4_000_000, cached_input: 200_000, cache_write: 5_000_000, output: 20_000_000 };
const sonnet = { id: 'claude-sonnet-5-5', input: 2_000_000, cached_input: 100_000, cache_write: 2_500_000, output: 10_000_000 };
const providers = (model: string): AdminAiProvider[] => [
  { id: 'anthropic', available: true, model, models: [opus, sonnet] },
  { id: 'openai', available: false, model: 'gpt-6-astra', models: [{ id: 'gpt-6-astra', input: 10_000_000, cached_input: 1_000_000, cache_write: 10_000_000, output: 50_000_000 }] },
];

const USER = { id: 'u1', email: 'ada@example.com', name: 'Ada', balance_micros: 9_500_000, requests: 12, charged_micros: 500_000, paid_cents: 1000, last_request_at: '2026-12-04T12:00:00Z' };
const PAYMENT = { id: 'p1', account_id: 'u1', email: 'ada@example.com', source: 'stripe', amount_cents: 1000, currency: 'usd', status: 'paid', refunded_cents: 0, paid_at: '2026-12-04T12:00:00Z', inserted_at: '2026-12-04T11:59:00Z' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let seen: { route: string; body: unknown }[];
let modelAnswer: () => Response;

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  seen = [];
  modelAnswer = () => json(200, { data: providers('claude-sonnet-5-5') });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://localhost:4100/api/v1/admin', '')}`;
    seen.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (route === 'POST /auth/login') return json(200, SESSION);
    if (route === 'GET /ai/summary') return json(200, { data: SUMMARY });
    if (route === 'GET /ai/models') return json(200, { data: providers('claude-opus-5-5') });
    if (route === 'PUT /ai/models/anthropic') return modelAnswer();
    if (route.startsWith('GET /ai/accounts')) return json(200, { data: [USER], meta: { total: 1, limit: 50, offset: 0 } });
    if (route.startsWith('GET /ai/payments')) return json(200, { data: [PAYMENT], meta: { total: 1, limit: 50, offset: 0 } });
    throw new Error(`unexpected request ${route}`);
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function signedIn() {
  vi.resetModules();
  await import('../../lib/i18n/full-dictionaries');
  const { adminAuth } = await import('../admin-auth.svelte');
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  seen = [];
  return import('../admin-ai.svelte');
}

describe('AI usage totals', () => {
  it('adds every row up', () => {
    expect(aiTotals(SUMMARY)).toEqual({ requests: 12, failed: 1, inputTokens: 1070, outputTokens: 357, costMicros: 310_000, chargedMicros: 403_000 });
    expect(aiTotals([])).toEqual({ requests: 0, failed: 0, inputTokens: 0, outputTokens: 0, costMicros: 0, chargedMicros: 0 });
  });

  it('groups the days of one model, most requests first', () => {
    expect(aiTotalsByModel(SUMMARY)).toEqual([
      { provider: 'anthropic', model: 'claude-sonnet-5-5', requests: 7, failed: 0, inputTokens: 70, outputTokens: 7, costMicros: 10_000, chargedMicros: 13_000 },
      { provider: 'anthropic', model: 'claude-opus-5-5', requests: 5, failed: 1, inputTokens: 1000, outputTokens: 350, costMicros: 300_000, chargedMicros: 390_000 },
    ]);
  });

  it('writes a price per million tokens in dollars', () => {
    expect(perMillionTokens(4_000_000)).toBe('$4.00');
    expect(perMillionTokens(200_000)).toBe('$0.20');
  });
});

describe('the admin AI stores', () => {
  it('loads the summary and the providers', async () => {
    const { adminAiOverview } = await signedIn();
    await adminAiOverview.load();

    expect(adminAiOverview.summary).toEqual(SUMMARY);
    expect(adminAiOverview.providers).toEqual(providers('claude-opus-5-5'));
    expect(adminAiOverview.error).toBeNull();
    expect(seen.map((s) => s.route).sort()).toEqual(['GET /ai/models', 'GET /ai/summary']);
  });

  it('changes a provider\'s model and keeps what the server answers', async () => {
    const { adminAiOverview } = await signedIn();
    await adminAiOverview.load();
    seen = [];

    await adminAiOverview.setModel('anthropic', 'claude-sonnet-5-5');

    expect(seen).toEqual([{ route: 'PUT /ai/models/anthropic', body: { model: 'claude-sonnet-5-5' } }]);
    expect(adminAiOverview.providers[0].model).toBe('claude-sonnet-5-5');
    expect(adminAiOverview.saving).toBeNull();
    expect(adminAiOverview.error).toBeNull();
  });

  it('keeps the model it had when the change is refused', async () => {
    const { adminAiOverview } = await signedIn();
    await adminAiOverview.load();
    modelAnswer = () => json(422, { error: 'validation_error', message: 'Validation failed', details: { model: ['is not offered'] } });

    await adminAiOverview.setModel('anthropic', 'nope');

    expect(adminAiOverview.providers[0].model).toBe('claude-opus-5-5');
    expect(adminAiOverview.error).toMatchObject({ status: 422, details: { model: ['is not offered'] } });
    expect(adminAiOverview.saving).toBeNull();
  });

  it('lists people and payments with their filters', async () => {
    const { adminAiUsers, adminAiPayments } = await signedIn();

    await adminAiUsers.load({ search: 'ada', paid: 'true', sort_by: 'balance_micros', sort_dir: 'desc', offset: 0 });
    await adminAiPayments.load({ status: 'paid', offset: 0 });

    expect(seen.map((s) => s.route)).toEqual([
      'GET /ai/accounts?limit=50&offset=0&search=ada&paid=true&sort_by=balance_micros&sort_dir=desc',
      'GET /ai/payments?limit=50&offset=0&status=paid',
    ]);
    expect(adminAiUsers.rows).toEqual([USER]);
    expect(adminAiUsers.total).toBe(1);
    expect(adminAiPayments.rows).toEqual([PAYMENT]);
  });
});

describe('the admin AI page', () => {
  it('shows the totals, each provider\'s model, the people and the payments', async () => {
    const { adminAiOverview, adminAiUsers, adminAiPayments } = await signedIn();
    await Promise.all([adminAiOverview.load(), adminAiUsers.load(), adminAiPayments.load()]);
    const { render } = await import('svelte/server');
    const { default: AiPage } = await import('../AiPage.svelte');
    const body = render(AiPage).body;

    expect(body).toMatch(/data-testid="admin-ai-requests"[^>]*>12</);
    expect(body).toMatch(/data-testid="admin-ai-failed"[^>]*>1</);
    expect(body).toMatch(/data-testid="admin-ai-cost"[^>]*>\$0\.31</);
    expect(body).toMatch(/data-testid="admin-ai-charged"[^>]*>\$0\.403</);
    expect(body).toMatch(/data-testid="admin-ai-margin"[^>]*>\$0\.093</);
    expect(body).toContain('No key on the server');
    expect(body).toContain('$4.00');
    expect(body).toContain('$20.00');
    expect(body).toContain('ada@example.com');
    expect(body).toContain('$9.50');
    expect(body).toContain('$10.00');
    expect(body.match(/data-testid="admin-ai-user-row"/g)).toHaveLength(1);
    expect(body.match(/data-testid="admin-ai-payment-row"/g)).toHaveLength(1);
    expect(body.match(/data-testid="admin-ai-model-row"/g)).toHaveLength(2);
  });
});
