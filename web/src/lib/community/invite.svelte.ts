export const INVITE_KEY = 'stb_community_invite';
const DELAY_MS = 2500;
const SHOWN_MS = 8000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function localStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function shownBefore(store: Store | null): boolean {
  try {
    return !store || !!store.getItem(INVITE_KEY);
  } catch {
    return true;
  }
}

/** True the first time only, and never where storage is blocked: silence rather than asking after every solve. */
export function claimInvite(store: Store | null = localStore()): boolean {
  if (shownBefore(store)) return false;
  try {
    store!.setItem(INVITE_KEY, new Date().toISOString().slice(0, 10));
    return true;
  } catch {
    return false;
  }
}

const automated = () => typeof navigator !== 'undefined' && navigator.webdriver === true;

let waiting = $state(false);
let offered = false;

/** The invitation to the repository and the Discord, once per browser. It takes its turn among the app's notices (`notices/notice-order.ts`). */
export const communityInvite = {
  get waiting() { return waiting; },
  offer(store: Store | null = localStore()): void {
    if (offered || automated() || shownBefore(store)) return;
    offered = true;
    setTimeout(() => { waiting = true; }, DELAY_MS);
  },
  /** On screen: from here on it does not come back. Answers what undoes its own closing. */
  shown(store: Store | null = localStore()): () => void {
    if (!claimInvite(store)) {
      waiting = false;
      return () => {};
    }
    const closing = setTimeout(() => { waiting = false; }, SHOWN_MS);
    return () => { clearTimeout(closing); waiting = false; };
  },
  close(): void { waiting = false; },
};
