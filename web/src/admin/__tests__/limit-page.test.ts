import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiLimitInput, AiProviderStatus, AuditEntry } from '../../lib/api/admin';
import { ApiError } from '../../lib/api/client';
import { limitCopy } from '../limit-copy';
import { dollarsToMicros, endOfDay, highestRaised, localDate, planLimit } from '../limit-plan';
import { limitErrorText } from '../provider-error';
import { access, atRisk, authorizedRaise, card, limitChange, raise, status } from './provider-fixtures';

const M = 1_000_000;
const EN = limitCopy('en');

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
  await (await signedIn()).load();
  const { render } = await import('svelte/server');
  const { default: Page } = await import('../ProviderPage.svelte');
  return render(Page).body.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
}

const limits = (patch: Partial<AiProviderStatus['limits']>) => status({ limits: { ...status().limits, ...patch } });
const account = status().account;

describe('the texts', () => {
  it('are complete in the three languages, with the same placeholders', () => {
    const flat = (o: unknown, at = ''): [string, string][] =>
      typeof o === 'string' ? [[at, o]] : Object.entries(o as object).flatMap(([k, v]) => flat(v, `${at}.${k}`));
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    const base = new Map(flat(EN));
    for (const locale of ['es', 'pt']) {
      const other = new Map(flat(limitCopy(locale)));
      expect([...other.keys()].sort()).toEqual([...base.keys()].sort());
      for (const [key, value] of other) expect(`${key} ${holes(value)}`).toBe(`${key} ${holes(base.get(key)!)}`);
    }
    expect(limitCopy('es-AR')).toBe(limitCopy('es'));
    expect(limitCopy('ja')).toBe(EN);
  });

  it('say why a change or a raise was refused', () => {
    const said = (code: string, details = {}) => limitErrorText(new ApiError(409, code, 'x', details), EN);
    expect(said('ai_limit_changed')).toContain('Somebody changed the limit meanwhile. Nothing was sent.');
    expect(said('ai_raise_blocked', { reason: ['balance_short'] })).toBe('It would not act as things are now: the account balance does not cover it.');
    expect(said('ai_raise_blocked', { reason: ['new_reason'] })).toBe('It would not act as things are now: —.');
  });
});

describe('an amount', () => {
  it('is whole cents over zero, or nothing', () => {
    expect(dollarsToMicros(300)).toBe(300 * M);
    expect(dollarsToMicros(0.07)).toBe(70_000);
    expect(dollarsToMicros(1234.56)).toBe(1_234_560_000);
    for (const bad of [null, undefined, 0, -1, 10.001, NaN, Infinity, 1_000_000]) expect(dollarsToMicros(bad), String(bad)).toBeNull();
  });
});

describe('the plan of a change', () => {
  const plan = (dollars: number | null, patch = {}, max: number | null = 500 * M, acc = account) => planLimit(card(patch), acc, max, dollars === null ? null : dollars * M);

  it('says what would be left', () => {
    expect(plan(300)).toEqual({ current: 250 * M, used: 92.5 * M, left: 207.5 * M, problem: null, notes: [] });
  });

  it('stops what the server would refuse', () => {
    expect(plan(null).problem).toBe('format');
    expect(plan(250).problem).toBe('same');
    expect(plan(500).problem).toBeNull();
    expect(plan(501).problem).toBe('maximum');
    expect(plan(112).problem).toBe('low');
    expect(plan(112.5).problem).toBeNull();
  });

  it('lets a limit that ran out go up though it stays short, and says so', () => {
    const out = { key_limit: { limit_micros: 250 * M, remaining_micros: -5 * M, reset: 'monthly' as const } };
    expect(plan(260, out)).toMatchObject({ left: 5 * M, problem: null, notes: ['still_short'] });
  });

  it('warns when raising it does not buy more use', () => {
    expect(plan(300, { limit: { ...card().limit!, scope: 'workspace' } }).notes).toEqual(['other_budget']);
    expect(plan(300, {}, 500 * M, { ...account, balance_micros: 150 * M }).notes).toEqual(['balance_short']);
    expect(plan(300, {}, 500 * M, { ...account, balance_micros: null }).notes).toEqual([]);
  });

  it('reaches as high as the cap and the authorised maximum allow', () => {
    expect(highestRaised(250 * M, 50 * M, 120 * M, 0, null)).toBe(350 * M);
    expect(highestRaised(250 * M, 50 * M, 120 * M, 50 * M, null)).toBe(300 * M);
    expect(highestRaised(250 * M, 50 * M, 500 * M, 0, 330 * M)).toBe(300 * M);
    expect(highestRaised(250 * M, 50 * M, 100 * M, 100 * M, 500 * M)).toBe(250 * M);
  });
});

describe('the end of an authorisation', () => {
  const now = new Date(2026, 11, 30, 15).getTime();

  it('is the end of that day where the person is', () => {
    const at = endOfDay('2027-01-20', now)!;
    expect(new Date(at).getTime()).toBe(new Date(2027, 0, 20, 23, 59, 59).getTime());
    expect(localDate(Date.parse(at))).toBe('2027-01-20');
  });

  it('is after today and within ninety days', () => {
    expect(endOfDay('2026-12-31', now)).not.toBeNull();
    expect(endOfDay(localDate(now + 89 * 86_400_000), now)).not.toBeNull();
    for (const bad of ['', '2026-12-30', '2026-12-01', '2027-04-15', '20/01/2027']) expect(endOfDay(bad, now), bad).toBeNull();
  });
});

describe('the page', () => {
  it('offers the change for its own environment only', async () => {
    const body = await shown(status());
    expect(body.match(/admin-limit-edit"/g)).toHaveLength(1);
    expect(body.indexOf('admin-limit-edit"')).toBeLessThan(body.indexOf('admin-provider-staging'));
    expect(body.slice(body.indexOf('admin-provider-staging'))).toContain('Read only');
  });

  it('is read only without a credential or a permission', async () => {
    for (const data of [atRisk(), limits({ access: access({ allowed: false }) })]) {
      const body = await shown(data);
      expect(body).not.toContain('admin-limit-edit"');
      expect(body).toContain('admin-limit-read-only');
    }
  });

  it('holds a new change back while one is not confirmed', async () => {
    const body = await shown(limits({ changes: [limitChange({ status: 'uncertain', requested_micros: 300 * M, previous_micros: 250 * M, settled_at: null })] }));
    expect(body).toMatch(/<button[^>]*disabled[^>]*data-testid="admin-limit-edit"/);
    expect(body).toContain('The change from $250.00 to $300.00 is not confirmed yet.');
  });

  it('lists what became of each change', async () => {
    const body = await shown(limits({ changes: [
      limitChange(),
      limitChange({ id: 'c2', origin: 'automatic', by: null, status: 'refused', failure: 'spike' }),
      limitChange({ id: 'c3', by: null, status: 'failed', failure: 'credential', previous_micros: null }),
    ] }));
    expect(body).toContain('$200.00 → $250.00');
    expect(body).toContain('Not sent: spending has spiked');
    expect(body).toContain('Not made: OpenRouter did not accept the credential');
    expect(body).toContain('No limit → $250.00');
    expect(body).toContain('Deleted account');
  });

  it('says how the automatic raise stands, and shows it only in production', async () => {
    expect(await shown(status())).toMatch(/Automatic raise.*Off/);
    const on = await shown(limits({ raise: authorizedRaise({ raised_micros: 50 * M }) }));
    expect(on).toContain('$50.00 of $100.00 raised this period.');
    const stopped = await shown(limits({ raise: authorizedRaise({ state: 'stopped', reason: 'changed_by_hand' }) }));
    expect(stopped).toContain('Stopped: somebody changed the limit at OpenRouter');
    expect(await shown(limits({ raise: raise({ possible: false }) }))).toContain('AI_LIMIT_AUTO_RAISE=on');
    expect(await shown(status({ environment: 'staging' }))).not.toContain('admin-provider-raise');
  });
});

describe('the store', () => {
  const input: AiLimitInput = { environment: 'production', currency: 'usd', expected_limit_micros: 250 * M, limit_micros: 300 * M };

  it('sends a change once and says whether OpenRouter confirmed it', async () => {
    const store = await signedIn();
    const changed = status({ own: card({ limit: { ...card().limit!, limit_micros: 300 * M, remaining_micros: 207.5 * M } }) });
    answer = () => json(200, { data: changed, change: { status: 'confirmed' } });
    expect(await store.changeLimit(input)).toEqual({ made: 'confirmed' });
    expect(store.status?.own?.limit?.limit_micros).toBe(300 * M);
    expect(seen).toEqual([{ route: 'POST /ai/provider/limit', body: input }]);
    answer = () => json(202, { data: status(), change: { status: 'uncertain' } });
    expect(await store.changeLimit(input)).toEqual({ made: 'uncertain' });
  });

  it('reads the limit again after an error, without sending the change again', async () => {
    const store = await signedIn();
    const other = status({ own: card({ key_limit: { limit_micros: 400 * M, remaining_micros: 300 * M, reset: 'monthly' } }) });
    answer = (route) => (route.startsWith('POST') ? json(409, { error: 'ai_limit_changed', message: 'x' }) : json(200, { data: other }));
    const outcome = await store.changeLimit(input);
    expect(outcome).toMatchObject({ error: { code: 'ai_limit_changed' } });
    expect(store.status?.own?.key_limit?.limit_micros).toBe(400 * M);
    expect(seen.map((s) => s.route)).toEqual(['POST /ai/provider/limit', 'GET /ai/provider']);
    expect(store.busy).toBeNull();
  });

  it('authorises and turns off the automatic raise', async () => {
    const store = await signedIn();
    const terms = { environment: 'production' as const, trigger_micros: 40 * M, step_micros: 50 * M, period_cap_micros: 100 * M, expires_at: '2027-01-20T00:00:00Z' };
    expect(await store.authorizeRaise(terms)).toBeNull();
    expect(await store.stopRaise()).toBeNull();
    expect(seen).toEqual([{ route: 'PUT /ai/provider/limit/raise', body: terms }, { route: 'DELETE /ai/provider/limit/raise', body: undefined }]);
  });
});

it('the audit log says what was asked and what came of it', async () => {
  await import('../../lib/i18n/full-dictionaries');
  (await import('../../lib/i18n')).setLocale('en');
  const { auditSentence } = await import('../audit-text');
  const said = (action: string, details: Record<string, unknown>) => auditSentence({ action, details } as unknown as AuditEntry);
  expect(said('ai.limit', { from: 250 * M, to: 300 * M })).toBe('Asked for the OpenRouter limit to go from $250.00 to $300.00');
  expect(said('ai.limit_settled', { to: 300 * M, status: 'confirmed' })).toBe('OpenRouter confirmed the limit of $300.00');
  expect(said('ai.limit_settled', { to: 300 * M, status: 'failed' })).toContain('was not confirmed');
  expect(said('ai.limit_raise', { enabled: true, period_cap_micros: 100 * M })).toContain('up to $100.00 per period');
  expect(said('ai.limit_raise', { enabled: false })).toContain('Turned off');
});
