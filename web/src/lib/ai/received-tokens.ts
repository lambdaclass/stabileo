import type { AiLedgerEntry } from '../api/ai';
import { tokenAmount } from './balance-format';

export interface ReceivedTokens {
  micros: number;
  grantId: string;
}

export function receivedTokens(newestFirst: readonly AiLedgerEntry[], seenGrantId: string | null): ReceivedTokens | null {
  let micros = 0;
  let grantId: string | null = null;
  for (const entry of newestFirst) {
    if (entry.kind === 'usage' || entry.id === seenGrantId) break;
    if (entry.kind !== 'admin_grant') continue;
    grantId ??= entry.id;
    micros += entry.amount_micros;
  }
  if (grantId === null || tokenAmount(micros) <= 0 || newestFirst[0].balance_after_micros <= 0) return null;
  return { micros, grantId };
}
