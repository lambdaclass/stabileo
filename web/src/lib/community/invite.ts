/**
 * After the first analysis that works, once per browser, a quiet note: Stabileo is open source,
 * here is the repository to star and the Discord to join. Kept in localStorage, which holds only
 * that it was shown; nothing about the person.
 */
export const INVITE_KEY = 'stb_community_invite';
export const INVITE_ACTION = 'community-invite';
const DELAY_MS = 2500;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function localStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** True the first time only. Where storage is blocked it never shows: better silent than every solve. */
export function claimInvite(store: Store | null = localStore()): boolean {
  if (!store) return false;
  try {
    if (store.getItem(INVITE_KEY)) return false;
    store.setItem(INVITE_KEY, new Date().toISOString().slice(0, 10));
    return true;
  } catch {
    return false;
  }
}

// Like the other notices asked once, not shown to automated browsers: it would sit over what an end-to-end test clicks.
const automated = () => typeof navigator !== 'undefined' && navigator.webdriver === true;

/** Waits a moment so the results land first and the note does not cover them as they draw. */
export function inviteToCommunity(show: () => void, store: Store | null = localStore(), delayMs = DELAY_MS): boolean {
  if (automated() || !claimInvite(store)) return false;
  setTimeout(show, delayMs);
  return true;
}
