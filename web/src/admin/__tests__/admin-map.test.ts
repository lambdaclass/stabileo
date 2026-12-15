import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AdminSession, UserMap } from '../../lib/api/admin';

const SESSION: AdminSession = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Admin', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};

const MAP: UserMap = {
  basis: 'last',
  total: 4,
  located: 3,
  geo: 'ready',
  countries: [{ country: 'AR', count: 2 }, { country: 'US', count: 1 }],
  cities: [{ country: 'AR', region: 'Buenos Aires', city: 'La Plata', lat: -34.92, lon: -57.95, count: 2 }],
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

let answers: Response[];
let urls: string[];

async function signedIn() {
  vi.resetModules();
  const { adminAuth } = await import('../admin-auth.svelte');
  const { adminMap } = await import('../admin-map.svelte');
  answers.push(json(200, SESSION));
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  urls = [];
  return adminMap;
}

beforeEach(() => {
  answers = [];
  urls = [];
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url.replace('http://localhost:4100/api/v1/admin', ''));
    const next = answers.shift();
    if (!next) throw new Error(`unexpected request ${url}`);
    return next;
  }));
});

afterEach(() => vi.unstubAllGlobals());

describe('the admin map store', () => {
  it('loads the map for the filters asked for', async () => {
    const adminMap = await signedIn();
    answers.push(json(200, { data: MAP }));

    const pending = adminMap.load({ basis: 'last', active_within: 7 });
    expect(adminMap.loading).toBe(true);
    await pending;

    expect(urls).toEqual(['/users/map?active_within=7&basis=last']);
    expect(adminMap.loading).toBe(false);
    expect(adminMap.data).toEqual(MAP);
    expect(adminMap.error).toBeNull();
  });

  it('keeps the last map and records the error when a load fails', async () => {
    const adminMap = await signedIn();
    answers.push(json(200, { data: MAP }));
    await adminMap.load({});
    answers.push(json(500, { error: 'internal', message: 'boom' }));

    await adminMap.load({ basis: 'signup' });

    expect(adminMap.data).toEqual(MAP);
    expect(adminMap.error).toBeTruthy();
    expect(adminMap.loading).toBe(false);
  });

  it('an answer that arrives after a newer request is dropped', async () => {
    const adminMap = await signedIn();
    let release!: (r: Response) => void;
    answers.push(new Promise<Response>((r) => (release = r)) as unknown as Response);
    const older = adminMap.load({ active_within: 1 });
    answers.push(json(200, { data: { ...MAP, total: 9 } }));
    await adminMap.load({ active_within: 30 });

    release(json(200, { data: { ...MAP, total: 1 } }));
    await older;

    expect(adminMap.data?.total).toBe(9);
  });

  it('reset forgets everything', async () => {
    const adminMap = await signedIn();
    answers.push(json(200, { data: MAP }));
    await adminMap.load({});

    adminMap.reset();

    expect(adminMap.data).toBeNull();
    expect(adminMap.error).toBeNull();
    expect(adminMap.loading).toBe(false);
  });
});
