import { API_URL } from '../api/client';
import type { GuardHold } from './spend-guard';

let active: GuardHold | null = null;

/** The hold the operation running in this tab spends from, or null when spending control is off. */
export function activeReservation(): GuardHold | null {
  return active;
}

/** Runs `fn` with every request to the Stabileo AI service tied to `hold`; null leaves them as they are. */
export async function withReservation<T>(hold: GuardHold | null, fn: () => Promise<T>): Promise<T> {
  if (!hold) return fn();
  active = hold;
  try {
    return await fn();
  } finally {
    if (active === hold) active = null;
  }
}

/** The sandbox's AI route: a simulated provider that charges the hold, never a real one. */
export function sandboxAiBaseUrl(): string {
  return `${API_URL || globalThis.location?.origin || ''}/api/v1/billing/sandbox/ai`;
}

export function newStepKey(): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `step-${random}`;
}

/** The AI service's request operations each spending operation covers (`StabileoBilling.Estimates`). */
export const COVERED: Record<string, string[]> = {
  chat: ['chat'],
  conversation: ['chat'],
  build_model: ['build_shed', 'build_footbridge', 'build_building'],
  read_plan: ['read_dxf', 'read_pdf', 'read_image'],
  engineering_review: ['engineering_review'],
  edit_model: ['edit_model'],
};

/** The operation a request under `hold` declares: its own when the hold covers it, else the hold's first. */
export function coveredOperation(hold: GuardHold, inferred: string): string {
  const covered = COVERED[hold.operation] ?? [];
  return covered.includes(inferred) ? inferred : (covered[0] ?? inferred);
}
