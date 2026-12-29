import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import type { SavedActiveDefinition } from '../../lib/api/marketing-admin';

const SESSION = {
  access_token: 'admin-access-1',
  refresh_token: 'admin-refresh-1',
  expires_in: 900,
  account: { id: 'a0', email: 'admin@stabileo.com', name: 'Admin', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' },
};
const PERIOD_RULE: SavedActiveDefinition = { min_days: 2, window: 30, weeks: null, min_weeks: null, require: null };
const WEEKLY_RULE: SavedActiveDefinition = { min_days: 1, window: 28, weeks: 4, min_weeks: 3, require: 'first_analysis' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let storage: Map<string, string>;
let server: SavedActiveDefinition;
let refuse: boolean;
let unreadable: boolean;
let lifecycleQueries: string[];
let puts: unknown[];
let active: (query: URLSearchParams) => number;

beforeEach(() => {
  storage = new Map();
  server = PERIOD_RULE;
  refuse = false;
  unreadable = false;
  lifecycleQueries = [];
  puts = [];
  active = () => 5;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const { pathname, searchParams, search } = new URL(url);
    const route = `${init.method} ${pathname.replace('/api/v1/admin', '')}`;
    if (route === 'POST /auth/login') return json(200, SESSION);
    if (route === 'GET /marketing/active-definition' && unreadable) return json(500, { error: 'internal', message: 'No' });
    if (route === 'GET /marketing/active-definition') return json(200, { data: server });
    if (route === 'PUT /marketing/active-definition') {
      const body = JSON.parse(String(init.body)) as Partial<SavedActiveDefinition>;
      puts.push(body);
      if (refuse) return json(422, { error: 'validation_error', message: 'Validation failed', details: { definition: ['no'] } });
      server = { min_days: body.min_days!, window: body.weeks ? body.weeks * 7 : body.window!, weeks: body.weeks ?? null, min_weeks: body.min_weeks ?? null, require: body.require ?? null };
      return json(200, { data: server });
    }
    if (route === 'GET /marketing/lifecycle') {
      lifecycleQueries.push(search);
      const n = active(searchParams);
      return json(200, {
        data: {
          definition: server,
          period: { from: '2026-12-14', to: '2026-12-16' },
          accounts: 20,
          daily: [
            { date: '2026-12-14', signups: 1, active: n - 3 },
            { date: '2026-12-15', signups: 0, active: n - 1 },
            { date: '2026-12-16', signups: 2, active: n },
          ],
          categories: { new: 1, active: n, occasional: 0, dormant: 0, never_returned: 0, untracked: 0 },
        },
      });
    }
    throw new Error(`unexpected request ${route}`);
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function signedIn() {
  vi.resetModules();
  const { adminAuth } = await import('../admin-auth.svelte');
  await adminAuth.login({ email: 'admin@stabileo.com', password: 'pw' });
  return import('../active-definition.svelte');
}

describe('reading a definition', () => {
  it('never asks for more days or weeks than there are, and drops what it does not know', async () => {
    const { normalize, DEFAULT_DEFINITION } = await signedIn();
    expect(normalize('nonsense')).toEqual(DEFAULT_DEFINITION);
    expect(normalize({ minDays: 20, window: 7 })).toEqual({ ...DEFAULT_DEFINITION, minDays: 7, window: 7 });
    expect(normalize({ minDays: 0, window: 400, require: 'first_login' })).toEqual({ ...DEFAULT_DEFINITION, minDays: 1 });
    expect(normalize({ minDays: 9, weeks: 4, minWeeks: 6, window: 90 })).toEqual({ minDays: 7, window: 28, weeks: 4, minWeeks: 4, require: null });
    expect(normalize({ weeks: 6 })).toEqual({ minDays: 1, window: 42, weeks: 6, minWeeks: 6, require: null });
  });

  it('is sent as the API names it: a window, or weeks, never both', async () => {
    const { definitionParams, normalize, fromApi } = await signedIn();
    expect(definitionParams(normalize({ minDays: 3, window: 7, require: 'first_save' }))).toEqual({ min_days: 3, window: 7, require: 'first_save' });
    expect(definitionParams(fromApi(WEEKLY_RULE))).toEqual({ min_days: 1, weeks: 4, min_weeks: 3, require: 'first_analysis' });
  });
});

describe('the panel’s definition', () => {
  it('previews a draft, saves it for everyone, and only then is it the one in use', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    await panelDefinition.load();
    expect(panelDefinition.params).toEqual({});

    panelDefinition.edit({ minDays: 1, weeks: 4, minWeeks: 3 });
    expect(panelDefinition.changed).toBe(true);
    expect(panelDefinition.params).toEqual({ min_days: 1, weeks: 4, min_weeks: 3 });
    expect(activeDefinition.value.weeks).toBeNull();

    expect(await panelDefinition.save()).toBe(true);
    expect(puts).toEqual([{ min_days: 1, weeks: 4, min_weeks: 3 }]);
    expect(panelDefinition.changed).toBe(false);
    expect(panelDefinition.params).toEqual({});
    expect(activeDefinition.value).toMatchObject({ minDays: 1, weeks: 4, minWeeks: 3 });
  });

  it('going back to the saved values leaves nothing to save', async () => {
    const { panelDefinition } = await signedIn();
    await panelDefinition.load();
    panelDefinition.edit({ minDays: 3 });
    panelDefinition.edit({ minDays: 2 });
    expect(panelDefinition.changed).toBe(false);
    panelDefinition.edit({ minDays: 3 });
    panelDefinition.discard();
    expect(panelDefinition.value.minDays).toBe(2);
    expect(await panelDefinition.save()).toBe(false);
    expect(puts).toEqual([]);
  });

  it('a refused save keeps the draft and says so; a reload keeps it too', async () => {
    const { panelDefinition } = await signedIn();
    await panelDefinition.load();
    panelDefinition.edit({ minDays: 4 });
    refuse = true;
    expect(await panelDefinition.save()).toBe(false);
    expect(panelDefinition.error).toBeTruthy();
    expect(panelDefinition.saving).toBe(false);
    await panelDefinition.load();
    expect(panelDefinition.value.minDays).toBe(4);
    expect(panelDefinition.saved?.minDays).toBe(2);
  });

  it('is asked for once by two callers, and again after signing out halfway', async () => {
    const { panelDefinition } = await signedIn();
    const asked = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/active-definition')).length;
    await Promise.all([panelDefinition.load(), panelDefinition.load()]);
    expect(asked()).toBe(1);

    const left = panelDefinition.load();
    panelDefinition.reset();
    await Promise.all([left, panelDefinition.load()]);
    expect(asked()).toBe(3);
    expect(panelDefinition.saved?.minDays).toBe(2);
  });

  it('that could not be read can be asked for again from the controls', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    const { render } = await import('svelte/server');
    const { default: Editor } = await import('../ActiveDefinitionEditor.svelte');
    unreadable = true;
    await panelDefinition.load();
    expect(activeDefinition.ready).toBe(false);
    expect(render(Editor).body).toContain('active-retry');
    unreadable = false;
    await panelDefinition.load();
    expect(activeDefinition.ready).toBe(true);
    expect(render(Editor).body).not.toContain('active-retry');
  });

  it('cannot be changed before it is known', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    panelDefinition.edit({ minDays: 4 });
    expect(panelDefinition.changed).toBe(false);
    expect(activeDefinition.ready).toBe(false);
  });
});

describe('a definition tried in this browser', () => {
  it('is kept here and sent with each request, until it goes back to the panel’s', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    await panelDefinition.load();
    expect(activeDefinition.params).toEqual({});
    activeDefinition.set({ minDays: 4, require: 'first_analysis' });
    expect(activeDefinition.params).toEqual({ min_days: 4, window: 30, require: 'first_analysis' });
    expect(panelDefinition.changed).toBe(false);

    const again = await signedIn();
    expect(again.activeDefinition.value.minDays).toBe(4);
    again.activeDefinition.reset();
    expect(again.activeDefinition.isPanel).toBe(true);
    expect(storage.has('stabileo-admin-active-trial')).toBe(false);
  });

  it('does not outlive the session: signing out forgets it', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    await panelDefinition.load();
    activeDefinition.set({ minDays: 4 });
    panelDefinition.reset();
    expect(activeDefinition.isPanel).toBe(true);
    expect(storage.has('stabileo-admin-active-trial')).toBe(false);
  });

  it('is over once it is the panel’s: the same values, or saved for everyone', async () => {
    const { panelDefinition, activeDefinition } = await signedIn();
    await panelDefinition.load();
    activeDefinition.set({ minDays: 3 });
    activeDefinition.set({ minDays: 2 });
    expect(activeDefinition.isPanel).toBe(true);

    activeDefinition.set({ minDays: 3 });
    panelDefinition.edit(activeDefinition.value);
    await panelDefinition.save();
    expect(activeDefinition.isPanel).toBe(true);
    expect(activeDefinition.value.minDays).toBe(3);
  });
});

describe('the overview', () => {
  async function overview() {
    const definition = await signedIn();
    const { activeNow, activeHistory } = await import('../overview-active.svelte');
    const { setLocale } = await import('../../lib/i18n');
    await import('../../lib/i18n/full-dictionaries');
    setLocale('es');
    await Promise.all([definition.panelDefinition.load(), activeNow.load(), activeHistory.load()]);
    flushSync();
    const { render } = await import('svelte/server');
    const { default: Criterion } = await import('../ActiveCriterionPanel.svelte');
    const { default: Growth } = await import('../OverviewGrowthPanel.svelte');
    const text = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    return {
      ...definition, activeNow, activeHistory,
      criterion: () => text(render(Criterion).body),
      growth: () => render(Growth, { props: { signups: [{ date: '2026-12-15', total: 8, delta: 1 }, { date: '2026-12-16', total: 10, delta: 2 }] } }).body,
      text,
    };
  }

  it('opens on the active users of each day, not on the sign-ups', async () => {
    const page = await overview();
    const html = page.growth();
    expect(html).toContain('data-mode="active"');
    expect(page.text(html)).toContain('Usuarios activos por día');
    expect(page.text(html)).toMatch(/5 activos el .*16.*\(\+1 vs\. el día anterior\)/);
    expect(html).not.toContain('overview-use-in-panel');
  });

  it('counts with the draft while it is previewed, and the chart keeps the saved one', async () => {
    active = (q) => (q.get('weeks') ? 2 : 5);
    const page = await overview();
    expect(page.activeNow.count).toBe(5);
    expect(page.activeNow.monthAgo).toBe(2);

    page.panelDefinition.edit({ minDays: 1, weeks: 4, minWeeks: 3 });
    await page.activeNow.load();
    await page.activeHistory.load();
    expect(page.activeNow.count).toBe(2);
    expect(page.activeHistory.daily.at(-1)?.active).toBe(5);
    expect(lifecycleQueries.at(-2)).toBe('?days=31&min_days=1&weeks=4&min_weeks=3');
    expect(lifecycleQueries.at(-1)).not.toContain('weeks');
    expect(page.criterion()).toContain('Guardar para todos');
    expect(page.criterion()).toContain('2 usuarios activos con este criterio.');
    expect(page.criterion()).toContain('Guardado: al menos 2 días en los últimos 30');
  });

  it('offers to take to the panel a definition tried on the chart', async () => {
    const page = await overview();
    page.activeDefinition.set({ minDays: 1, weeks: 4, minWeeks: 4 });
    expect(page.growth()).toContain('overview-use-in-panel');
    page.panelDefinition.edit(page.activeDefinition.value);
    expect(page.growth()).not.toContain('overview-use-in-panel');
  });
});

describe('the audit log', () => {
  it('says what the definition became, in words', async () => {
    await signedIn();
    const { setLocale } = await import('../../lib/i18n');
    await import('../../lib/i18n/full-dictionaries');
    const { auditSentence } = await import('../audit-text');
    const entry = (details: SavedActiveDefinition) => auditSentence({ action: 'active_definition.update', details } as unknown as Parameters<typeof auditSentence>[0]);
    setLocale('es');
    expect(entry(WEEKLY_RULE)).toBe('Cambió el criterio de usuario activo: al menos 1 día por semana en 3 de las últimas 4 semanas y calculó alguna vez');
    setLocale('en');
    expect(entry(PERIOD_RULE)).toBe('Changed what an active user is: at least 2 days in the last 30');
  });
});
