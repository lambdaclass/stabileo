import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SESSION = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Stabileo Admin', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};

const ENTRY = { id: 'e1', kind: 'admin_grant', amount_micros: 2_500_000, balance_after_micros: 2_500_000, ai_request_id: null, admin_id: 'a0', note: 'x', inserted_at: '2026-12-10T16:00:00Z' };
const FEEDBACK = { id: 'f1', kind: 'ai_tokens', message: 'm', contact_email: null, page: null, app_version: null, user_agent: null, model_link: null, status: 'done', account: null, inserted_at: '2026-12-10T15:00:00Z', updated_at: '2026-12-10T15:00:00Z' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let seen: { route: string; body: unknown }[];
let closeAnswer: () => Response;

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  seen = [];
  closeAnswer = () => json(200, { data: FEEDBACK });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://localhost:4100/api/v1/admin', '')}`;
    seen.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined });
    if (route === 'POST /auth/login') return json(200, SESSION);
    if (route === 'POST /ai/accounts/u1/grants') return json(201, { data: ENTRY });
    if (route === 'PUT /insights/feedback/f1') return closeAnswer();
    throw new Error(`unexpected request ${route}`);
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function signedIn() {
  vi.resetModules();
  const { adminAuth } = await import('../admin-auth.svelte');
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  seen = [];
  return import('../ai-balance-action');
}

describe('changing an account\'s AI balance from the admin', () => {
  it('adds tokens as micros with the note, and leaves an account without a request alone', async () => {
    const { changeBalance } = await signedIn();
    const { entry, closeError } = await changeBalance({ id: 'u1' }, 'add', -150, 'lower');
    expect(entry).toEqual(ENTRY);
    expect(closeError).toBeNull();
    expect(seen).toEqual([{ route: 'POST /ai/accounts/u1/grants', body: { amount_micros: -1_500_000, note: 'lower' } }]);
  });

  it('sets the balance to a number of tokens, then closes the open request', async () => {
    const { changeBalance } = await signedIn();
    await changeBalance({ id: 'u1', request_id: 'f1', balance_micros: 0 }, 'set', 250, 'trial');
    expect(seen).toEqual([
      { route: 'POST /ai/accounts/u1/grants', body: { target_micros: 2_500_000, note: 'trial' } },
      { route: 'PUT /insights/feedback/f1', body: { status: 'done' } },
    ]);
  });

  it('records nothing when the balance is already the target, and still closes the request', async () => {
    const { changeBalance } = await signedIn();
    const { entry } = await changeBalance({ id: 'u1', request_id: 'f1', balance_micros: 2_500_000 }, 'set', 250, 'trial');
    expect(entry).toBeNull();
    expect(seen).toEqual([{ route: 'PUT /insights/feedback/f1', body: { status: 'done' } }]);
  });

  it('keeps the change when closing the request fails, and says so', async () => {
    closeAnswer = () => json(500, { error: 'internal', message: 'boom' });
    const { changeBalance } = await signedIn();
    const { entry, closeError } = await changeBalance({ id: 'u1', request_id: 'f1' }, 'add', 250, 'trial');
    expect(entry).toEqual(ENTRY);
    expect(closeError).toMatchObject({ status: 500 });
  });

  it('refuses zero to add, a negative target and fractions before any request', async () => {
    const { changeBalance } = await signedIn();
    await expect(changeBalance({ id: 'u1' }, 'add', 0, 'n')).rejects.toThrow();
    await expect(changeBalance({ id: 'u1' }, 'set', -1, 'n')).rejects.toThrow();
    await expect(changeBalance({ id: 'u1' }, 'set', 1.5, 'n')).rejects.toThrow();
    expect(seen).toEqual([]);
  });
});
