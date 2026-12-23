import type { ReadStair } from './to-structure';

let pending = $state<{ shown: string; prompt: string } | null>(null);
let stairs: readonly ReadStair[] = [];

export const planHandoff = {
  get pending() { return pending; },
  /** The stairs of the reading last sent: the building drawn from it lays its stairs on them. */
  get stairs() { return stairs; },
  send(shown: string, prompt: string, read: readonly ReadStair[] = []) { pending = { shown, prompt }; stairs = read; },
  take() { const p = pending; pending = null; return p; },
};
