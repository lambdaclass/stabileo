import type { AcquisitionSummary, AdAccountsSummary, Money } from '../../lib/api/marketing-admin';
import { costEach, count, money, percent, ratio } from './ads-format';
import type { AdView } from './ad-accounts';

export type FunnelStageKey = 'spend' | 'impressions' | 'clicks' | 'accounts' | 'first' | 'week1' | 'stayed';
export type FunnelLane = 'ads' | 'stabileo';

export interface FunnelStage {
  key: FunnelStageKey;
  lane: FunnelLane;
  value: string;
  ok?: boolean;
  /** The share of the stage before that reached this one: exactly this value over that one. */
  link?: string;
  cost?: string;
  view?: AdView;
}

type AdsTotals = Pick<AcquisitionSummary, 'accounts'> & { spend?: Money[]; impressions?: number | null; clicks?: number | null };

/**
 * Every stage reads the same paid accounts: the ads' own figures down to clicks, then what those accounts did,
 * each Stabileo step inside the one before, so the share between two stages is one number over the other.
 */
export function funnelStages(ads: AdsTotals, accounts: AdAccountsSummary | null): FunnelStage[] {
  const spend = ads.spend;
  const n = accounts?.accounts ?? ads.accounts;
  const chain = accounts?.so_far ?? null;
  const thousand = ads.impressions ? ads.impressions / 1000 : null;
  const later = (value: number | undefined, before: number | null | undefined) => ({
    value: count(value),
    link: percent(ratio(value, before)),
    cost: costEach(spend, value),
  });

  return [
    { key: 'spend', lane: 'ads', value: money(spend) },
    { key: 'impressions', lane: 'ads', value: count(ads.impressions), cost: costEach(spend, thousand) },
    { key: 'clicks', lane: 'ads', ...later(ads.clicks ?? undefined, ads.impressions) },
    { key: 'accounts', lane: 'stabileo', view: 'all', ...later(n, ads.clicks) },
    { key: 'first', lane: 'stabileo', view: 'first', ok: true, ...later(chain?.first_result, n) },
    { key: 'week1', lane: 'stabileo', view: 'returned', ...later(chain?.returned_week1, chain?.first_result) },
    { key: 'stayed', lane: 'stabileo', view: 'retained', ok: true, ...later(chain?.retained, chain?.returned_week1) },
  ];
}
