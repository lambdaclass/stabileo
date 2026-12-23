export type UsageChoice = 'granted' | 'denied' | 'undecided';

export const USAGE_CONSENT_KEY = 'stabileo-usage-consent';

/**
 * The wording a "yes" was given to. Earlier sign-up forms stored a "yes" by default, so a stored
 * "yes" without this version is not an answer; a "no" from any version stays a "no".
 */
export const USAGE_CONSENT_VERSION = '2026-12-22';

export function readChoice(raw: string | null): UsageChoice {
  if (!raw) return 'undecided';
  try {
    const stored = JSON.parse(raw) as { choice?: unknown; version?: unknown };
    if (stored.choice === 'denied') return 'denied';
    if (stored.choice === 'granted' && stored.version === USAGE_CONSENT_VERSION) return 'granted';
    return 'undecided';
  } catch {
    return 'undecided';
  }
}

function read(): UsageChoice {
  try {
    return readChoice(localStorage.getItem(USAGE_CONSENT_KEY));
  } catch {
    return 'undecided';
  }
}

let choice = $state<UsageChoice>(read());
const listeners = new Set<(c: UsageChoice) => void>();

function announce(next: UsageChoice): void {
  for (const l of listeners) l(next);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key !== USAGE_CONSENT_KEY && e.key !== null) return;
    const next = e.key === null ? 'undecided' : readChoice(e.newValue);
    if (next === choice) return;
    choice = next;
    announce(next);
  });
}

export const usageConsent = {
  get choice() { return choice; },
  get granted() { return choice === 'granted'; },
  get decided() { return choice !== 'undecided'; },

  set(next: 'granted' | 'denied'): void {
    choice = next;
    try {
      localStorage.setItem(USAGE_CONSENT_KEY, JSON.stringify({ choice: next, version: USAGE_CONSENT_VERSION, at: new Date().toISOString() }));
    } catch {
      /* private mode: the choice holds for this visit */
    }
    announce(next);
  },

  /** After an erasure: a "yes" goes with the account, a "no" stays with the browser. */
  forget(): void {
    if (choice === 'denied') return;
    choice = 'undecided';
    try {
      localStorage.removeItem(USAGE_CONSENT_KEY);
    } catch {
      /* nothing was kept */
    }
    announce('undecided');
  },

  onChange(listener: (c: UsageChoice) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
