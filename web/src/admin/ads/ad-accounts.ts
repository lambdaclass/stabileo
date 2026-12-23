import type { AdAccount, AdOutcome, Share } from '../../lib/api/marketing-admin';

export type AdView = 'all' | 'first' | AdOutcome | 'returned' | 'retained' | 'lost';
export const AD_VIEWS: AdView[] = ['all', 'first', 'solved', 'tutorial', 'none', 'untracked', 'returned', 'retained', 'lost'];

export type Standing = 'yes' | 'no' | 'pending';

/** The campaign filter's value for accounts whose ad carried no campaign; `''` is every campaign. */
export const NO_CAMPAIGN = '(none)';

export function rate(share: Share | undefined): number | null {
  return share && share.of > 0 ? share.count / share.of : null;
}

/** Whether the account came back in its first week; `pending` until that week has ended, unless it already did. */
export function week1(row: AdAccount): Standing {
  if (row.returned_week1) return 'yes';
  return row.week1_eligible ? 'no' : 'pending';
}

/** Whether it used the app after its first week; `pending` until day 14 has ended, unless it already did. */
export function stayed(row: AdAccount): Standing {
  if (row.retained) return 'yes';
  return row.retained_eligible ? 'no' : 'pending';
}

const firstResult = (row: AdAccount) => row.outcome === 'solved' || row.outcome === 'tutorial';

/** `first`, `returned` and `retained` are the funnel's steps, each inside the one before. */
function inView(row: AdAccount, view: AdView): boolean {
  if (view === 'all') return true;
  if (view === 'first') return firstResult(row);
  if (view === 'returned') return firstResult(row) && row.returned_week1;
  if (view === 'retained') return firstResult(row) && row.returned_week1 && row.retained;
  if (view === 'lost') return row.tracked && week1(row) === 'no' && !row.retained;
  return row.outcome === view;
}

export interface AdFilter {
  view: AdView;
  campaign: string;
  search: string;
}

export function filterAccounts(rows: AdAccount[], filter: AdFilter): AdAccount[] {
  const needle = filter.search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      inView(row, filter.view) &&
      (filter.campaign === '' || (filter.campaign === NO_CAMPAIGN ? !row.campaign : row.campaign === filter.campaign)) &&
      (needle === '' || row.email.toLowerCase().includes(needle) || (row.name ?? '').toLowerCase().includes(needle)),
  );
}

export function viewCounts(rows: AdAccount[]): Record<AdView, number> {
  return Object.fromEntries(AD_VIEWS.map((view) => [view, rows.filter((row) => inView(row, view)).length])) as Record<AdView, number>;
}

/** The campaigns named in `rows`, sorted, and whether any row carries none. */
export function campaignsOf(rows: AdAccount[]): { names: string[]; unnamed: boolean } {
  const names = [...new Set(rows.flatMap((row) => (row.campaign ? [row.campaign] : [])))].sort((a, b) => a.localeCompare(b));
  return { names, unnamed: rows.some((row) => !row.campaign) };
}

export const CSV_HEADERS = [
  'name', 'email', 'signed_up_at', 'channel', 'campaign', 'ad_set', 'ad', 'outcome', 'solved_at', 'tutorial_at',
  'activation_reported', 'saved_at', 'returned_week1', 'retained', 'days_active', 'last_active_on', 'today',
] as const;

export function csvRows(rows: AdAccount[]): string[][] {
  return rows.map((row) => [
    row.name ?? '', row.email, row.signed_up_at, row.channel, row.campaign ?? '', row.ad_set ?? '', row.ad ?? '', row.outcome,
    row.solved_at ?? '', row.tutorial_at ?? '', row.activated ? 'yes' : 'no', row.saved_at ?? '', week1(row), stayed(row),
    String(row.days_active), row.last_active_on ?? '', row.category ?? '',
  ]);
}
