import '../billing/spend-i18n';
import { billing } from '../features';
import { billingStore } from '../billing/store.svelte';
import { aiService } from './service.svelte';
import type { GuardOutcome, SpendEstimate } from './spend-guard';

/**
 * Whether the AI panel's work goes through spending control: plans built in, billing on and in
 * the sandbox, and the AI coming from the Stabileo service. Anything else runs as it always did.
 */
export async function spendControlOn(): Promise<boolean> {
  if (!billing() || !aiService.active) return false;
  if (!billingStore.config) await billingStore.loadConfig();
  return billingStore.available && billingStore.sandbox;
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
  private resolve: ((yes: boolean) => void) | null = null;

  ask(estimate: SpendEstimate): Promise<boolean> {
    this.resolve?.(false);
    this.pending = estimate;
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(yes: boolean): void {
    this.resolve?.(yes);
    this.resolve = null;
    this.pending = null;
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
      return { key: 'spend.unavailable', tone: 'warning' };
    case 'uncertain':
      return { key: 'spend.uncertain', tone: 'warning' };
    default:
      return null;
  }
}
