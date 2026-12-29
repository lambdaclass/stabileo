import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../features', () => ({ accounts: () => true }));

const { startTracking, tracking, resetTrackingForTests, hashedId } = await import('../tracking');
const { adConsent } = await import('../ad-consent.svelte');
const { adAttribution, pixelCookies } = await import('../attribution');
const { visitFrom, readVisit } = await import('../visit');

type Queue = unknown[][] & { _i?: Record<string, unknown>; _o?: Record<string, unknown>; methods?: string[] };
type Win = Record<string, unknown> & { ttq?: Queue; twq?: { queue: unknown[][]; dontSetCookie?: boolean }; fbq?: { queue: unknown[] }; dataLayer?: unknown[] };

function stubBrowser({ hash = '', search = '?utm_source=tiktok' } = {}) {
  const scripts: string[] = [];
  const win: Win = {};
  win.top = win;
  win.self = win;
  win.location = { search, pathname: '/en/register/', hostname: 'stabileo.com', protocol: 'https:', origin: 'https://stabileo.com', hash, reload: vi.fn() };
  const document = {
    cookie: '',
    referrer: '',
    createElement: () => ({ set src(v: string) { scripts.push(v); } }),
    head: { appendChild: () => undefined },
  };
  win.document = document;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', document);
  vi.stubGlobal('location', win.location);
  vi.stubGlobal('navigator', { webdriver: false });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
  return { win, scripts };
}

const TIKTOK = 'CTESTPIXEL0123456789';
const ids: Record<string, string | null> = {
  meta_pixel_id: null,
  gtm_container_id: null,
  tiktok_pixel_id: TIKTOK,
  x_pixel_id: 'oka17',
  x_sign_up_event_id: 'tw-oka17-ol288',
  x_first_save_event_id: 'tw-oka17-ol299',
};

async function startConsented(which: Record<string, string | null> = {}) {
  await startTracking(async () => ({ meta_pixel_id: null, gtm_container_id: null, ...ids, ...which }));
  adConsent.decide('granted');
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  resetTrackingForTests();
  adConsent.resetForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the TikTok and X pixels', () => {
  it('are offered with the banner on their own, and load nothing until the person accepts', async () => {
    const { win, scripts } = stubBrowser();
    await startTracking(async () => ({ meta_pixel_id: null, gtm_container_id: null, ...ids }));

    expect(adConsent.asking).toBe(true);
    expect(scripts).toEqual([]);
    expect(win.ttq).toBeUndefined();
    expect(win.twq).toBeUndefined();

    adConsent.decide('denied');
    tracking.login();
    await flush();
    expect(scripts).toEqual([]);
    expect(win.ttq).toBeUndefined();
    expect(win.twq).toBeUndefined();
  });

  it('load once accepted: TikTok with its route reports off and one page view, X with its automatic reports off', async () => {
    const { win, scripts } = stubBrowser();
    await startConsented();

    expect(scripts).toEqual([`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${TIKTOK}&lib=ttq`, 'https://static.ads-twitter.com/uwt.js']);
    expect(win.TiktokAnalyticsObject).toBe('ttq');
    expect(win.ttq!._o).toEqual({ [TIKTOK]: { historyObserver: false } });
    expect(Object.keys(win.ttq!._i!)).toEqual([TIKTOK]);
    expect(win.ttq!.methods).toEqual(expect.arrayContaining(['page', 'track', 'identify', 'grantConsent', 'revokeConsent']));
    expect([...win.ttq!]).toEqual([['page']]);
    expect(win.twq!.queue).toEqual([
      ['set', 'autoConfig', 'false', 'oka17'],
      ['set', 'autoAdvancedMatching', 'false', 'oka17'],
      ['set', 'dataLayerTracking', 'false', 'oka17'],
      ['set', 'autoDwellTracking', 'false', 'oka17'],
      ['config', 'oka17'],
    ]);
    expect(win.fbq).toBeUndefined();
    expect(win.dataLayer).toBeUndefined();
  });

  it('get the conversions with the ids the server sends, and X only the two it has an event for', async () => {
    const { win } = stubBrowser();
    await startConsented();
    win.ttq!.length = 0;
    win.twq!.queue.length = 0;

    tracking.signUpClick('register.hero');
    tracking.login();
    await tracking.completeRegistration('acc-1');
    await tracking.firstSave('acc-1');
    await flush();
    const h = await hashedId('acc-1');

    expect([...win.ttq!]).toEqual([
      ['track', 'SignUpClick', { placement: 'register.hero' }],
      ['track', 'Login'],
      ['track', 'CompleteRegistration', {}, { event_id: h }],
      ['track', 'FirstSave', {}, { event_id: `first_save-${h}` }],
    ]);
    expect(win.twq!.queue).toEqual([
      ['event', 'tw-oka17-ol288', { conversion_id: h }],
      ['event', 'tw-oka17-ol299', { conversion_id: `first_save-${h}` }],
    ]);
    expect(JSON.stringify([[...win.ttq!], win.twq!.queue])).not.toContain('acc-1');
  });

  it('Activation reaches TikTok with the server\'s id, and X only once its event is configured', async () => {
    const { win } = stubBrowser();
    await startConsented({ x_activation_event_id: 'tw-oka17-ol311' });
    win.ttq!.length = 0;
    win.twq!.queue.length = 0;

    await tracking.activation('acc-4', 'solve');
    await flush();
    const h = await hashedId('acc-4');

    expect([...win.ttq!]).toEqual([['track', 'Activation', { via: 'solve' }, { event_id: `activation-${h}` }]]);
    expect(win.twq!.queue).toEqual([['event', 'tw-oka17-ol311', { conversion_id: `activation-${h}` }]]);

    resetTrackingForTests();
    const second = stubBrowser();
    await startConsented();
    second.win.twq!.queue.length = 0;
    await tracking.activation('acc-4', 'solve');
    await flush();
    expect(second.win.twq!.queue).toEqual([]);
  });

  it('X is sent no event it has no id for', async () => {
    const { win } = stubBrowser();
    await startConsented({ x_first_save_event_id: null });
    win.twq!.queue.length = 0;

    await tracking.firstSave('acc-2');
    await tracking.completeRegistration('acc-2');
    await flush();

    expect(win.twq!.queue).toEqual([['event', 'tw-oka17-ol288', { conversion_id: await hashedId('acc-2') }]]);
  });

  it('neither starts nor is told anything while the address carries a shared model, and both start once it does not', async () => {
    const { win, scripts } = stubBrowser({ hash: '#data=MODEL' });
    await startConsented();
    await tracking.completeRegistration('acc-3');
    await flush();

    expect(scripts).toEqual([]);
    expect(win.ttq).toBeUndefined();
    expect(win.twq).toBeUndefined();

    (win.location as { hash: string }).hash = '';
    await tracking.completeRegistration('acc-3');
    await flush();
    const h = await hashedId('acc-3');

    expect(scripts).toHaveLength(2);
    expect([...win.ttq!]).toEqual([['page'], ['track', 'CompleteRegistration', {}, { event_id: h }]]);
    expect(win.twq!.queue.at(-1)).toEqual(['event', 'tw-oka17-ol288', { conversion_id: h }]);

    (win.location as { hash: string }).hash = '#embed=MODEL';
    const before = [win.ttq!.length, win.twq!.queue.length];
    tracking.login();
    await tracking.firstSave('acc-3');
    await flush();
    expect([win.ttq!.length, win.twq!.queue.length]).toEqual(before);
  });

  it('withdrawing in the editor tells TikTok, stops both and clears their cookies; granting again resumes them', async () => {
    const { win } = stubBrowser();
    await startConsented();
    document.cookie = '_ttp=abc; ttclid=E.C.P; ttcsid_CTEST=1; _twclid=x; _twpid=tw.1.2; _twsid=s; preference=keep';
    const written: string[] = [];
    Object.defineProperty(document, 'cookie', { get: () => '_ttp=abc; ttclid=E.C.P; ttcsid_CTEST=1; _twclid=x; _twpid=tw.1.2; _twsid=s; preference=keep', set: (v: string) => void written.push(v), configurable: true });

    adConsent.decide('denied', { reload: false });

    expect(win.ttq!.at(-1)).toEqual(['revokeConsent']);
    expect(win.twq!.dontSetCookie).toBe(true);
    for (const name of ['_ttp', 'ttclid', 'ttcsid_CTEST', '_twclid', '_twpid', '_twsid']) expect(written.some((v) => v.startsWith(`${name}=; path=/; max-age=0`)), name).toBe(true);
    expect(written.some((v) => v.startsWith('preference='))).toBe(false);

    const before = [win.ttq!.length, win.twq!.queue.length];
    tracking.login();
    await tracking.completeRegistration('acc-4');
    await flush();
    expect([win.ttq!.length, win.twq!.queue.length]).toEqual(before);

    adConsent.decide('granted');
    expect(win.ttq!.at(-1)).toEqual(['grantConsent']);
    expect(win.twq!.dontSetCookie).toBe(false);
    await tracking.completeRegistration('acc-4');
    await flush();
    expect(win.ttq!.at(-1)).toEqual(['track', 'CompleteRegistration', {}, { event_id: await hashedId('acc-4') }]);
    expect((win.twq!.queue.at(-1) as unknown[])[0]).toBe('event');
  });

  it('a pixel that throws never reaches the caller, nor the other pixel', async () => {
    const { win } = stubBrowser();
    await startConsented();
    (win.ttq as unknown as { track: () => void }).track = () => { throw new Error('blocked'); };
    await expect(tracking.completeRegistration('acc-5')).resolves.toBeUndefined();
    await flush();
  });
});

describe('the identifiers sent with a sign-up', () => {
  it('carry TikTok and X cookies and click ids, from the address first, then their cookies, then the stored visit', () => {
    const visit = 'stb_visit=' + encodeURIComponent(JSON.stringify({ ttclid: 'VISIT-TT', twclid: 'VISIT-TW' }));
    const twclid = '_twclid=' + encodeURIComponent(JSON.stringify({ pixelVersion: '1.1', twclid: 'COOKIE-TW', source: 1 }));

    expect(pixelCookies({ cookie: `_ttp=TTP1; ttclid=COOKIE-TT; ${twclid}; _twpid=tw.1.2; ${visit}` } as Document, '?ttclid=URL-TT&twclid=URL-TW')).toEqual({
      ttp: 'TTP1',
      ttclid: 'URL-TT',
      twclid: 'URL-TW',
    });
    expect(pixelCookies({ cookie: `ttclid=COOKIE-TT; ${twclid}; ${visit}` } as Document, '')).toEqual({ ttclid: 'COOKIE-TT', twclid: 'COOKIE-TW' });
    expect(pixelCookies({ cookie: `_twclid=%7Bbroken; ${visit}` } as Document, '')).toEqual({ ttclid: 'VISIT-TT', twclid: 'VISIT-TW' });
    expect(pixelCookies({ cookie: '' } as Document, '')).toEqual({});
  });

  it('a click id is kept whole or not at all, never cut, while a tag is cut', () => {
    const long = 'E.C.P.' + 'a'.repeat(600);
    const loc = { hostname: 'stabileo.com', pathname: '/en/' };
    const visit = visitFrom(`?ttclid=${long}&twclid=${'b'.repeat(1001)}&utm_campaign=${'c'.repeat(300)}`, '', loc);
    expect(visit.ttclid).toBe(long);
    expect(visit.twclid).toBeUndefined();
    expect(visit.utm_campaign).toHaveLength(200);

    const stored = { cookie: 'stb_visit=' + encodeURIComponent(JSON.stringify(visit)) } as Document;
    expect(readVisit(stored).ttclid).toBe(long);
    expect(pixelCookies(stored, '')).toEqual({ ttclid: long });
  });

  it('go to the backend only with advertising consent', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal('document', { cookie: '_ttp=TTP1' });
    vi.stubGlobal('location', { search: '?twclid=URL-TW', hostname: 'stabileo.com', protocol: 'https:', reload: () => undefined });
    expect(adAttribution()).toEqual({});
    adConsent.decide('granted');
    expect(adAttribution()).toEqual({ consent: true, ttp: 'TTP1', twclid: 'URL-TW' });
  });
});
