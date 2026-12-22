import type { AcquisitionSummary, AdAccountsSummary, Money, Share } from '../../lib/api/marketing-admin';
import { costEach, costPer, count, money, percent, ratio } from './ads-format';
import { rate, type AdView } from './ad-accounts';

export type FunnelStageKey = 'spend' | 'impressions' | 'clicks' | 'accounts' | 'first' | 'week1' | 'stayed';
export type FunnelLane = 'ads' | 'stabileo';

export interface FunnelStage {
  key: FunnelStageKey;
  lane: FunnelLane;
  value: string;
  ok?: boolean;
  share?: { pct: string; count: number; of: number };
  link?: string;
  cost?: { value: string; estimated: boolean };
  view?: AdView;
}

type AdsTotals = Pick<AcquisitionSummary, 'accounts'> & { spend?: Money[]; impressions?: number | null; clicks?: number | null };

function shareOf(s: Share): FunnelStage['share'] {
  return { pct: percent(rate(s)), count: s.count, of: s.of };
}

function perAccountAt(spend: Money[] | undefined, accounts: number, r: number | null): string {
  if (r === null) return '—';
  return costPer(spend, accounts * r);
}

/**
 * Every stage reads the same paid accounts: the ads' own figures down to clicks, then what those accounts did.
 * A Stabileo stage counts what its list view counts; its share stays on the accounts old enough to have done it.
 */
export function funnelStages(ads: AdsTotals, accounts: AdAccountsSummary | null): FunnelStage[] {
  const spend = ads.spend;
  const n = accounts?.accounts ?? ads.accounts;
  const firstCount = accounts ? accounts.outcomes.solved + accounts.outcomes.tutorial : null;
  const firstShare: Share | null = accounts && firstCount !== null ? { count: firstCount, of: accounts.tracked } : null;
  const thousand = ads.impressions ? ads.impressions / 1000 : null;

  return [
    { key: 'spend', lane: 'ads', value: money(spend) },
    { key: 'impressions', lane: 'ads', value: count(ads.impressions), cost: { value: costEach(spend, thousand), estimated: false } },
    { key: 'clicks', lane: 'ads', value: count(ads.clicks), link: percent(ratio(ads.clicks, ads.impressions)), cost: { value: costEach(spend, ads.clicks), estimated: false } },
    { key: 'accounts', lane: 'stabileo', view: 'all', value: count(n), link: percent(ratio(n, ads.clicks)), cost: { value: costEach(spend, n), estimated: false } },
    {
      key: 'first', lane: 'stabileo', ok: true, view: 'first',
      value: firstCount === null ? '—' : count(firstCount),
      share: firstShare ? shareOf(firstShare) : undefined,
      cost: firstShare ? { value: perAccountAt(spend, n, rate(firstShare)), estimated: true } : undefined,
    },
    {
      key: 'week1', lane: 'stabileo', view: 'returned',
      value: accounts ? count(accounts.so_far.returned_week1) : '—',
      share: accounts ? shareOf(accounts.returned_week1) : undefined,
    },
    {
      key: 'stayed', lane: 'stabileo', ok: true, view: 'retained',
      value: accounts ? count(accounts.so_far.retained) : '—',
      share: accounts ? shareOf(accounts.retained) : undefined,
      cost: accounts ? { value: perAccountAt(spend, n, rate(accounts.retained)), estimated: true } : undefined,
    },
  ];
}
