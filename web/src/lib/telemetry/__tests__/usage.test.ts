import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let storage: Map<string, string>;
let sent: { url: string; body: Record<string, unknown>; keepalive: boolean }[];
let reply: () => Response;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function load() {
  vi.resetModules();
  const consent = await import('../consent.svelte');
  const usage = await import('../usage');
  return { ...consent, ...usage };
}

beforeEach(() => {
  storage = new Map();
  sent = [];
  reply = () => json(202, { accepted: 1, rejected: 0, enabled: true });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)), keepalive: init.keepalive === true });
    return reply();
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ON = { appMode: () => 'basic', locale: () => 'es', enabled: () => true };

describe('anonymous usage', () => {
  it('sends nothing before the person answers, holding the events in memory only', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, pendingUsage, heldUsage, INSTALL_ID_KEY } = await load();
    setUsageContext(ON);
    expect(usageConsent.choice).toBe('undecided');
    trackUsage('solve', { outcome: 'ok' });
    await flushUsage();

    expect(sent).toEqual([]);
    expect(pendingUsage()).toEqual([]);
    expect(heldUsage().map((e) => e.name)).toEqual(['solve']);
    expect(storage.has(INSTALL_ID_KEY)).toBe(false);
  });

  it('sends what was held once the person agrees, under a stable id', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, heldUsage, INSTALL_ID_KEY } = await load();
    setUsageContext(ON);
    trackUsage('mode.open', { mode: 'basic' });
    trackUsage('solve', { outcome: 'ok' });
    usageConsent.set('granted');
    expect(heldUsage()).toEqual([]);
    await flushUsage();

    expect(sent).toHaveLength(1);
    expect((sent[0].body.events as { name: string }[]).map((e) => e.name)).toEqual(['mode.open', 'solve']);
    expect(sent[0].body.install_id).toBe(storage.get(INSTALL_ID_KEY));
  });

  it('renews an installation id that is thirteen months old, and dates one kept before dates were', async () => {
    storage.set('stabileo-install-id', 'old-install-id-0001');
    storage.set('stabileo-install-id-at', String(Date.now() - 396 * 24 * 3600_000));
    const { usageConsent, trackUsage, flushUsage, setUsageContext, INSTALL_ID_KEY, INSTALL_ID_AT_KEY } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    trackUsage('solve', { outcome: 'ok' });
    await flushUsage();
    expect(sent[0].body.install_id).not.toBe('old-install-id-0001');
    expect(storage.get(INSTALL_ID_KEY)).toBe(sent[0].body.install_id);
    expect(Number(storage.get(INSTALL_ID_AT_KEY))).toBeGreaterThan(Date.now() - 60_000);
  });

  it('forgets the installation id when the person stops sharing', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, INSTALL_ID_KEY, INSTALL_ID_AT_KEY } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    trackUsage('solve', { outcome: 'ok' });
    await flushUsage();
    expect(storage.has(INSTALL_ID_KEY)).toBe(true);
    usageConsent.set('denied');
    expect(storage.has(INSTALL_ID_KEY)).toBe(false);
    expect(storage.has(INSTALL_ID_AT_KEY)).toBe(false);
  });

  it('drops what was held when the person declines', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, heldUsage, pendingUsage } = await load();
    setUsageContext(ON);
    trackUsage('solve');
    usageConsent.set('denied');
    trackUsage('solve');
    expect(heldUsage()).toEqual([]);
    expect(pendingUsage()).toEqual([]);
    await flushUsage();
    expect(sent).toEqual([]);
  });

  it('drops a batch the server refuses as too many, without retrying it', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, pendingUsage } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    reply = () => json(429, { error: 'rate_limited' });
    trackUsage('solve');
    await flushUsage();
    expect(sent).toHaveLength(1);
    expect(pendingUsage()).toEqual([]);

    reply = () => json(202, { accepted: 1, rejected: 0, enabled: true });
    trackUsage('tool.select', { tool: 'member' });
    await flushUsage();
    expect((sent[1].body.events as { name: string }[]).map((e) => e.name)).toEqual(['tool.select']);
  });

  it('sends nothing once the user turns it off', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, pendingUsage } = await load();
    setUsageContext(ON);
    usageConsent.set('denied');
    trackUsage('solve');
    expect(pendingUsage()).toEqual([]);
    await flushUsage();
    expect(sent).toEqual([]);
  });

  it('sends nothing while the server has not switched usage on', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext } = await load();
    setUsageContext({ ...ON, enabled: () => false });
    usageConsent.set('granted');
    trackUsage('solve');
    await flushUsage();
    expect(sent).toEqual([]);
  });

  it('once shared, sends a stable random id kept in the browser', async () => {
    const { usageConsent, trackUsage, flushUsage, setUsageContext, INSTALL_ID_KEY } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    trackUsage('tool.select', { tool: 'member' });
    trackUsage('solve', { outcome: 'ok', ms: 12 });
    await flushUsage();

    const body = sent[0].body;
    expect(sent[0].url).toMatch(/\/api\/v1\/insights\/events$/);
    expect(body.install_id).toBe(storage.get(INSTALL_ID_KEY));
    expect(String(body.install_id)).not.toMatch(/^v-/);
    expect(body.app_mode).toBe('basic');
    expect(body.locale).toBe('es');
    expect((body.events as { name: string; props: unknown }[]).map((e) => [e.name, e.props])).toEqual([
      ['tool.select', { tool: 'member' }],
      ['solve', { outcome: 'ok', ms: 12 }],
    ]);

    trackUsage('solve', {});
    await flushUsage();
    expect(sent[1].body.install_id).toBe(body.install_id);
  });

  it('keeps only scalar props with safe keys, and cuts long strings', async () => {
    const { cleanProps } = await load();
    const props = cleanProps({
      tool: 'member',
      ms: 4,
      dim3: true,
      geometry: { nodes: [1, 2] },
      list: [1],
      'Bad Key': 'x',
      nan: Number.NaN,
      note: 'x'.repeat(200),
    });
    expect(props).toEqual({ tool: 'member', ms: 4, dim3: true, note: 'x'.repeat(120) });
  });

  it('tags every event with the workspace dimension, unless the event already says it', async () => {
    const { usageConsent, trackUsage, setUsageContext, pendingUsage } = await load();
    let space = false;
    setUsageContext({ ...ON, space: () => space });
    usageConsent.set('granted');

    trackUsage('tool.select', { tool: 'member' });
    space = true;
    trackUsage('advanced.open', { analysis: 'modal' });
    trackUsage('example.open', { example: 'portal-frame', dim3: false });

    expect(pendingUsage().map((e) => e.props)).toEqual([
      { tool: 'member', dim3: false },
      { analysis: 'modal', dim3: true },
      { example: 'portal-frame', dim3: false },
    ]);
  });

  it('without a dimension in the context, sends the props as given', async () => {
    const { usageConsent, trackUsage, setUsageContext, pendingUsage } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    trackUsage('export', { format: 'csv' });
    expect(pendingUsage()[0].props).toEqual({ format: 'csv' });
  });

  it('ignores malformed event names', async () => {
    const { usageConsent, trackUsage, pendingUsage } = await load();
    usageConsent.set('granted');
    trackUsage('Not A Name');
    trackUsage('ok.name');
    expect(pendingUsage().map((e) => e.name)).toEqual(['ok.name']);
  });

  it('stops queueing for the visit once the server says it is switched off', async () => {
    const { usageConsent, trackUsage, flushUsage, pendingUsage, setUsageContext } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    reply = () => json(202, { accepted: 0, rejected: 0, enabled: false });
    trackUsage('solve');
    await flushUsage();
    trackUsage('solve');
    expect(pendingUsage()).toEqual([]);
  });

  it('drops the queue when the user stops sharing, and sends on hide with keepalive', async () => {
    const { usageConsent, trackUsage, pendingUsage, installUsageLifecycle, setUsageContext } = await load();
    setUsageContext(ON);
    const listeners: Record<string, () => void> = {};
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (k: string, f: () => void) => { listeners[k] = f; },
      removeEventListener: () => {},
    });
    const stop = installUsageLifecycle();
    usageConsent.set('granted');
    trackUsage('solve');
    usageConsent.set('denied');
    expect(pendingUsage()).toEqual([]);

    usageConsent.set('granted');
    trackUsage('solve');
    (globalThis.document as { visibilityState: string }).visibilityState = 'hidden';
    listeners.visibilitychange();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].keepalive).toBe(true);
    stop();
  });

  it('flushes on its own after the interval', async () => {
    vi.useFakeTimers();
    const { usageConsent, trackUsage, setUsageContext } = await load();
    setUsageContext(ON);
    usageConsent.set('granted');
    trackUsage('solve');
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toHaveLength(1);
  });
});

describe('the usage consent', () => {
  it('starts undecided, which does not share, and remembers the choice', async () => {
    let { usageConsent, USAGE_CONSENT_KEY } = await load();
    expect(usageConsent.choice).toBe('undecided');
    expect(usageConsent.granted).toBe(false);
    usageConsent.set('denied');
    expect(JSON.parse(storage.get(USAGE_CONSENT_KEY)!).choice).toBe('denied');

    ({ usageConsent } = await load());
    expect(usageConsent.choice).toBe('denied');
    expect(usageConsent.decided).toBe(true);
    expect(usageConsent.granted).toBe(false);
  });

  it('reads a corrupt record as undecided', async () => {
    storage.set('stabileo-usage-consent', '{not json');
    const { usageConsent } = await load();
    expect(usageConsent.choice).toBe('undecided');
  });
});
