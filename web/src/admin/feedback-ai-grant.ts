import { adminApi, type AdminAiEntry, type AdminFeedback } from '../lib/api/admin';
import { tp } from '../lib/i18n';
import { adminAuth } from './admin-auth.svelte';
import { adminFeedback } from './admin-insights.svelte';

export const TRIAL_PRESETS_TOKENS = [100, 500, 1000] as const;

/** The grant stands even when closing the request fails: `closeError` says so, and the caller must not grant again. */
export async function grantRequestedTokens(request: AdminFeedback, micros: number): Promise<{ entry: AdminAiEntry; closeError: unknown }> {
  const account = request.account;
  if (!account || !Number.isInteger(micros) || micros <= 0) throw new Error('grantRequestedTokens: no account or no amount');
  const note = tp('admin.ai.request.note', { date: request.inserted_at.slice(0, 10) });
  const entry = await adminAuth.call(() => adminApi.aiGrant(account.id, micros, note));
  let closeError: unknown = null;
  if (request.status !== 'done') {
    try {
      await adminFeedback.setStatus(request.id, 'done');
    } catch (e) {
      closeError = e;
    }
  }
  return { entry, closeError };
}
