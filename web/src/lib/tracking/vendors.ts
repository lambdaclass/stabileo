/** Without `autoConfig` false and `disablePushState` the pixel reports every route change and click by itself. */
type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; loaded?: boolean; version?: string; push?: unknown; disablePushState?: boolean };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
    dataLayer?: Record<string, unknown>[];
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
  safe(() => {
    if (win.dataLayer) gtag(win, 'consent', 'update', consentSignals(value));
  });
}

export const revokeVendors = (win: Window = window): void => setVendorConsent('denied', win);
export const regrantVendors = (win: Window = window): void => setVendorConsent('granted', win);
