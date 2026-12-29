import { adminApi, type AdminAiEntry } from '../lib/api/admin';
import { TOKEN_MICROS } from '../lib/ai/balance-format';
import { adminAuth } from './admin-auth.svelte';
import { adminFeedback } from './admin-insights.svelte';

export type BalanceMode = 'add' | 'set';

/**
 * Adds tokens to an account or brings it to a number of tokens, then closes its open request for
 * trial tokens. A balance already at the target records nothing (`entry` is null). The change
 * stands even when closing fails: `closeError` says so.
 */
export async function changeBalance(
  account: { id: string; request_id?: string | null; balance_micros?: number },
  mode: BalanceMode,
  tokens: number,
  note: string,
): Promise<{ entry: AdminAiEntry | null; closeError: unknown }> {
  if (!Number.isInteger(tokens) || (mode === 'add' ? tokens === 0 : tokens < 0)) throw new Error('changeBalance: not an amount');
  const micros = tokens * TOKEN_MICROS;
  const entry =
    mode === 'set' && account.balance_micros === micros
      ? null
      : await adminAuth.call(() => (mode === 'add' ? adminApi.aiGrant(account.id, micros, note) : adminApi.aiSetBalance(account.id, micros, note)));
  let closeError: unknown = null;
  if (account.request_id) {
    try {
      await adminFeedback.setStatus(account.request_id, 'done');
    } catch (e) {
      closeError = e;
    }
  }
  return { entry, closeError };
}
