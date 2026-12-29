import { request } from './client';
const BASE = '/api/v1/admin/marketing';

export interface SpendSync {
  at: string;
  ok: boolean;
  lines?: number;
  days?: number;
  error?: string;
  rate_limited?: boolean;
  retry_after_minutes?: number;
  retry_at?: string;
}

export interface MarketingSettings {
  meta_pixel_id: string | null;
  gtm_container_id: string | null;
  meta_capi_access_token: boolean;
  meta_capi_test_event_code: string | null;
  meta_ads_account_id?: string | null;
  meta_ads_access_token?: boolean;
  tiktok_pixel_id?: string | null;
  tiktok_events_access_token?: boolean;
  tiktok_test_event_code?: string | null;
  x_pixel_id?: string | null;
  x_conversions_access_token?: boolean;
  x_sign_up_event_id?: string | null;
  x_first_save_event_id?: string | null;
  x_activation_event_id?: string | null;
  meta_ad_spend_sync?: SpendSync | null;
}

export interface Money {
  currency: string;
  amount: string;
}

export type SpendSource = 'meta_api' | 'manual' | 'import';

export interface SpendLine {
  id: string;
  source: SpendSource;
  channel: string;
  campaign: string;
  ad_set: string | null;
  ad: string | null;
  day_from: string;
  day_to: string;
  amount: string;
  currency: string;
  impressions?: number | null;
  clicks?: number | null;
  inserted_at: string;
}

export interface SpendInput {
  channel: string;
  campaign: string;
  ad_set?: string;
  ad?: string;
  day_from: string;
  day_to: string;
  amount: string;
  currency: string;
}

export interface AcquisitionSummary {
  accounts: number;
  paid: number;
  analyzed: number;
  saved: number;
  exported: number;
  /** Finished a walkthrough. */
  tutorial?: number;
  /** Solved or finished a walkthrough within a week of signing up: the conversion the ads optimise for. */
  activated?: number;
  return_eligible: number;
  returned: number;
  median_hours_to_save: number | null;
  median_hours_to_activation?: number | null;
  spend?: Money[];
  impressions?: number | null;
  clicks?: number | null;
}

export type AdSummary = AcquisitionSummary & { ad: string | null };
export type AdSetSummary = AcquisitionSummary & { ad_set: string | null; ads: AdSummary[] };
export type CampaignSummary = AcquisitionSummary & { channel: string; campaign: string; ad_sets: AdSetSummary[] };

export interface CountryTally { accounts: number; activated: number }
/** `country` is an ISO code, or `unknown` when neither the sign-up address nor the profile names one. */
export type CountrySummary = AcquisitionSummary & {
  country: string;
  channels: (CountryTally & { channel: string })[];
  campaigns: (CountryTally & { channel: string; campaign: string })[];
};

export interface Acquisition {
  period: { from: string; to: string };
  totals: AcquisitionSummary & { ads?: AcquisitionSummary };
  channels: (AcquisitionSummary & { channel: string })[];
  triggers: (AcquisitionSummary & { trigger: string })[];
  campaigns: CampaignSummary[];
  countries?: CountrySummary[];
  daily: { date: string; accounts: number; by_channel: Record<string, number> }[];
}

export type AdOutcome = 'solved' | 'tutorial' | 'none' | 'untracked';
export const AD_OUTCOMES: AdOutcome[] = ['solved', 'tutorial', 'none', 'untracked'];

export interface Share {
  count: number;
  of: number;
}

export interface AdAccount {
  id: string;
  name: string | null;
  email: string;
  signed_up_at: string;
  channel: string;
  campaign: string | null;
  ad_set: string | null;
  ad: string | null;
  tracked: boolean;
  outcome: AdOutcome;
  solved_at: string | null;
  tutorial_at: string | null;
  saved_at: string | null;
  exported_at: string | null;
  /** Reported to the ad platforms as Activation: a first result within the first week. */
  activated: boolean;
  hours_to_first_result: number | null;
  returned_week1: boolean;
  week1_eligible: boolean;
  /** Met the admin's definition of an active account from day 8 on, counting only the days from day 8. */
  retained: boolean;
  retained_on: string | null;
  retained_eligible: boolean;
  days_active: number;
  last_active_on: string | null;
  category: LifecycleCategory | null;
  cohort: string;
  age: number;
}

export interface AdAccountsSummary {
  accounts: number;
  tracked: number;
  outcomes: Record<AdOutcome, number>;
  saved: number;
  activated: number;
  active_now: number;
  returned_week1: Share;
  retained: Share;
  /** The funnel, each step inside the one before, whatever the account's age: what the list views count. */
  so_far: { first_result: number; returned_week1: number; retained: number };
  retained_by_outcome: Record<Exclude<AdOutcome, 'untracked'>, Share>;
  median_hours_to_first_result: number | null;
}

export interface AdCohort {
  week: string;
  accounts: number;
  tracked: number;
  first_result: number;
  solved: number;
  /** Weeks 1 to 4 after signing up: who used the app in each, among the accounts old enough for it. */
  weeks: Share[];
}

export interface AdAccounts {
  period: { from: string; to: string };
  /** The definition staying was measured with, and the day after sign-up from which an account is judged. */
  retention: { definition: SavedActiveDefinition; judged_after: number };
  totals: AdAccountsSummary;
  organic: AdAccountsSummary;
  cohorts: AdCohort[];
  accounts: AdAccount[];
  truncated: boolean;
}

export type LifecycleCategory = 'new' | 'active' | 'occasional' | 'dormant' | 'never_returned' | 'untracked';
export const LIFECYCLE_CATEGORIES: LifecycleCategory[] = ['new', 'active', 'occasional', 'dormant', 'never_returned', 'untracked'];
export type ActiveRequirement = 'first_analysis' | 'first_save' | 'first_export' | 'activation';

/**
 * Who counts as active: on at least `min_days` of the last `window` days; or, with `weeks`, on
 * `min_days` days a week in `min_weeks` of the last `weeks` weeks. Either, having reached `require`.
 */
export interface ActiveDefinitionParams {
  min_days: number;
  window?: number;
  weeks?: number;
  min_weeks?: number;
  require?: ActiveRequirement;
}

export interface SavedActiveDefinition {
  min_days: number;
  window: number;
  weeks: number | null;
  min_weeks: number | null;
  require: ActiveRequirement | null;
}

export interface Lifecycle {
  definition: SavedActiveDefinition;
  period: { from: string; to: string };
  accounts: number;
  daily: { date: string; signups: number; active: number }[];
  categories: Record<LifecycleCategory, number>;
}

export type PeriodQuery = { days: number } | { from: string; to: string };

function query(params: object): string {
  return `?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()}`;
}

export const marketingAdminApi = {
  async settings(): Promise<MarketingSettings> {
    return (await request<{ data: MarketingSettings }>('GET', `${BASE}/settings`, { auth: true })).data;
  },
  async acquisition(period: PeriodQuery): Promise<Acquisition> {
    return (await request<{ data: Acquisition }>('GET', `${BASE}/acquisition${query(period)}`, { auth: true })).data;
  },
  async adAccounts(period: PeriodQuery): Promise<AdAccounts> {
    return (await request<{ data: AdAccounts }>('GET', `${BASE}/ad-accounts${query(period)}`, { auth: true })).data;
  },
  async activeDefinition(): Promise<SavedActiveDefinition> {
    return (await request<{ data: SavedActiveDefinition }>('GET', `${BASE}/active-definition`, { auth: true })).data;
  },
  async saveActiveDefinition(definition: ActiveDefinitionParams): Promise<SavedActiveDefinition> {
    return (await request<{ data: SavedActiveDefinition }>('PUT', `${BASE}/active-definition`, { body: definition, auth: true })).data;
  },
  /** With no definition the server uses the panel's. */
  async lifecycle(period: PeriodQuery, definition: Partial<ActiveDefinitionParams> = {}, institution?: string | null): Promise<Lifecycle> {
    const params = { ...period, ...definition, ...(institution ? { institution } : {}) };
    return (await request<{ data: Lifecycle }>('GET', `${BASE}/lifecycle${query(params)}`, { auth: true })).data;
  },
  listSpend(params: Record<string, string | number> = {}): Promise<{ data: SpendLine[]; meta: { total: number; limit: number; offset: number } }> {
    const qs = Object.keys(params).length ? query(params) : '';
    return request('GET', `${BASE}/spend${qs}`, { auth: true });
  },
  async createSpend(input: SpendInput): Promise<SpendLine> {
    return (await request<{ data: SpendLine }>('POST', `${BASE}/spend`, { body: input, auth: true })).data;
  },
  async deleteSpend(id: string): Promise<SpendLine> {
    return (await request<{ data: SpendLine }>('DELETE', `${BASE}/spend/${encodeURIComponent(id)}`, { auth: true })).data;
  },
  async importSpend(csv: string, channel: string): Promise<{ lines: number }> {
    return (await request<{ data: { lines: number } }>('POST', `${BASE}/spend/import`, { body: { csv, channel }, auth: true })).data;
  },
  async syncSpend(days = 30): Promise<{ queued: boolean; days: number }> {
    return (await request<{ data: { queued: boolean; days: number } }>('POST', `${BASE}/spend/sync`, { body: { days }, auth: true })).data;
  },
};
