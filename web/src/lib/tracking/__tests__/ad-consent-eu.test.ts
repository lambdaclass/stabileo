import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../features', () => ({ accounts: () => true }));

const { startTracking, tracking, resetTrackingForTests } = await import('../tracking');
const { adConsent, REFUSAL_MAX_AGE_MS } = await import('../ad-consent.svelte');

type Win = Record<string, unknown> & { fbq?: { queue: unknown[] }; dataLayer?: unknown[] };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

function stubBrowser() {
  const win: Win = {};
  win.top = win;
  win.self = win;
  win.location = { search: '?utm_campaign=c1', pathname: '/es/', hostname: 'stabileo.com', protocol: 'https:', origin: 'https://stabileo.com', hash: '', reload: vi.fn() };
  const document = { cookie: '', referrer: '', createElement: () => ({}), head: { appendChild: () => undefined } };
  win.document = document;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', win.location);
  vi.stubGlobal('navigator', { webdriver: false });
  return win;
}

const ids = { meta_pixel_id: '123456789', gtm_container_id: 'GTM-ABC123' };
const consentCall = (entry: unknown) => (entry && typeof entry === 'object' && !Array.isArray(entry) && 'length' in entry ? Array.from(entry as ArrayLike<unknown>) : null);

let storage: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  resetTrackingForTests();
  adConsent.resetForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('advertising consent for the EU rules', () => {
  it('asks again about a refusal once it is six months old', () => {
    stubBrowser();
    adConsent.decide('denied');
    const stored = JSON.parse(storage.getItem('stb_ad_consent')!);
    expect(stored.v).toBe('denied');

    adConsent.reloadForTests(stored.at + REFUSAL_MAX_AGE_MS - 1);
    expect(adConsent.state).toBe('denied');
    adConsent.reloadForTests(stored.at + REFUSAL_MAX_AGE_MS);
    expect(adConsent.state).toBeNull();
  });

  it('never asks again someone who accepted', () => {
    stubBrowser();
    adConsent.decide('granted');
    const stored = JSON.parse(storage.getItem('stb_ad_consent')!);
    adConsent.reloadForTests(stored.at + 10 * REFUSAL_MAX_AGE_MS);
    expect(adConsent.state).toBe('granted');
  });

  it('a choice saved before dates were kept is honoured and dated from now', () => {
    storage.setItem('stb_ad_consent', 'granted');
    adConsent.reloadForTests(1_000);
    expect(adConsent.state).toBe('granted');
    expect(JSON.parse(storage.getItem('stb_ad_consent')!)).toEqual({ v: 'granted', at: 1_000 });
  });

  it('a browser sending Global Privacy Control is taken as declined: no banner, no tracker, and no acceptance while it sends it', async () => {
    const win = stubBrowser();
    vi.stubGlobal('navigator', { webdriver: false, globalPrivacyControl: true });
    await startTracking(async () => ids);
    expect(adConsent.asking).toBe(false);
    expect(adConsent.state).toBe('denied');
    expect(win.fbq).toBeUndefined();

    adConsent.decide('granted');
    expect(adConsent.state).toBe('denied');
    expect(win.fbq).toBeUndefined();
    expect(win.dataLayer).toBeUndefined();
  });

  it('Global Privacy Control overrides an acceptance stored before the browser sent it', async () => {
    storage.setItem('stb_ad_consent', JSON.stringify({ v: 'granted', at: Date.now() }));
    const win = stubBrowser();
    vi.stubGlobal('navigator', { webdriver: false, globalPrivacyControl: true });
    adConsent.reloadForTests();
    await startTracking(async () => ids);
    expect(adConsent.state).toBe('denied');
    expect(adConsent.granted).toBe(false);
    expect(win.fbq).toBeUndefined();
    expect(win.dataLayer).toBeUndefined();
  });

  it('declining clears leftover advertising cookies even when this page never had a grant', async () => {
    stubBrowser();
    await startTracking(async () => ids);
    document.cookie = '_fbp=fb.1.1.1';
    adConsent.decide('denied');
    expect(document.cookie).toMatch(/max-age=0/);
  });

  it('Google gets consent mode granted before its container starts', async () => {
    const win = stubBrowser();
    await startTracking(async () => ids);
    adConsent.decide('granted');
    const signals = (v: string) => ({ ad_storage: v, analytics_storage: v, ad_user_data: v, ad_personalization: v });
    expect(consentCall(win.dataLayer![0])).toEqual(['consent', 'default', signals('denied')]);
    expect(consentCall(win.dataLayer![1])).toEqual(['consent', 'update', signals('granted')]);
    expect(win.dataLayer![2]).toMatchObject({ event: 'gtm.js' });
  });

  it('withdrawing from the editor keeps the page, stops both trackers and clears the cookies; granting again resumes them', async () => {
    const win = stubBrowser();
    await startTracking(async () => ids);
    adConsent.decide('granted');
    expect(document.cookie).toContain('stb_visit=');

    adConsent.decide('denied', { reload: false });
    expect((win.location as { reload: ReturnType<typeof vi.fn> }).reload).not.toHaveBeenCalled();
    expect(document.cookie).toMatch(/^stb_visit=; path=\/; max-age=0/);
    expect(win.fbq!.queue.at(-1)).toEqual(['consent', 'revoke']);
    expect(consentCall(win.dataLayer!.at(-1))).toEqual(['consent', 'update', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
    const pixelBefore = win.fbq!.queue.length;
    const layerBefore = win.dataLayer!.length;
    tracking.login();
    await new Promise((r) => setTimeout(r, 0));
    expect(win.fbq!.queue).toHaveLength(pixelBefore);
    expect(win.dataLayer!).toHaveLength(layerBefore);

    document.cookie = '';
    adConsent.decide('granted');
    expect(win.fbq!.queue.at(-1)).toEqual(['consent', 'grant']);
    expect(document.cookie).toContain('stb_visit=');
    tracking.login();
    await new Promise((r) => setTimeout(r, 0));
    expect(win.fbq!.queue.at(-1)).toEqual(['trackCustom', 'Login']);
  });
});
