import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Account, Session } from '../../api/auth';

const ADA: Account = {
  id: '6f1c2c0e-0000-4000-8000-000000000001',
  email: 'ada@example.invalid',
  name: 'Ada',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: null,
  inserted_at: '2026-10-15T12:00:00Z',
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let storage: Map<string, string>;
let seen: { route: string; body: unknown }[];
let routes: Map<string, (() => Response)[]>;

beforeEach(() => {
  storage = new Map([['stabileo-install-id', 'install-0001'], ['stabileo-usage-consent', '{"choice":"denied"}']]);
  seen = [];
  routes = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${new URL(url).pathname}`;
    seen.push({ route, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) });
    const next = routes.get(route)?.shift();
    if (!next) throw new Error(`unexpected request ${route}`);
    return next();
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function signedIn(consents?: Account['consents']) {
  vi.resetModules();
  const { authStore } = await import('../auth.svelte');
  const { usageConsent } = await import('../../telemetry/consent.svelte');
  const account = consents ? { ...ADA, consents } : ADA;
  const s: Session = { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 900, account };
  routes.set('POST /api/v1/auth/google/exchange', [() => json(200, s)]);
  await authStore.signInWithGoogle(() => ({ answer: Promise.resolve({ code: 'c', verifier: 'v' }), cancel: () => {} })).result;
  return { authStore, usageConsent };
}

describe('erasing the account from the profile', () => {
  it('re-authenticates with purpose=reauth, never opening a session', async () => {
    const { authStore } = await signedIn();
    let opened = '';
    const pending = authStore.reauthenticate((url) => { opened = url; return { answer: Promise.resolve({ code: 'r', verifier: 'rv' }), cancel: () => {} }; });
    expect(opened).toMatch(/\/api\/v1\/auth\/google\?purpose=reauth$/);
    await expect(pending.result).resolves.toEqual({ code: 'r', verifier: 'rv' });
    expect(seen.filter((s) => s.route.includes('exchange'))).toHaveLength(1);
  });

  it('sends the code, its verifier and the confirmation, never a browser id, then forgets the account here', async () => {
    const { authStore } = await signedIn();
    const receipt = { reference: 'ABCD-EFGH-JKMN', kind: 'erasure', status: 'executed', received_at: 'x', executed_at: 'x', results: {}, review_reasons: [], pending: ['backups'] };
    routes.set('POST /api/v1/privacy/erasure', [() => json(200, { data: receipt })]);

    const answer = await authStore.eraseAccount({ code: 'r', verifier: 'rv' });

    expect(answer.reference).toBe('ABCD-EFGH-JKMN');
    expect(seen.at(-1)).toEqual({ route: 'POST /api/v1/privacy/erasure', body: { reauth_code: 'r', verifier: 'rv', confirm: true } });
    expect(authStore.account).toBeNull();
    expect(authStore.isAuthenticated).toBe(false);
    expect(storage.has('stabileo-refresh-token')).toBe(false);
    expect(storage.has('stabileo-install-id')).toBe(false);
    expect(storage.get('stabileo-usage-consent')).toBe('{"choice":"denied"}');
  });

  it('forgets which AI tokens the erased account saw, and only those', async () => {
    const { authStore } = await signedIn();
    storage.set('stabileo.ai.tokens-seen', JSON.stringify({ [ADA.id]: 'g1', bob: 'g9' }));
    routes.set('POST /api/v1/privacy/erasure', [() => json(200, { data: { reference: 'ABCD-EFGH-JKMN' } })]);
    await authStore.eraseAccount({ code: 'r', verifier: 'rv' });
    expect(JSON.parse(storage.get('stabileo.ai.tokens-seen')!)).toEqual({ bob: 'g9' });
    expect([...storage.values()].join()).not.toContain(ADA.id);
  });

  it('a refused re-authentication keeps the session and the account', async () => {
    const { authStore } = await signedIn();
    storage.set('stabileo.ai.tokens-seen', JSON.stringify({ [ADA.id]: 'g1' }));
    routes.set('POST /api/v1/privacy/erasure', [() => json(403, { error: 'reauth_required', message: 'x' })]);
    await expect(authStore.eraseAccount({ code: 'bad', verifier: 'v' })).rejects.toMatchObject({ code: 'reauth_required' });
    expect(authStore.account?.id).toBe(ADA.id);
    expect(storage.get('stabileo-refresh-token')).toBe('refresh-1');
    expect(JSON.parse(storage.get('stabileo.ai.tokens-seen')!)).toEqual({ [ADA.id]: 'g1' });
  });
});

describe('usage choices between account and browser', () => {
  const base = { terms: null, terms_current: true, model_research: false };

  it('an account that never decided keeps an explicit, current yes of this browser', async () => {
    storage.set('stabileo-usage-consent', JSON.stringify({ choice: 'granted', version: '2026-12-22' }));
    const { usageConsent } = await signedIn({ ...base, usage_analytics: false, usage_analytics_decided: false });
    expect(usageConsent.choice).toBe('granted');
    expect(seen.some((s) => s.route.includes('/consents'))).toBe(false);
  });

  it('a yes the old sign-up stored by default is no answer, whatever the account says', async () => {
    storage.set('stabileo-usage-consent', '{"choice":"granted"}');
    const { usageConsent } = await signedIn({ ...base, usage_analytics: false, usage_analytics_decided: false });
    expect(usageConsent.choice).toBe('undecided');
  });

  it('an explicit no on the account turns this browser off', async () => {
    storage.set('stabileo-usage-consent', '{"choice":"granted"}');
    const { usageConsent } = await signedIn({ ...base, usage_analytics: false, usage_analytics_decided: true });
    expect(usageConsent.choice).toBe('denied');
  });

  it('a browser yes is never copied onto the account', async () => {
    storage.set('stabileo-usage-consent', '{"choice":"granted"}');
    await signedIn({ ...base, usage_analytics: false, usage_analytics_decided: false });
    expect(seen.map((s) => s.route)).not.toContain('POST /api/v1/auth/consents');
  });
});
