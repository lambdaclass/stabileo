/** Without `autoConfig` false and `disablePushState` the pixel reports every route change and click by itself. */
type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; loaded?: boolean; version?: string; push?: unknown; disablePushState?: boolean };

type TtqCall = (...args: unknown[]) => void;
type TtqQueue = unknown[][] & Record<string, unknown>;
type Ttq = TtqQueue & {
  page: TtqCall;
  track: TtqCall;
  grantConsent: TtqCall;
  revokeConsent: TtqCall;
  methods: string[];
  setAndDefer: (queue: TtqQueue, method: string) => void;
  instance: (pixelId: string) => TtqQueue;
  load: (pixelId: string, options?: Record<string, unknown>) => void;
  _i: Record<string, TtqQueue>;
  _t: Record<string, number>;
  _o: Record<string, Record<string, unknown>>;
};

type Twq = ((...args: unknown[]) => void) & { exe?: (...args: unknown[]) => void; queue: unknown[]; version: string; dontSetCookie?: boolean };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
    dataLayer?: Record<string, unknown>[];
    TiktokAnalyticsObject?: string;
    ttq?: Ttq;
    twq?: Twq;
  }
}

export function safe(run: () => void): void {
  try {
    run();
  } catch {
    /* a tracker never breaks the page */
  }
}

function addScript(src: string, doc: Document): void {
  const script = doc.createElement('script');
  script.async = true;
  script.src = src;
  doc.head.appendChild(script);
}

export function loadPixel(pixelId: string, win: Window = window): void {
  if (win.fbq) return;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.push = fbq;
  fbq.disablePushState = true;
  win.fbq = fbq;
  win._fbq = fbq;
  fbq('set', 'autoConfig', false, pixelId);
  fbq('init', pixelId);
  addScript('https://connect.facebook.net/en_US/fbevents.js', win.document);
}

const TIKTOK_SDK = 'https://analytics.tiktok.com/i18n/pixel/events.js';
const TTQ_METHODS = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];

/** Without `historyObserver` false the pixel reports every route change by itself, with the address as it is then. */
export function loadTikTok(pixelId: string, win: Window = window): Ttq {
  if (win.ttq) return win.ttq;
  const ttq = [] as unknown as Ttq;
  ttq.methods = TTQ_METHODS;
  ttq.setAndDefer = (queue, method) => {
    queue[method] = (...args: unknown[]) => void queue.push([method, ...args]);
  };
  for (const method of ttq.methods) ttq.setAndDefer(ttq, method);
  ttq.instance = (id) => {
    const queue = ttq._i[id] ?? ([] as unknown as TtqQueue);
    for (const method of ttq.methods) ttq.setAndDefer(queue, method);
    return queue;
  };
  ttq.load = (id, options) => {
    ttq._i = ttq._i ?? {};
    ttq._i[id] = Object.assign([] as unknown[][], { _u: TIKTOK_SDK }) as unknown as TtqQueue;
    ttq._t = ttq._t ?? {};
    ttq._t[id] = Date.now();
    ttq._o = ttq._o ?? {};
    ttq._o[id] = options ?? {};
    addScript(`${TIKTOK_SDK}?sdkid=${encodeURIComponent(id)}&lib=ttq`, win.document);
  };
  win.TiktokAnalyticsObject = 'ttq';
  win.ttq = ttq;
  ttq.load(pixelId, { historyObserver: false });
  return ttq;
}

const X_AUTOMATIC = ['autoConfig', 'autoAdvancedMatching', 'dataLayerTracking', 'autoDwellTracking'];

/** `config` reports the page by itself. Without the switches the pixel also reports clicks, form fields and what GTM is told. */
export function loadX(pixelId: string, win: Window = window): void {
  if (win.twq) return;
  const twq = function (...args: unknown[]) {
    if (twq.exe) twq.exe(...args);
    else twq.queue.push(args);
  } as Twq;
  twq.version = '1.1';
  twq.queue = [];
  win.twq = twq;
  for (const feature of X_AUTOMATIC) twq('set', feature, 'false', pixelId);
  twq('config', pixelId);
  addScript('https://static.ads-twitter.com/uwt.js', win.document);
}

const CONSENT_SIGNALS = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'] as const;

/** Google reads consent mode only from an `arguments` object pushed by a `gtag` function, never from an array. */
function gtag(win: Window, ...args: unknown[]): void {
  const layer = (win.dataLayer = win.dataLayer ?? []);
  const push = function (..._: unknown[]) {
    layer.push(arguments as unknown as Record<string, unknown>);
  };
  push(...args);
}

function consentSignals(value: 'granted' | 'denied'): Record<string, string> {
  return Object.fromEntries(CONSENT_SIGNALS.map((signal) => [signal, value]));
}

export function loadGtm(containerId: string, win: Window = window): void {
  if (win.dataLayer?.some((entry) => entry['gtm.start'])) return;
  win.dataLayer = win.dataLayer ?? [];
  gtag(win, 'consent', 'default', consentSignals('denied'));
  gtag(win, 'consent', 'update', consentSignals('granted'));
  win.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`, win.document);
}

function setVendorConsent(value: 'granted' | 'denied', win: Window): void {
  safe(() => win.fbq?.('consent', value === 'granted' ? 'grant' : 'revoke'));
  safe(() => (value === 'granted' ? win.ttq?.grantConsent() : win.ttq?.revokeConsent()));
  // X's pixel has no call for a withdrawal; this is the switch its script reads before writing a cookie.
  safe(() => {
    if (win.twq) win.twq.dontSetCookie = value === 'denied';
  });
  safe(() => {
    if (win.dataLayer) gtag(win, 'consent', 'update', consentSignals(value));
  });
}

export const revokeVendors = (win: Window = window): void => setVendorConsent('denied', win);
export const regrantVendors = (win: Window = window): void => setVendorConsent('granted', win);
