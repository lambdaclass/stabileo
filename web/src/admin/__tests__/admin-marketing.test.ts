import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AdminSession } from '../../lib/api/admin';

const SESSION: AdminSession = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Admin', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type Route = (body: unknown) => Response;
let routes: Map<string, Route[]>;
let seen: { route: string; body: unknown }[];
let storage: Map<string, string>;

function on(route: string, ...responses: Route[]) {
  routes.set(route, [...(routes.get(route) ?? []), ...responses]);
}

const SETTINGS = {
  meta_pixel_id: '123456789',
  gtm_container_id: null,
  meta_capi_access_token: true,
  meta_capi_test_event_code: null,
};

async function signedIn() {
  vi.resetModules();
  const { adminAuth } = await import('../admin-auth.svelte');
  const marketing = await import('../admin-marketing.svelte');
  on('POST /auth/login', () => json(200, SESSION));
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  seen = [];
  return marketing;
}

beforeEach(() => {
  routes = new Map();
  seen = [];
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace(/^http:\/\/localhost:\d+\/api\/v1\/admin/, '')}`;
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body));
    seen.push({ route, body });
    const next = routes.get(route)?.shift();
    if (!next) throw new Error(`unexpected request ${route}`);
    return next(body);
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin marketing', () => {
  it('loads the advertising settings, read-only, with the token only as set or not', async () => {
    const { marketingSettings } = await signedIn();
    on('GET /marketing/settings', () => json(200, { data: SETTINGS }));
    await marketingSettings.load();
    expect(marketingSettings.settings).toEqual(SETTINGS);
    expect(seen.map((r) => r.route)).toEqual(['GET /marketing/settings']);
  });

  it('asks for the accounts the ads brought over the chosen period, and forgets them on reset', async () => {
    const { adAccounts } = await signedIn();
    on('GET /marketing/ad-accounts?from=2026-12-01&to=2026-12-21', () => json(200, { data: { totals: { accounts: 3 }, accounts: [{ id: 'x', email: 'x@y.z' }] } }));
    await adAccounts.load({ from: '2026-12-01', to: '2026-12-21' });
    expect(seen.map((r) => r.route)).toEqual(['GET /marketing/ad-accounts?from=2026-12-01&to=2026-12-21']);
    expect(adAccounts.data?.accounts[0].email).toBe('x@y.z');
    adAccounts.reset();
    expect(adAccounts.data).toBeNull();
  });

  it('keeps the error when the accounts cannot be read', async () => {
    const { adAccounts } = await signedIn();
    on('GET /marketing/ad-accounts?days=30', () => json(422, { error: 'validation_error', message: 'Validation failed', details: { period: ['bad'] } }));
    await adAccounts.load({ days: 30 });
    expect(adAccounts.data).toBeNull();
    expect(adAccounts.error).toBeTruthy();
  });

  it('a slower answer for an older period never replaces the newer one', async () => {
    const { acquisition } = await signedIn();
    let release: (r: Response) => void = () => {};
    on('GET /marketing/acquisition?days=30', () => new Promise<Response>((r) => (release = r)) as unknown as Response);
    on('GET /marketing/acquisition?days=7', () => json(200, { data: { totals: { accounts: 7 } } }));
    const older = acquisition.load(30);
    await acquisition.load(7);
    release(json(200, { data: { totals: { accounts: 30 } } }));
    await older;
    expect(acquisition.days).toBe(7);
    expect(acquisition.data?.totals.accounts).toBe(7);
  });

  it('the acquisition report follows its period', async () => {
    const { acquisition } = await signedIn();
    on('GET /marketing/acquisition?days=90', () => json(200, { data: { totals: { accounts: 4 } } }));
    await acquisition.load(90);
    expect(acquisition.days).toBe(90);
    expect(acquisition.data?.totals.accounts).toBe(4);
  });

  it('spend: lists, adds, imports, deletes and asks Meta to sync, with the admin bearer', async () => {
    await signedIn();
    const { marketingAdminApi } = await import('../../lib/api/marketing-admin');
    const line = { id: 's1', source: 'manual', channel: 'google', campaign: 'Search', ad_set: null, ad: null, day_from: '2026-11-01', day_to: '2026-11-30', amount: '250.00', currency: 'USD', inserted_at: '2026-12-01T00:00:00Z' };
    on('GET /marketing/spend?limit=50', () => json(200, { data: [line], meta: { total: 1, limit: 50, offset: 0 } }));
    on('POST /marketing/spend', () => json(201, { data: line }));
    on('POST /marketing/spend/import', () => json(200, { data: { lines: 3 } }));
    on('DELETE /marketing/spend/s1', () => json(200, { data: line }));
    on('POST /marketing/spend/sync', () => json(202, { data: { queued: true, days: 30 } }));

    expect((await marketingAdminApi.listSpend({ limit: 50 })).data).toEqual([line]);
    await marketingAdminApi.createSpend({ channel: 'google', campaign: 'Search', day_from: '2026-11-01', day_to: '2026-11-30', amount: '250.00', currency: 'USD' });
    expect(await marketingAdminApi.importSpend('csv', 'meta')).toEqual({ lines: 3 });
    await marketingAdminApi.deleteSpend('s1');
    expect(await marketingAdminApi.syncSpend()).toEqual({ queued: true, days: 30 });

    expect(seen.map((r) => r.route)).toEqual(['GET /marketing/spend?limit=50', 'POST /marketing/spend', 'POST /marketing/spend/import', 'DELETE /marketing/spend/s1', 'POST /marketing/spend/sync']);
    expect(seen[2].body).toEqual({ csv: 'csv', channel: 'meta' });
    expect(seen[4].body).toEqual({ days: 30 });
  });
});
