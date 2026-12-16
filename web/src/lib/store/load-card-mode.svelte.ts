import type { DetailedKind } from '../model/loads/load-kinds';

const KEY = 'stabileo-load-card';

function saved(): 'simple' | 'detailed' {
  try {
    return globalThis.localStorage?.getItem(KEY) === 'detailed' ? 'detailed' : 'simple';
  } catch {
    return 'simple';
  }
}

let mode = $state<'simple' | 'detailed'>(saved());
let asked: DetailedKind | null = null;

/** Which "Add load" card opens: the simple one or every kind of load. Remembered on this device. */
export const loadCardMode = {
  get detailed() { return mode === 'detailed'; },
  set detailed(v: boolean) {
    mode = v ? 'detailed' : 'simple';
    try { globalThis.localStorage?.setItem(KEY, mode); } catch { /* private mode */ }
  },
  /** Opens the detailed card on this kind of load. */
  open(kind: DetailedKind): void { asked = kind; this.detailed = true; },
  /** The kind `open` asked for, once. */
  takeKind(): DetailedKind | null { const k = asked; asked = null; return k; },
};
