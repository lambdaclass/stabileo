import { revokeVendors } from './vendors';
import { clearAdCookies } from './visit';

export type AdConsentState = 'granted' | 'denied' | null;

const KEY = 'stb_ad_consent';
/** Only a refusal is asked again; an acceptance stands until the person withdraws it. */
export const REFUSAL_MAX_AGE_MS = 182 * 24 * 3600_000;

type Stored = { v: 'granted' | 'denied'; at: number };

function write(choice: Stored): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    /* the choice holds for this page only */
  }
}

function read(now = Date.now()): AdConsentState {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === 'granted' || raw === 'denied') {
    write({ v: raw, at: now });
    return raw;
  }
  try {
    const stored = JSON.parse(raw ?? 'null') as Partial<Stored> | null;
    if (stored?.v === 'granted') return 'granted';
    if (stored?.v === 'denied' && typeof stored.at === 'number' && now - stored.at < REFUSAL_MAX_AGE_MS) return 'denied';
  } catch {
    return null;
  }
  return null;
}

function globalPrivacyControl(): boolean {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

let state = $state<AdConsentState>(read());
let available = $state(false);
let asking = $state(false);
const onGrant = new Set<() => void>();

export const adConsent = {
  get state() { return state; },
  get granted() { return state === 'granted'; },
  get available() { return available; },
  get asking() { return asking; },

  /** A browser that sends Global Privacy Control has already declined: it is not asked, and can still accept from the footer or the editor. */
  offer(grant: () => void): void {
    available = true;
    onGrant.add(grant);
    if (state === 'granted') grant();
    else if (state === null && globalPrivacyControl()) state = 'denied';
    else if (state === null) asking = true;
  },

  /** `reload: false` keeps the page (the editor's work); the loaded trackers are told to stop instead. */
  decide(next: 'granted' | 'denied', { reload = true }: { reload?: boolean } = {}): void {
    const before = state;
    state = next;
    asking = false;
    write({ v: next, at: Date.now() });
    if (next === 'granted' && before !== 'granted') for (const grant of onGrant) grant();
    if (next === 'denied') {
      revokeVendors();
      clearAdCookies();
      // A loaded pixel or GTM container cannot be unloaded; only a new page is free of them.
      if (before === 'granted' && reload) location.reload();
    }
  },

  reopen(): void {
    if (!available) return;
    asking = true;
  },

  reloadForTests(now = Date.now()): void {
    state = read(now);
  },

  resetForTests(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* no storage */
    }
    state = null;
    available = false;
    asking = false;
    onGrant.clear();
  },
};
