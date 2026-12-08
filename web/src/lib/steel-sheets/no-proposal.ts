/**
 * Why a group has no proposal, in words a designer acts on: what governs it, and what would change
 * it. Slenderness is its own case, because no profile of a family can buy it back with strength.
 */
import type { SheetGroup } from './sheet';
import { num } from './format';

type Tp = (key: string, params?: Record<string, string | number>) => string;

const SLENDER = /^(E\.?2|D\.?1)$/;

export function noProposalReason(group: Pick<SheetGroup, 'governing'> | null | undefined, tp: Tp): string {
  const row = group?.governing?.governing;
  if (row && SLENDER.test(row.clause ?? '') && row.demand !== undefined && row.capacity !== undefined) {
    return tp('steelSheet.proposal.noneSlender', { klr: num(row.demand, 0), limit: num(row.capacity, 0), clause: row.clause ?? '' });
  }
  return tp('steelSheet.proposal.noneStrength', { clause: row?.clause ?? '—' });
}
