/**
 * Inside the register page's editor frame, events go to the page above, which owns the trackers.
 * `SignUpClick` is sent only once Google answered for someone new, never for a returning person.
 */
import { API_URL } from '../api/client';
import { accounts } from '../features';
import { adConsent } from './ad-consent.svelte';
import { captureVisit, noteArrival, readVisit } from './visit';
import { loadGtm, loadPixel, loadTikTok, loadX, regrantVendors, safe } from './vendors';

export type TrackingIds = {
  meta_pixel_id: string | null;
  gtm_container_id: string | null;
  tiktok_pixel_id?: string | null;
  x_pixel_id?: string | null;
  x_sign_up_event_id?: string | null;
  x_first_save_event_id?: string | null;
  x_activation_event_id?: string | null;
};

type PixelCall = ['track' | 'trackCustom', string, Record<string, unknown>?, { eventID: string }?];
type TikTokCall = [string, Record<string, unknown>?, { event_id: string }?];
type XConversion = { event: 'sign_up' | 'first_save' | 'activation'; conversion_id: string };
type Emission = { pixel: PixelCall; gtm: Record<string, unknown>; tiktok: TikTokCall; x?: XConversion };

const RELAY = 'stbTrackingRelay';
const TIMEOUT_MS = 3000;

let ready: Promise<TrackingIds | null> | null = null;
let session = Symbol();

function automated(): boolean {
  return typeof navigator !== 'undefined' && navigator.webdriver === true;
}

function parentRelay(): ((e: Emission) => void) | null {
  try {
    if (window.top && window.top !== window.self) {
      return ((window.top as unknown as Record<string, unknown>)[RELAY] as ((e: Emission) => void) | undefined) ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function framed(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

export async function fetchTrackingIds(fetcher: typeof fetch = fetch): Promise<TrackingIds | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(`${API_URL}/api/v1/marketing/tracking`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: TrackingIds };
    return body.data ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let loaded = false;

export function startTracking(fetchIds: () => Promise<TrackingIds | null> = fetchTrackingIds): Promise<TrackingIds | null> {
  if (ready) return ready;
  if (automated() || !accounts() || framed()) {
    ready = Promise.resolve(null);
    return ready;
  }
  if (!sensitiveAddress()) safe(() => void noteArrival());
  ready = fetchIds().then((ids) => {
    if (!ids || (!ids.meta_pixel_id && !ids.gtm_container_id && !ids.tiktok_pixel_id && !ids.x_pixel_id)) return null;
    (window as unknown as Record<string, unknown>)[RELAY] = (e: Emission) => void send(e);
    adConsent.offer(() => load(ids));
    void import('./ad-consent-banner').then((m) => m.mountAdConsentBanner()).catch(() => {});
    return ids;
  });
  return ready;
}

function pageLocation(): string {
  return `${location.origin}${location.pathname}${location.search}`;
}

let deferred: TrackingIds | null = null;

/**
 * On an address no tracker may see, nothing starts, reads or stores the visit: the consented
 * load waits until the person moves to an ordinary address, in this page or by navigation.
 */
function load(ids: TrackingIds): void {
  if (sensitiveAddress()) {
    deferred = ids;
    watchAddress();
    return;
  }
  deferred = null;
  if (loaded) {
    if (!adConsent.granted) return;
    safe(() => void captureVisit());
    regrantVendors();
    safe(() => loadAddressReaders(ids));
    return;
  }
  loaded = true;
  safe(() => void captureVisit());
  safe(() => {
    if (ids.meta_pixel_id) {
      loadPixel(ids.meta_pixel_id);
      window.fbq?.('track', 'PageView');
    }
    if (ids.gtm_container_id) {
      loadGtm(ids.gtm_container_id);
      window.dataLayer?.push({ event: 'page_view', page_path: location.pathname, page_location: pageLocation(), ...utms() });
    }
  });
  safe(() => loadAddressReaders(ids));
}

let watching = false;

function watchAddress(): void {
  if (watching || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  watching = true;
  const check = () => {
    if (deferred && !sensitiveAddress() && adConsent.granted) load(deferred);
  };
  window.addEventListener('popstate', check);
  window.addEventListener('hashchange', check);
  if (typeof history === 'undefined') return;
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method].bind(history);
    history[method] = ((...args: Parameters<History['pushState']>) => {
      original(...args);
      queueMicrotask(check);
    }) as History['pushState'];
  }
}

/** Both report location.href as they start, so each waits for an ordinary address. */
function loadAddressReaders(ids: TrackingIds): void {
  if (sharedModel()) return;
  if (ids.tiktok_pixel_id && !window.ttq) loadTikTok(ids.tiktok_pixel_id).page();
  if (ids.x_pixel_id && !window.twq) loadX(ids.x_pixel_id);
}

export async function hashedId(id: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * An address no tracker may see: a shared model in the fragment, an exam room (its path is the
 * access code), or a query carrying a sign-in code, token or verifier. The pixels and GTM read the
 * address themselves, so on these they are neither started nor told anything.
 */
export function sensitiveAddress(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = location): boolean {
  return (
    /^#(data=|embed=|code=|ded=)/.test(loc.hash) ||
    /^\/app\/exam(\/|$)/.test(loc.pathname) ||
    /[?&](code|attempt|token|signup_token|refresh_token|verifier|reauth_code)=/.test(loc.search)
  );
}

const sharedModel = (): boolean => sensitiveAddress();

function utms(): Record<string, string> {
  const visit = readVisit();
  return Object.fromEntries(Object.entries(visit).filter(([key]) => key.startsWith('utm_')));
}

async function send(e: Emission): Promise<void> {
  const ids = await (ready ?? Promise.resolve(null));
  if (!loaded && deferred && adConsent.granted && !sensitiveAddress()) load(deferred);
  if (!ids || !loaded || !adConsent.granted) return;
  safe(() => {
    if (ids.meta_pixel_id && !sharedModel()) window.fbq?.(...e.pixel);
    if (ids.gtm_container_id && !sharedModel()) window.dataLayer?.push({ ...e.gtm, ...utms() });
  });
  safe(() => {
    if (sharedModel()) return;
    loadAddressReaders(ids);
    if (ids.tiktok_pixel_id) window.ttq?.track(...e.tiktok);
    const xEvent = e.x && { sign_up: ids.x_sign_up_event_id, first_save: ids.x_first_save_event_id, activation: ids.x_activation_event_id }[e.x.event];
    if (ids.x_pixel_id && e.x && xEvent) window.twq?.('event', xEvent, { conversion_id: e.x.conversion_id });
  });
}

function emit(e: Emission): void {
  const relay = parentRelay();
  if (relay) safe(() => relay(e));
  else void send(e);
}

async function emitHashed(accountId: string, emission: (hash: string) => Emission): Promise<void> {
  const startedIn = session;
  const hash = await hashedId(accountId).catch(() => null);
  if (!hash || session !== startedIn) return;
  emit(emission(hash));
}

export const tracking = {
  signUpClick(placement: string) {
    emit({ pixel: ['trackCustom', 'SignUpClick', { placement }], gtm: { event: 'sign_up_click', placement }, tiktok: ['SignUpClick', { placement }] });
  },
  registrationStart(placement: string) {
    emit({ pixel: ['trackCustom', 'RegistrationStart', { placement }], gtm: { event: 'sign_up_start', placement }, tiktok: ['RegistrationStart', { placement }] });
  },
  registrationStep(step: 'terms') {
    emit({ pixel: ['trackCustom', 'RegistrationStep', { step }], gtm: { event: 'sign_up_step', step }, tiktok: ['RegistrationStep', { step }] });
  },
  completeRegistration(accountId: string) {
    return emitHashed(accountId, eventID => ({
      pixel: ['track', 'CompleteRegistration', {}, { eventID }],
      gtm: { event: 'sign_up', event_id: eventID },
      tiktok: ['CompleteRegistration', {}, { event_id: eventID }],
      x: { event: 'sign_up', conversion_id: eventID },
    }));
  },
  login() {
    emit({ pixel: ['trackCustom', 'Login'], gtm: { event: 'login' }, tiktok: ['Login'] });
  },
  firstSave(accountId: string) {
    return emitHashed(accountId, hash => {
      const eventID = `first_save-${hash}`;
      return {
        pixel: ['trackCustom', 'FirstSave', {}, { eventID }],
        gtm: { event: 'first_save', event_id: eventID },
        tiktok: ['FirstSave', {}, { event_id: eventID }],
        x: { event: 'first_save', conversion_id: eventID },
      };
    });
  },
  /** Same name, id and `via` as the server's Conversions API call, so each platform counts it once. */
  activation(accountId: string, via: 'solve' | 'tutorial') {
    return emitHashed(accountId, hash => {
      const eventID = `activation-${hash}`;
      return {
        pixel: ['trackCustom', 'Activation', { via }, { eventID }],
        gtm: { event: 'activation', event_id: eventID, via },
        tiktok: ['Activation', { via }, { event_id: eventID }],
        x: { event: 'activation', conversion_id: eventID },
      };
    });
  },
};

export function resetTrackingForTests(): void {
  session = Symbol();
  ready = null;
  loaded = false;
  deferred = null;
  watching = false;
}
