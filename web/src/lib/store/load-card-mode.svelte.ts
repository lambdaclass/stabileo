import type { DetailedKind } from '../model/loads/load-kinds';

let detailed = $state(false);
let asked: DetailedKind | null = null;

/** Which "Add load" card is up: it opens on the simple one, and on every kind's when one is asked for. */
export const loadCardMode = {
  get detailed() { return detailed; },
  simple(): void { detailed = false; asked = null; },
  /** Shows the detailed card on this kind of load. */
  open(kind: DetailedKind): void { asked = kind; detailed = true; },
  /** The kind `open` asked for, once. */
  takeKind(): DetailedKind | null { const k = asked; asked = null; return k; },
};
