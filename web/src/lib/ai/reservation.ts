import { API_URL } from '../api/client';
import type { GuardHold } from './spend-guard';

/** Step keys follow the intent and the call's order, so running the intent again on its hold replays instead of charging twice. */
export interface SpendRun {
  readonly hold: GuardHold;
  readonly intent: string;
  nextStep(): string;
}

export function spendRun(hold: GuardHold, intent: string): SpendRun {
  let n = 0;
  return { hold, intent, nextStep: () => `${intent}:${++n}` };
}

/** A request its hold does not cover: refused in the browser, before it is sent or charged. */
export class ReservationMismatch extends Error {
  constructor(readonly operation: string, readonly held: string) {
    super(`a ${operation} request is not part of the ${held} operation that was quoted`);
    this.name = 'ReservationMismatch';
  }
}

/** A held run that cannot reach the sandbox route: it never goes to another provider instead. */
export class SandboxRouteUnavailable extends Error {
  constructor() {
    super('the sandbox AI route needs the Stabileo AI service');
    this.name = 'SandboxRouteUnavailable';
  }
}

/** The sandbox route refused a step (another account's hold, a closed hold, a reused step key, a mismatch): nothing was charged and waiting will not change it. */
export class SpendStepRefused extends Error {
  constructor(readonly status: number) {
    super(`the sandbox AI route refused the step (${status})`);
    this.name = 'SpendStepRefused';
  }
}

/** A managed AI call with no hold while spending control is on or unknown: stopped before it leaves. */
export class SpendNotCovered extends Error {
  constructor(message = 'this AI call has no quote in the sandbox and was not sent') {
    super(message);
    this.name = 'SpendNotCovered';
  }
}

/** The request's own operation, as long as the hold's quote covers it (`covers`, from the server). */
export function declaredOperation(hold: GuardHold, operation: string): string {
  if (!hold.covers.includes(operation)) throw new ReservationMismatch(operation, hold.operation);
  return operation;
}

/** The sandbox's AI route: a simulated provider that charges the hold, never a real one. */
export function sandboxAiBaseUrl(): string {
  return `${API_URL || globalThis.location?.origin || ''}/api/v1/billing/sandbox/ai`;
}
