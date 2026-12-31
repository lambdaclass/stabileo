import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiProviderAlertKinds, alert, atRisk, card, NOW, status } from './provider-fixtures';
import { providerCopy } from '../provider-copy';
import { alertText, dailySpend, duration, meterTone, outlookText, percent, reserveMark } from '../provider-text';
import type { AiProviderStatus } from '../../lib/api/admin';

const M = 1_000_000;
const EN = providerCopy('en');
const LEVELS = [70, 85, 95];

const SESSION = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@example.com', name: 'Admin', company: null, job_title: null, country: null, locale: 'en', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};
const json = (code: number, body: unknown) => new Response(JSON.stringify(body), { status: code, headers: { 'Content-Type': 'application/json' } });

let seen: { route: string; body: unknown }[];
let answer: (route: string) => Response;

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  seen = [];
  answer = () => json(200, { data: status() });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('http://localhost:4100/api/v1/admin', '')}`;
    if (route === 'POST /auth/login') return json(200, SESSION);
    seen.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return answer(route);
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function signedIn() {
  const { adminAuth } = await import('../admin-auth.svelte');
  await adminAuth.login({ email: 'admin@example.com', password: 'pw' });
  return (await import('../admin-provider.svelte')).adminProvider;
}

async function shown(data: AiProviderStatus): Promise<string> {
  answer = () => json(200, { data });
  const store = await signedIn();
  await store.load();
  const { render } = await import('svelte/server');
  const { default: Page } = await import('../ProviderPage.svelte');
  return render(Page).body.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
}

const text = (body: string, id: string) => new RegExp(`data-testid="${id}"[^>]*>([\\s\\S]*?)</`).exec(body)?.[1]?.trim();

describe('the texts', () => {
  it('are complete in the three languages, with the same placeholders', () => {
    const flat = (o: unknown, at = ''): [string, string][] =>
      typeof o === 'string' ? [[at, o]] : Object.entries(o as object).flatMap(([k, v]) => flat(v, `${at}.${k}`));
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    const base = new Map(flat(EN));
    for (const locale of ['es', 'pt']) {
      const other = new Map(flat(providerCopy(locale)));
      expect([...other.keys()].sort()).toEqual([...base.keys()].sort());
      for (const [key, value] of other) expect(`${key} ${holes(value)}`).toBe(`${key} ${holes(base.get(key)!)}`);
    }
    expect(providerCopy('es-AR')).toBe(providerCopy('es'));
    expect(providerCopy('ja')).toBe(EN);
  });

  it('say every kind of alert with its figures and leave no gap', () => {
    const details = { used_percent: 86.46, limit_micros: 250 * M, remaining_micros: 34 * M, reserve_micros: 40 * M, hours_left: 60, balance_micros: 5 * M, requests: 3, category: 'account_credits', last_hour_micros: 9 * M, usual_hour_micros: M, expires_at: NOW, reason: 'period_cap' };
    for (const kind of AiProviderAlertKinds) for (const level of [0, 1, 2, 85, 100]) {
      const said = alertText(EN, alert({ kind, level, details }));
      expect(said, `${kind} ${level}`).not.toMatch(/[{}—]|undefined|NaN/);
    }
    expect(alertText(EN, alert({ details }))).toBe('86.4 % of the $250.00 limit is used. $34.00 left.');
    expect(alertText(EN, alert({ level: 100, details }))).toContain('has run out');
    expect(alertText(EN, alert({ kind: 'balance', level: 2, details: { declared: true } }))).toBe('The account was declared out of credit.');
  });
});

describe('the figures', () => {
  it('never read as used up before they are', () => {
    expect(percent(99.96)).toBe('99.9');
    expect(percent(100)).toBe('100');
  });

  it('say how long it lasts only when that is known', () => {
    const outlook = card().outlook;
    const said = (patch: object, limit = card().limit) => outlookText(EN, card({ limit, outlook: { ...outlook, ...patch } }));
    expect(said({})).toBe('At the current pace it lasts until it renews.');
    expect(said({ before_reset: true, hours_left: 6.1 })).toBe('At the current pace it runs out in 6 h, before it renews.');
    expect(said({ before_reset: null, hours_left: 72 })).toBe('At the current pace it lasts 3 days.');
    expect(said({ rate_micros: null, hours_left: null, before_reset: null })).toBe(EN.outlookNoData);
    expect(said({ rate_micros: 0, hours_left: null, before_reset: null })).toBe(EN.outlookNoSpend);
    expect(said({}, { ...card().limit!, remaining_micros: 0 })).toBe(EN.outlookOut);
    expect(duration(EN, 0.2)).toBe('1 h');
  });

  it('mark where the reserve starts, within the meter', () => {
    const reserved = (reserve_micros: number, limit_micros = 250 * M) => reserveMark(card({ limit: { ...card().limit!, limit_micros }, outlook: { ...card().outlook, reserve_micros } }));
    expect(reserved(50 * M)).toBe(80);
    expect(reserved(400 * M)).toBe(0);
    expect(reserved(M, 0)).toBeNull();
    expect(reserveMark(card({ limit: null }))).toBeNull();
  });

  it('turn red when what is left is within the reserve, whatever the percentage', () => {
    const tone = (used_percent: number, remaining: number) => meterTone(card({ limit: { ...card().limit!, used_percent, remaining_micros: remaining * M } }), LEVELS);
    expect(tone(37, 157)).toBe('ok');
    expect(tone(72, 70)).toBe('warn');
    expect(tone(96, 30)).toBe('bad');
    expect(tone(72, 19)).toBe('bad');
  });

  it('give the last thirty days, with zeros where nothing was read', () => {
    const days = dailySpend(card({ days: [{ date: '2026-12-29', micros: 5 }] }), NOW);
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ date: '2026-12-01', micros: 0 });
    expect(days.slice(-2)).toEqual([{ date: '2026-12-29', micros: 5 }, { date: '2026-12-30', micros: 0 }]);
  });
});

describe('the page', () => {
  it('shows each environment by its name with its own figures, and the balance once', async () => {
    const body = await shown(status());
    const production = body.slice(body.indexOf('admin-provider-production'), body.indexOf('admin-provider-staging'));
    const staging = body.slice(body.indexOf('admin-provider-staging'));
    expect(text(production, 'admin-provider-left')).toBe('$157.50');
    expect(text(production, 'admin-provider-spent-month')).toBe('$92.50');
    expect(text(production, 'admin-provider-used')).toBe('37 % used');
    expect(text(staging, 'admin-provider-left')).toBe('$5.10');
    expect(body.match(/admin-provider-balance/g)).toHaveLength(1);
    expect(text(body, 'admin-provider-balance')).toBe('$612.40');
    expect(body).toContain('Nothing at risk right now.');
    expect(body).toContain('Coverage: 12 of 12');
  });

  it('puts the risk first: what happens, whether anyone was told, and what is missing', async () => {
    const body = await shown(atRisk());
    expect(body.indexOf('admin-provider-alert-usage')).toBeLessThan(body.indexOf('admin-provider-production'));
    expect(body).toContain('4 requests refused over our account: key’s limit reached.');
    expect(body).toContain('Not sent: no channel');
    expect(body).toContain('Could not be sent');
    expect(body).toContain('Account balance not available');
    expect(body).not.toContain('admin-provider-balance');
    expect(body).toContain('Staging is not connected to this site.');
    expect(body).toContain('Coverage: 3 of 12');
    expect(body).toMatch(/data-testid="admin-provider-cover-heartbeat" data-met="false"/);
    expect(body).toMatch(/disabled[^>]*data-testid="admin-provider-test"/);
  });

  it('keeps showing the last figures of a staging that stopped answering, as old', async () => {
    const peer = status().peer!;
    const body = await shown(status({ peer: { ...peer, state: 'stale' } }));
    expect(body.slice(body.indexOf('admin-provider-staging'))).toContain('Figures are old');
  });

  it('says it when there is no key, no reading or no limit', async () => {
    expect(await shown(status({ available: false, own: null, peer: null }))).toContain('has no OpenRouter key');
    const waiting = await shown(status({ own: card({ state: 'waiting', taken_at: null, spent: null, limit: null, key_limit: null, days: [] }), peer: null }));
    expect(waiting).toContain('Waiting for a reading');
    expect(waiting).not.toContain('$0.00');
    expect(await shown(status({ own: card({ limit: null, key_limit: null }), peer: null }))).toContain('No limit');
  });
});

describe('the store', () => {
  it('sends each change to its own address and shows what comes back', async () => {
    const store = await signedIn();
    await store.load();
    answer = () => json(200, { data: atRisk() });
    expect(await store.refresh()).toBeNull();
    expect(store.status?.alerts).toHaveLength(4);
    await store.save('settings', { levels: [60, 80, 90] });
    await store.acknowledge('a1');
    await store.testChannel();
    expect(seen).toEqual([
      { route: 'GET /ai/provider', body: undefined },
      { route: 'POST /ai/provider/refresh', body: undefined },
      { route: 'PUT /ai/provider/settings', body: { levels: [60, 80, 90] } },
      { route: 'POST /ai/provider/alerts/a1/acknowledge', body: undefined },
      { route: 'POST /ai/provider/channel/test', body: undefined },
    ]);
  });

  it('answers the error of a change and keeps the figures it had', async () => {
    const store = await signedIn();
    await store.load();
    answer = () => json(502, { error: 'ai_channel_failed', message: 'x' });
    const error = await store.testChannel();
    const { providerErrorText } = await import('../provider-error');
    expect(providerErrorText(error, EN)).toBe('The channel did not take the message.');
    expect(store.status?.own?.limit?.remaining_micros).toBe(157.5 * M);
    expect(store.busy).toBeNull();
  });

  it('a failed load is told and does not empty the page', async () => {
    const store = await signedIn();
    await store.load();
    answer = () => json(500, {});
    await store.load();
    expect(store.error).toBeTruthy();
    expect(store.status).not.toBeNull();
    store.reset();
    expect(store.status).toBeNull();
    expect(store.error).toBeNull();
  });

  it('a slow load does not overwrite a newer change', async () => {
    const store = await signedIn();
    let release!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => (init.method === 'GET' ? new Promise<Response>((r) => { release = r; }) : json(200, { data: atRisk() }))));
    const slow = store.load();
    await store.refresh();
    release(json(200, { data: status() }));
    await slow;
    expect(store.status?.alerts).toHaveLength(4);
  });
});
