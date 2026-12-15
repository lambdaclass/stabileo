const KEY = 'stabileo-load-card';

function saved(): 'simple' | 'detailed' {
  try {
    return globalThis.localStorage?.getItem(KEY) === 'detailed' ? 'detailed' : 'simple';
  } catch {
    return 'simple';
  }
}

let mode = $state<'simple' | 'detailed'>(saved());

/** Which "Add load" card opens: the simple one or every kind of load. Remembered on this device. */
export const loadCardMode = {
  get detailed() { return mode === 'detailed'; },
  set detailed(v: boolean) {
    mode = v ? 'detailed' : 'simple';
    try { globalThis.localStorage?.setItem(KEY, mode); } catch { /* private mode */ }
  },
};
