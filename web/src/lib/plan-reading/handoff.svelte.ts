import type { ConfirmedReading } from './stair-study';

let pending = $state<{ tab: string | null; shown: string; prompt: string; reading: ConfirmedReading } | null>(null);

/** A confirmed reading's request, waiting for the AI panel of its tab to send it; the reading goes with it, never left behind for a later build. */
export const planHandoff = {
  get pending() { return pending; },
  send(tab: string | null, shown: string, prompt: string, reading: ConfirmedReading) { pending = { tab, shown, prompt, reading }; },
  take() { const p = pending; pending = null; return p; },
};
