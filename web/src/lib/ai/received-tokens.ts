import type { AiLedgerEntry } from '../api/ai';
import { tokenAmount } from './balance-format';

export interface ReceivedTokens {
  micros: number;
  grantId: string;
}

export function receivedTokens(newestFirst: readonly AiLedgerEntry[], seenGrantId: string | null): ReceivedTokens | null {
  const unseen: AiLedgerEntry[] = [];
  for (const entry of newestFirst) {
    if (entry.kind === 'usage' || entry.id === seenGrantId) break;
    if (entry.kind === 'admin_grant') unseen.push(entry);
  }
  // Oldest first: a correction takes off what came before it, never a grant made after it.
  const micros = unseen.reduceRight((left, grant) => Math.max(0, left + grant.amount_micros), 0);
  if (tokenAmount(micros) <= 0 || newestFirst[0].balance_after_micros <= 0) return null;
  return { micros, grantId: unseen[0].id };
}
