import { billing } from '../features';
import { aiService } from './service.svelte';
import { abandon, type GuardOutcome, type SpendControl, type SpendEstimate } from './spend-guard';
import { ReservationMismatch, SandboxRouteUnavailable, SpendNotCovered, SpendStepRefused } from './reservation';
import type { LlmImage } from './providers/types';

/**
 * What a billing configuration says about spending control. Only `enabled: false` turns it off;
 * enabled in the sandbox it is on; enabled live, or anything it does not say clearly, is
 * `unknown`, since this line never spends live.
 */
export function controlFrom(config: unknown): SpendControl {
  if (!config || typeof config !== 'object') return 'unknown';
  const c = config as { enabled?: unknown; mode?: unknown; sandbox?: unknown };
  if (typeof c.enabled !== 'boolean' || (c.mode !== 'test' && c.mode !== 'live') || c.sandbox !== (c.mode === 'test')) return 'unknown';
  if (!c.enabled) return 'off';
  return c.mode === 'test' ? 'on' : 'unknown';
}

/**
 * Whether managed AI goes through spending control, read afresh from the server for every
 * decision. Off without billing in the build, without the Stabileo service, or when the
 * configuration says `enabled: false`; unknown when it cannot be read or answers anything else,
 * a 404 included, since a missing route does not show the service is off.
 */
export async function spendControlState(): Promise<SpendControl> {
  if (!billing() || !aiService.active) return 'off';
  const [{ billingStore }, { billingApi }] = await Promise.all([import('../billing/store.svelte'), import('../api/billing'), import('../billing/spend-i18n'), import('./spend-panel-i18n')]);
  try {
    billingStore.config = await billingApi.config();
  } catch {
    billingStore.config = null;
    return 'unknown';
  }
  const control = controlFrom(billingStore.config);
  if (control === 'unknown') billingStore.config = null;
  return control;
}

/** A panel request whose spending is not settled yet: retried with the same key, never twice under two. */
export interface KeptIntent {
  key: string;
  /** What the retry runs again: the request the person sent, or the fix of the solver's issues. */
  kind: 'send' | 'fix';
  tabId: string;
  accountId: string | null;
  text: string;
  images: LlmImage[];
  /** What the request carried besides its text, sent again with it. */
  again?: { checks?: string[]; prompt?: string; digest?: string; intent?: 'build' | 'ask'; appTurn?: number; keepReading?: boolean };
  /** A reservation was asked for, so a hold may exist under this key: looked up before a retry and released when dropped. */
  mayHold: boolean;
}

class PanelIntents {
  kept = $state<KeptIntent | null>(null);

  newKey(): string {
    return `panel-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  }

  keep(intent: KeptIntent): void {
    this.kept = intent;
  }

  settled(key: string): void {
    if (this.kept?.key === key) this.kept = null;
  }

  /** The person moved on (another request, project or account): the kept hold, if still open, is released. */
  drop(): void {
    const kept = this.kept;
    this.kept = null;
    if (kept?.mayHold) void abandon(kept.key).catch(() => undefined);
  }
}

export const panelIntents = new PanelIntents();

/** Outcomes after which the same intent may be retried: nothing is known to have finished. */
export const KEEP_INTENT: ReadonlySet<GuardOutcome<unknown>['status']> = new Set(['uncertain', 'interrupted', 'unavailable']);

export function mayHold(outcome: GuardOutcome<unknown>): boolean {
  return outcome.status === 'uncertain' || outcome.status === 'interrupted' || (outcome.status === 'unavailable' && outcome.afterReserving === true);
}

/** The spending-control operation a panel request is, from what it carries. */
export function spendOperation(images: number, withModel: boolean, intent?: 'build' | 'ask'): { operation: string; sheets?: number } {
  if (images > 0) return { operation: 'read_plan', sheets: images };
  if (intent === 'ask') return { operation: 'chat' };
  return { operation: withModel ? 'edit_model' : 'build_model' };
}

/** The panel's own confirmation: one question at a time, answered with its buttons, never a browser dialog. */
class SpendPrompt {
  pending = $state<SpendEstimate | null>(null);
  /** The tab whose request asks: only its chat shows the question. */
  tabId = $state<string | null>(null);
  private resolve: ((yes: boolean) => void) | null = null;

  /** Answered no when the request is cancelled, as closing its tab does, so its place in the service is let go. */
  ask(estimate: SpendEstimate, tabId: string | null = null, signal?: AbortSignal): Promise<boolean> {
    this.resolve?.(false);
    if (signal?.aborted) return Promise.resolve(false);
    this.pending = estimate;
    this.tabId = tabId;
    return new Promise((resolve) => {
      this.resolve = resolve;
      signal?.addEventListener('abort', () => { if (this.resolve === resolve) this.answer(false); }, { once: true });
    });
  }

  answer(yes: boolean): void {
    this.resolve?.(yes);
    this.resolve = null;
    this.pending = null;
    this.tabId = null;
  }
}

export const spendPrompt = new SpendPrompt();

/** The message the panel shows when spending control kept an operation from running; null when it ran. */
export function notRunMessage(outcome: GuardOutcome<unknown>): { key: string; tone: 'warning' | 'info' } | null {
  switch (outcome.status) {
    case 'refused':
      return { key: `spend.blocked.${outcome.reason}`, tone: 'warning' };
    case 'declined':
      return { key: 'ai.spend.declined', tone: 'info' };
    case 'unavailable':
      return { key: outcome.reason === 'config' ? 'spend.configUnknown' : 'spend.unavailable', tone: 'warning' };
    case 'uncertain':
      return { key: 'spend.uncertain', tone: 'warning' };
    case 'interrupted':
      return { key: 'spend.interrupted', tone: 'warning' };
    case 'closed':
      return { key: 'spend.closedIntent', tone: 'info' };
    case 'cancelled':
      return { key: 'ai.requestCancelled', tone: 'info' };
    default:
      return null;
  }
}

/** The panel's words for a held run the spending control stopped, or null for any other failure. */
export function spendErrorKey(e: unknown): string | null {
  if (e instanceof ReservationMismatch || e instanceof SpendStepRefused) return 'spend.stepRefused';
  if (e instanceof SandboxRouteUnavailable) return 'spend.sandboxOnly';
  if (e instanceof SpendNotCovered) return 'spend.notCovered';
  return null;
}
