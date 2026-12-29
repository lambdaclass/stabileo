export const INVITE_KEY = 'stb_community_invite';
const DELAY_MS = 2500;
const SHOWN_MS = 8000;
const READ_MS = 1000;
const FRESH_MS = 60_000;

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

/** Writes an empty mark, which does not count as shown. */
function canRemember(store: Store | null): boolean {
  try {
    store!.setItem(INVITE_KEY, '');
    return true;
  } catch {
    return false;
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
let onScreen = false;

/** The invitation to the repository and the Discord, once per browser. It takes its turn among the app's notices (`notices/notice-order.ts`), and an analysis a minute old no longer brings it. */
export const communityInvite = {
  get waiting() { return waiting; },
  offer(store: Store | null = localStore()): void {
    if (offered || automated() || shownBefore(store) || !canRemember(store)) return;
    offered = true;
    setTimeout(() => { waiting = true; }, DELAY_MS);
    setTimeout(() => {
      if (onScreen || !waiting) return;
      waiting = false;
      offered = false;
    }, FRESH_MS);
  },
  /** On screen. It counts as shown once there was time to read it; taken away before that, it waits for its place again. */
  shown(store: Store | null = localStore()): () => void {
    if (shownBefore(store)) {
      waiting = false;
      return () => {};
    }
    onScreen = true;
    let read = false;
    const reading = setTimeout(() => { read = true; if (!claimInvite(store)) waiting = false; }, READ_MS);
    const closing = setTimeout(() => { waiting = false; }, SHOWN_MS);
    return () => {
      onScreen = false;
      clearTimeout(reading);
      clearTimeout(closing);
      if (read) waiting = false;
    };
  },
  close(store: Store | null = localStore()): void {
    claimInvite(store);
    waiting = false;
  },
};
