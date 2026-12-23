import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminFeedback } from '../../lib/api/admin';

const SESSION = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Stabileo Admin', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};

const REQUEST: AdminFeedback = {
  id: 'f1',
  kind: 'ai_tokens',
  message: 'Pido tokens de prueba para Stabileo AI.',
  contact_email: null,
  page: '/app/pro',
  app_version: '1.0.0',
  user_agent: null,
  model_link: null,
  status: 'new',
  account: { id: 'u1', email: 'ada@example.com', name: 'Ada' },
  inserted_at: '2026-12-10T15:00:00Z',
  updated_at: '2026-12-10T15:00:00Z',
};

const ENTRY = { id: 'e1', kind: 'admin_grant', amount_micros: 5_000_000, balance_after_micros: 5_000_000, ai_request_id: null, admin_id: 'a0', note: 'x', inserted_at: '2026-12-10T16:00:00Z' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let seen: { route: string; body: unknown }[];
let statusAnswer: () => Response;

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  seen = [];
  statusAnswer = () => json(200, { data: { ...REQUEST, status: 'done' } });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://localhost:4100/api/v1/admin', '')}`;
    seen.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (route === 'POST /auth/login') return json(200, SESSION);
    if (route === 'POST /ai/accounts/u1/grants') return json(201, { data: ENTRY });
    if (route === 'PUT /insights/feedback/f1') return statusAnswer();
    throw new Error(`unexpected request ${route}`);
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function signedIn() {
  vi.resetModules();
  await import('../../lib/i18n/full-dictionaries');
  const { i18n } = await import('../../lib/i18n');
  i18n.locale = 'es';
  const { adminAuth } = await import('../admin-auth.svelte');
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  seen = [];
  return import('../feedback-ai-grant');
}

describe('granting the tokens someone asked for', () => {
  it('adds the balance to the sender with a note naming the request, then closes it', async () => {
    const { grantRequestedTokens } = await signedIn();

    const { entry, closeError } = await grantRequestedTokens(REQUEST, 5_000_000);

    expect(entry.balance_after_micros).toBe(5_000_000);
    expect(closeError).toBeNull();
    expect(seen).toEqual([
      { route: 'POST /ai/accounts/u1/grants', body: { amount_micros: 5_000_000, note: 'Tokens de prueba pedidos el 2026-12-10' } },
      { route: 'PUT /insights/feedback/f1', body: { status: 'done' } },
    ]);
  });

  it('leaves a request that is already closed alone', async () => {
    const { grantRequestedTokens } = await signedIn();

    await grantRequestedTokens({ ...REQUEST, status: 'done' }, 1_000_000);

    expect(seen.map((s) => s.route)).toEqual(['POST /ai/accounts/u1/grants']);
  });

  it('reports a failed close without hiding the grant that went through', async () => {
    const { grantRequestedTokens } = await signedIn();
    statusAnswer = () => json(422, { error: 'validation_error', message: 'Validation failed', details: { account_id: ['already has an open AI balance request'] } });

    const { entry, closeError } = await grantRequestedTokens(REQUEST, 5_000_000);

    expect(entry.id).toBe('e1');
    expect(closeError).toMatchObject({ status: 422 });
  });

  it('sends nothing without an account or a positive whole amount', async () => {
    const { grantRequestedTokens } = await signedIn();

    await expect(grantRequestedTokens({ ...REQUEST, account: null }, 1_000_000)).rejects.toThrow();
    await expect(grantRequestedTokens(REQUEST, 0)).rejects.toThrow();
    await expect(grantRequestedTokens(REQUEST, -1_000_000)).rejects.toThrow();
    await expect(grantRequestedTokens(REQUEST, 1.5)).rejects.toThrow();
    expect(seen).toEqual([]);
  });
});
