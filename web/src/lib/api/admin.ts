import { API_URL, request } from './client';
import type { Account, Consents, Session } from './auth';

export interface LoginInput {
  email: string;
  password: string;
}

export interface Place {
  country: string;
  region: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
}

export interface Annotation {
  name: string | null;
  company: string | null;
  job_title: string | null;
  country: string | null;
  institution_id: string | null;
  notes: string | null;
  updated_at?: string;
}

export type AnnotationInput = Partial<Record<'name' | 'company' | 'job_title' | 'country' | 'institution_id' | 'notes', string | null>>;

export type InstitutionKind = 'university' | 'company' | 'government' | 'professional' | 'school' | 'other';

export interface Institution {
  id: string;
  name: string;
  kind: InstitutionKind;
  country: string | null;
  city: string | null;
  engineering: boolean;
  website: string | null;
  notes: string | null;
  is_active: boolean;
  auto?: boolean;
  domains: string[];
  accounts: number;
  inserted_at: string;
  updated_at: string;
}

export type InstitutionInput = Partial<Pick<Institution, 'name' | 'kind' | 'country' | 'city' | 'engineering' | 'website' | 'notes' | 'domains'>>;

export interface InstitutionRow {
  id: string;
  name: string;
  kind: InstitutionKind;
  country: string | null;
  accounts: number;
  new: number;
  active: number;
  solved: number;
  saved: number;
  exported: number;
  projects: number;
}

export type Segment = 'basic-2d' | 'basic-3d' | 'basic' | 'pro' | 'edu';

export type SummaryPeriod = { days: number } | { from: string; to: string } | { period: 'all' };

export type SummaryParams = SummaryPeriod & { segment?: Segment; institution?: string };

export interface AdminAccount extends Account {
  is_active: boolean;
  last_sign_in_at: string | null;
  last_active_at?: string | null;
  given_name?: string | null;
  family_name?: string | null;
  picture_url?: string | null;
  signup_ip?: string | null;
  signup_place?: Place | null;
  last_ip?: string | null;
  last_place?: Place | null;
  annotation?: Annotation | null;
  institution?: { id: string; name: string; source: 'manual' | 'domain' } | null;
  active_sessions: number;
  is_admin: boolean;
  consents?: Consents;
  project_count?: number;
  signup_source?: SignupSource | null;
  milestones?: Partial<Record<'first_analysis' | 'first_save' | 'first_export', string>>;
  category?: string | null;
}

export interface SignupSource {
  channel: string;
  paid: boolean | null;
  placement: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  referrer: string | null;
  landing_path: string | null;
  trigger: string | null;
  first_seen_at: string | null;
  inserted_at: string;
}

export type AdminSession = Session;

export type SortBy = 'inserted_at' | 'last_sign_in_at' | 'last_active_at' | 'email' | 'name';
export type SortDir = 'asc' | 'desc';
export type StatusFilter = 'all' | 'active' | 'disabled';

export interface ListUsersParams {
  limit?: number;
  offset?: number;
  sort_by?: SortBy;
  sort_dir?: SortDir;
  status?: StatusFilter;
  search?: string;
  channel?: string;
  active_within?: number;
  inactive_for?: number;
  institution?: string;
  category?: string;
  min_days?: number;
  window?: number;
  weeks?: number;
  min_weeks?: number;
  require?: string;
}

export type MapBasis = 'last' | 'signup';
export type GeoStatus = 'off' | 'loading' | 'ready';

export interface UserMapParams extends Omit<ListUsersParams, 'limit' | 'offset' | 'sort_by' | 'sort_dir'> {
  basis?: MapBasis;
}

export interface CityCount {
  country: string;
  region: string | null;
  city: string | null;
  lat: number;
  lon: number;
  count: number;
}

export interface UserMap {
  basis: MapBasis;
  total: number;
  located: number;
  geo: GeoStatus;
  countries: { country: string; count: number }[];
  cities: CityCount[];
}

export type AllowedEmailSortBy = 'email' | 'inserted_at';

export interface ListAllowedEmailsParams {
  limit?: number;
  offset?: number;
  sort_by?: AllowedEmailSortBy;
  sort_dir?: SortDir;
  status?: StatusFilter;
  search?: string;
}

export interface AdminAuthConfig {
  password_login: boolean;
  google_login: boolean;
}

export interface AdminSettings {
  user_login_enabled: boolean;
  usage_telemetry_enabled?: boolean;
  cloud_projects_enabled?: boolean;
  save_requires_account?: boolean;
  assignments_enabled?: boolean;
  editor_requires_account?: boolean;
  cloud_projects_limit?: number;
  ai_service_enabled?: boolean;
  ai_purchases_enabled?: boolean;
  ai_markup_percent?: number;
  ai_signup_grant_micros?: number;
  terms_version?: string;
}

export type AdminFlag = 'user_login_enabled' | 'usage_telemetry_enabled' | 'cloud_projects_enabled' | 'save_requires_account' | 'assignments_enabled' | 'editor_requires_account' | 'ai_service_enabled' | 'ai_purchases_enabled';
export type AdminNumber = 'cloud_projects_limit' | 'ai_markup_percent' | 'ai_signup_grant_micros';
export type AdminSettingsUpdate = Partial<Record<AdminFlag, boolean>> & Partial<Record<AdminNumber, number>>;

export interface AdminAiEntry {
  id: string;
  kind: string;
  amount_micros: number;
  balance_after_micros: number;
  ai_request_id: string | null;
  admin_id: string | null;
  note: string | null;
  inserted_at: string;
}

export interface AdminAiAccount {
  account_id: string;
  email: string;
  balance_micros: number;
  request: { id: string; message: string | null; inserted_at: string } | null;
  entries: AdminAiEntry[];
}

export interface AdminAiUser {
  id: string;
  email: string;
  name: string | null;
  balance_micros: number;
  requests: number;
  charged_micros: number;
  paid_cents: number;
  last_request_at: string | null;
  request_id: string | null;
  requested_at: string | null;
  request_message: string | null;
}

export interface AdminAiPayment {
  id: string;
  account_id: string;
  email: string;
  source: string;
  amount_cents: number;
  currency: string;
  status: string;
  refunded_cents: number;
  paid_at: string | null;
  inserted_at: string;
}

export interface AdminAiSummaryRow {
  day: string;
  provider: string;
  model: string;
  requests: number;
  failed: number;
  input_tokens: number;
  output_tokens: number;
  provider_cost_micros: number;
  charged_micros: number;
}

export interface AdminAiModel {
  available: boolean;
  model: string;
  models: string[];
}

export type AiProviderEnvironment = 'production' | 'staging' | 'development' | 'test';
export type AiProviderAlertKind = 'usage' | 'reserve' | 'projection' | 'balance' | 'recharge' | 'refused' | 'provider' | 'credential' | 'stale' | 'spike' | 'expiry' | 'peer' | 'raise';
export type AiProviderSeverity = 'warning' | 'critical';

export interface AiProviderLimit {
  scope: string;
  limit_micros: number;
  remaining_micros: number;
  used_percent: number;
  reset: 'daily' | 'weekly' | 'monthly' | null;
  resets_at: string | null;
}

export interface AiProviderRecorded {
  micros: number;
  pending: number;
  missing: number;
}

/** What one environment has spent at OpenRouter and may still spend, in micro-dollars. */
export interface AiProviderCard {
  environment: AiProviderEnvironment;
  state: 'waiting' | 'ok' | 'retrying' | 'stale';
  failure: string | null;
  taken_at: string | null;
  attempted_at: string | null;
  rotated_at: string | null;
  expires_at: string | null;
  spent: { day: number; week: number; month: number; total: number } | null;
  byok: { in_limit: boolean; month: number } | null;
  limit: AiProviderLimit | null;
  key_limit: { limit_micros: number; remaining_micros: number; reset: AiProviderLimit['reset'] } | null;
  outlook: {
    reserve_micros: number;
    reserve_basis: 'measured' | 'minimum';
    rate_micros: number | null;
    hours_left: number | null;
    runs_out_at: string | null;
    before_reset: boolean | null;
  };
  inference: { last_success_at: string | null; active: number; finished_day: number; failures_day: Record<string, number> };
  recorded: { day: AiProviderRecorded; month: AiProviderRecorded };
  days: { date: string; micros: number }[];
  alerts: { kind: AiProviderAlertKind; level: number; severity: AiProviderSeverity; opened_at: string }[];
}

export interface AiProviderAlert {
  id: string;
  kind: AiProviderAlertKind;
  level: number;
  severity: AiProviderSeverity;
  details: Record<string, unknown>;
  opened_at: string;
  resolved_at: string | null;
  acknowledged_at: string | null;
  delivery: 'pending' | 'sent' | 'failed' | 'off' | 'quiet';
  notified_at: string | null;
  escalated_at: string | null;
}

export interface AiProviderOperator {
  recharge: 'unknown' | 'on' | 'off';
  recharge_threshold_micros: number | null;
  balance: 'unknown' | 'enough' | 'low' | 'empty';
  payment_alerts: boolean;
  responsible: boolean;
  deputy: boolean;
  confirmed_at: string | null;
}

export interface AiProviderSettings {
  sample_minutes: number;
  intervention_hours: number;
  reserve_micros: number;
  reserve_margin_percent: number;
  spike_factor: number;
  spike_micros: number;
  escalate_minutes: number;
  levels: [number, number, number];
  language: 'es' | 'en';
  operator: AiProviderOperator;
}

export type AiProviderSettingsUpdate = Partial<Omit<AiProviderSettings, 'operator'>> & { operator?: Partial<Omit<AiProviderOperator, 'confirmed_at'>> };

/** An authorised automatic raise: its terms, and whether it would act. */
export interface AiLimitRaise {
  possible: boolean;
  enabled: boolean;
  state: 'off' | 'ready' | 'due' | 'stopped';
  reason: string | null;
  needed: boolean;
  trigger_micros: number | null;
  step_micros: number | null;
  period_cap_micros: number | null;
  expires_at: string | null;
  authorized_at: string | null;
  raised_micros: number;
}

export interface AiLimitChange {
  id: string;
  origin: 'admin' | 'automatic';
  status: 'pending' | 'uncertain' | 'confirmed' | 'refused' | 'failed' | 'superseded';
  failure: string | null;
  previous_micros: number | null;
  requested_micros: number;
  found_micros: number | null;
  requested_at: string;
  settled_at: string | null;
  by: string | null;
}

/** What the person who asks may do about the limit of this server's own environment. */
export interface AiLimitAccess {
  via: 'gateway' | 'openrouter' | null;
  ready: boolean;
  allowed: boolean;
  recent: boolean;
  recent_minutes: number;
  maximum_micros: number | null;
}

export interface AiLimitInput {
  environment: AiProviderEnvironment;
  currency: 'usd';
  /** The limit the person was shown: the server refuses when it is another by then. */
  expected_limit_micros: number | null;
  limit_micros: number;
}

export interface AiLimitRaiseInput {
  environment: AiProviderEnvironment;
  trigger_micros: number;
  step_micros: number;
  period_cap_micros: number;
  expires_at: string;
}

export interface AiProviderStatus {
  environment: AiProviderEnvironment;
  now: string;
  available: boolean;
  own: AiProviderCard | null;
  peer: { environment: AiProviderEnvironment; state: 'not_connected' | 'ok' | 'stale'; taken_at: string | null; failure?: string | null; card: AiProviderCard | null } | null;
  account: {
    state: 'measured' | 'declared' | 'unavailable';
    balance_micros: number | null;
    taken_at: string | null;
    failure: string | null;
    reserve_micros: number | null;
    hours_left: number | null;
  };
  first_at_risk: 'limit' | 'balance' | null;
  channel: { configured: boolean; escalation: boolean; heartbeat: boolean; undelivered: boolean; tested_at: string | null; delivered_at: string | null };
  settings: AiProviderSettings;
  limits: { access: AiLimitAccess; raise: AiLimitRaise | null; changes: AiLimitChange[] };
  alerts: AiProviderAlert[];
  history: AiProviderAlert[];
  coverage: { key: string; met: boolean }[];
}

export type AutoresearchProviderId = 'openrouter_api_key' | 'vast_api_key' | 'hf_token' | 'openai_compat_api_key';
export type AutoresearchSecretSource = 'db' | 'env' | 'none';
export type AutoresearchRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface AutoresearchConfig {
  enabled: boolean;
  default_preset: string;
  default_problem: string;
  model_override: string;
  base_url_override: string;
  max_usd_per_run: number;
  max_usd_per_day: number;
  max_gpu_minutes_per_day: number;
  max_attempts_per_problem: number;
  rounds: number;
  samples_per_round: number;
  lean_timeout_s: number;
  forward_hf_token: boolean;
}

export interface AutoresearchKeyStatus {
  provider: AutoresearchProviderId;
  env_var: string;
  configured: boolean;
  source: AutoresearchSecretSource;
  hint: string | null;
  updated_at: string | null;
  updated_by: string | null;
  verifiable: boolean;
}

export interface AutoresearchKeyVerifyResult {
  provider: AutoresearchProviderId;
  source: AutoresearchSecretSource;
  ok: boolean;
  status: number | null;
  detail: string;
  balance_usd: number | null;
}

export interface AutoresearchWorkerStatus {
  configured: boolean;
  source: AutoresearchSecretSource;
  hint: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface AutoresearchPreset {
  name: string;
  provider: 'openrouter' | 'vast' | 'openai_compat';
  model: string;
  base_url: string;
  cost_label: string;
  required_key: AutoresearchProviderId | null;
}

export interface AutoresearchSummary {
  usd_today: number;
  usd_total: number;
  gpu_minutes_today: number;
  gpu_minutes_total: number;
  prompt_tokens_total: number;
  completion_tokens_total: number;
  attempts_total: number;
  proved_count: number;
  queued_count: number;
  running_count: number;
  pending_submissions_count?: number;
}

export interface AutoresearchDailyPoint {
  date: string;
  usd: number;
  gpu_minutes: number;
  attempts: number;
  proved: number;
  runs: number;
}

export interface AutoresearchModelBreakdown {
  preset: string;
  provider: string;
  runs: number;
  proved: number;
  attempts: number;
  usd_spent: number;
  gpu_minutes: number;
  usd_per_proof: number | null;
}

export interface AutoresearchWorkerPresence {
  worker_id: string;
  status: 'online' | 'stale';
  providers: string[];
  gpu: string;
  max_workers: number;
  active_run_id: string | null;
  claims_count: number;
  last_seen_at: string;
  age_seconds: number;
}

export interface AutoresearchOverview {
  config: AutoresearchConfig;
  keys: AutoresearchKeyStatus[];
  worker: AutoresearchWorkerStatus;
  worker_configured: boolean;
  summary: AutoresearchSummary;
  daily_series?: AutoresearchDailyPoint[];
  model_breakdown?: AutoresearchModelBreakdown[];
  workers?: AutoresearchWorkerPresence[];
  presets: AutoresearchPreset[];
  problems: string[];
}

export interface AutoresearchRun {
  id: string;
  status: AutoresearchRunStatus;
  preset: string;
  provider: string;
  problem: string;
  model_override: string;
  base_url_override: string;
  dry_run: boolean;
  rounds: number;
  samples_per_round: number;
  max_usd_per_run: number;
  max_usd_per_day: number;
  max_gpu_minutes_per_day: number;
  max_attempts_per_problem: number;
  lean_timeout_s: number;
  forward_hf_token: boolean;
  priority?: number;
  max_retries?: number;
  retry_count?: number;
  workers?: number;
  notes?: string;
  usd_spent: number;
  gpu_minutes: number;
  prompt_tokens: number;
  completion_tokens: number;
  attempts: number;
  proved: boolean;
  stop_reason: string | null;
  output_file: string | null;
  has_proof?: boolean;
  axioms?: string[];
  error_message: string | null;
  worker_id: string | null;
  last_heartbeat_at?: string | null;
  requested_by: { id: string; email: string } | null;
  started_at: string | null;
  finished_at: string | null;
  inserted_at: string;
  updated_at: string;
}

export interface AutoresearchRunProof {
  id: string;
  problem: string;
  preset: string;
  provider: string;
  status: AutoresearchRunStatus;
  proved: boolean;
  proof_code: string | null;
  axioms: string[];
  output_file: string | null;
  stop_reason: string | null;
  error_message: string | null;
  finished_at: string | null;
}

export type AutoresearchSubmissionCategory =
  | 'code_clause'
  | 'solver_disagreement'
  | 'open_problem'
  | 'committee_reply';

export type AutoresearchSubmissionStatus =
  | 'pending'
  | 'triaged'
  | 'queued'
  | 'resolved'
  | 'dismissed';

export interface AutoresearchSubmission {
  id: string;
  category: AutoresearchSubmissionCategory;
  target: string;
  inputs: string;
  expected_vs_actual: string;
  contact_email: string;
  locale: string;
  status: AutoresearchSubmissionStatus;
  admin_notes: string;
  linked_run_id: string | null;
  linked_run: {
    id: string;
    status: AutoresearchRunStatus;
    problem: string;
    preset: string;
    proved: boolean;
  } | null;
  reviewed_by: { id: string; email: string } | null;
  reviewed_at: string | null;
  inserted_at: string;
  updated_at: string;
}

export interface TriageAutoresearchSubmissionInput {
  status: AutoresearchSubmissionStatus;
  admin_notes?: string;
}

export interface PromoteAutoresearchSubmissionInput {
  problem?: string;
  preset?: string;
  priority?: number;
  dry_run?: boolean;
  notes?: string;
}

export interface EnqueueAutoresearchRunInput {
  preset?: string;
  problem?: string;
  dry_run?: boolean;
  model_override?: string;
  base_url_override?: string;
  rounds?: number;
  samples_per_round?: number;
  max_usd_per_run?: number;
  max_usd_per_day?: number;
  max_gpu_minutes_per_day?: number;
  max_attempts_per_problem?: number;
  lean_timeout_s?: number;
  forward_hf_token?: boolean;
  priority?: number;
  max_retries?: number;
  workers?: number;
  notes?: string;
}

export interface EnqueueAutoresearchBatchInput extends Omit<EnqueueAutoresearchRunInput, 'problem'> {
  problems?: string[];
  skip_active_or_proved?: boolean;
}

export interface EnqueueAutoresearchBatchResult {
  enqueued: AutoresearchRun[];
  skipped: string[];
}

export interface Count { label: string; count: number }
export interface Daily { day: string; count: number }

export type UsageBreakdown =
  | 'tools' | 'diagrams' | 'advanced' | 'examples' | 'exports' | 'step_methods' | 'gate_actions'
  | 'solve_outcomes' | 'solve_dims' | 'modes' | 'versions' | 'locales';

export interface TutorialRow {
  tutorial: string;
  started: number;
  done: number;
  left_at: { card: string; count: number }[];
}

export interface InsightsSummary {
  days: number;
  since: string | null;
  until?: string;
  segment?: Segment | null;
  institution?: { id: string; name: string | null } | null;
  institutions?: InstitutionRow[];
  visitors: {
    visits: number;
    browsers: number;
    visits_with_solve: number;
    solves: number;
    daily: { day: string; visits: number; solving: number }[];
  };
  usage: Record<UsageBreakdown, Count[]>;
  gate: { asked: number; passed: number };
  tutorials?: TutorialRow[];
  accounts: { total: number; new: number; active_period?: number; active_1d?: number; active_7d: number; active_30d?: number; sign_ups: Daily[]; consents: { usage_analytics: number; model_research: number } };
  projects: { total: number; accounts: number; by_mode: Count[]; limit: number };
  feedback: { new: number };
}

export interface AdminProject {
  id: string;
  name: string;
  app_mode: 'basic' | 'pro';
  content_bytes: number;
  node_count: number | null;
  element_count: number | null;
  app_version: string | null;
  inserted_at: string;
  updated_at: string;
  owner: { id: string; email: string; name: string };
  research_consent: boolean;
}

export type FeedbackStatus = 'new' | 'read' | 'done';

export interface AdminFeedback {
  id: string;
  kind: 'bug' | 'idea' | 'question' | 'other' | 'glossary' | 'ai_tokens';
  message: string;
  contact_email: string | null;
  page: string | null;
  app_version: string | null;
  user_agent: string | null;
  model_link: string | null;
  status: FeedbackStatus;
  account: { id: string; email: string; name: string } | null;
  inserted_at: string;
  updated_at: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  admin: { id: string; email: string } | null;
  inserted_at: string;
}

export interface Page<T> {
  data: T[];
  meta: ListMeta;
}

export type ListParams = Record<string, string | number | undefined>;

export function listQuery(params: ListParams = {}): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text !== '') qs.set(key, text);
  }
  const out = qs.toString();
  return out ? `?${out}` : '';
}

export interface AllowedEmail {
  id: string;
  email: string;
  is_active: boolean;
  added_by: { id: string; email: string } | null;
  inserted_at: string;
  updated_at: string;
}

export interface AllowedEmailPage {
  data: AllowedEmail[];
  meta: ListMeta;
}

export interface ListMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface UserPage {
  data: AdminAccount[];
  meta: ListMeta;
}

export interface ForceLogoutResult {
  data: AdminAccount;
  revoked: number;
}

export const ADMIN_BASE = '/api/v1/admin';

const PARAM_ORDER: (keyof ListUsersParams | 'basis')[] = ['search', 'status', 'channel', 'institution', 'active_within', 'inactive_for', 'category', 'min_days', 'window', 'weeks', 'min_weeks', 'require', 'basis', 'sort_by', 'sort_dir', 'limit', 'offset'];

export function usersQueryString(params: ListUsersParams | ListAllowedEmailsParams | UserMapParams = {}): string {
  const qs = new URLSearchParams();
  for (const key of PARAM_ORDER) {
    const value = (params as ListUsersParams & UserMapParams)[key];
    if (value === undefined || value === null) continue;
    const text = typeof value === 'string' ? value.trim() : String(value);
    if (text === '') continue;
    qs.set(key, text);
  }
  const out = qs.toString();
  return out ? `?${out}` : '';
}

function allowedEmailPath(id: string): string {
  return `${ADMIN_BASE}/allowed-emails/${encodeURIComponent(id)}`;
}

export function googleSignInUrl(): string {
  return `${API_URL}${ADMIN_BASE}/auth/google`;
}

/** The definition of active the row's category is worked out with; without it the server uses the panel's. */
export type CategoryBasis = Pick<ListUsersParams, 'min_days' | 'window' | 'weeks' | 'min_weeks' | 'require'>;

function userPath(id: string, action?: string, basis?: CategoryBasis): string {
  return `${ADMIN_BASE}/users/${encodeURIComponent(id)}${action ? `/${action}` : ''}${basis ? usersQueryString(basis) : ''}`;
}

export const adminApi = {
  authConfig(): Promise<AdminAuthConfig> {
    return request<AdminAuthConfig>('GET', `${ADMIN_BASE}/auth/config`);
  },

  exchangeOAuthCode(code: string): Promise<AdminSession> {
    return request<AdminSession>('POST', `${ADMIN_BASE}/auth/oauth/exchange`, { body: { code } });
  },

  login(input: LoginInput): Promise<AdminSession> {
    return request<AdminSession>('POST', `${ADMIN_BASE}/auth/login`, { body: input });
  },

  refresh(refreshToken: string): Promise<AdminSession> {
    return request<AdminSession>('POST', `${ADMIN_BASE}/auth/refresh`, { body: { refresh_token: refreshToken } });
  },

  async logout(refreshToken: string): Promise<void> {
    await request<unknown>('DELETE', `${ADMIN_BASE}/auth/logout`, { body: { refresh_token: refreshToken } });
  },

  async me(): Promise<Account> {
    return (await request<{ data: Account }>('GET', `${ADMIN_BASE}/auth/me`, { auth: true })).data;
  },

  listUsers(params: ListUsersParams = {}, signal?: AbortSignal): Promise<UserPage> {
    return request<UserPage>('GET', `${ADMIN_BASE}/users${usersQueryString(params)}`, { auth: true, signal });
  },

  async userMap(params: UserMapParams = {}): Promise<UserMap> {
    return (await request<{ data: UserMap }>('GET', `${ADMIN_BASE}/users/map${usersQueryString(params)}`, { auth: true })).data;
  },

  async getUser(id: string, basis?: CategoryBasis): Promise<AdminAccount> {
    return (await request<{ data: AdminAccount }>('GET', userPath(id, undefined, basis), { auth: true })).data;
  },

  async disableUser(id: string, basis?: CategoryBasis): Promise<AdminAccount> {
    return (await request<{ data: AdminAccount }>('POST', userPath(id, 'disable', basis), { auth: true })).data;
  },

  async enableUser(id: string, basis?: CategoryBasis): Promise<AdminAccount> {
    return (await request<{ data: AdminAccount }>('POST', userPath(id, 'enable', basis), { auth: true })).data;
  },

  forceLogout(id: string, basis?: CategoryBasis): Promise<ForceLogoutResult> {
    return request<ForceLogoutResult>('POST', userPath(id, 'force-logout', basis), { auth: true });
  },

  async aiAccount(id: string): Promise<AdminAiAccount> {
    return (await request<{ data: AdminAiAccount }>('GET', `${ADMIN_BASE}/ai/accounts/${encodeURIComponent(id)}?limit=10`, { auth: true })).data;
  },

  async aiGrant(id: string, amountMicros: number, note: string): Promise<AdminAiEntry> {
    const body = { amount_micros: amountMicros, note };
    return (await request<{ data: AdminAiEntry }>('POST', `${ADMIN_BASE}/ai/accounts/${encodeURIComponent(id)}/grants`, { body, auth: true })).data;
  },

  async aiSetBalance(id: string, targetMicros: number, note: string): Promise<AdminAiEntry> {
    const body = { target_micros: targetMicros, note };
    return (await request<{ data: AdminAiEntry }>('POST', `${ADMIN_BASE}/ai/accounts/${encodeURIComponent(id)}/grants`, { body, auth: true })).data;
  },

  listAiAccounts(params: ListParams = {}): Promise<Page<AdminAiUser>> {
    return request<Page<AdminAiUser>>('GET', `${ADMIN_BASE}/ai/accounts${listQuery(params)}`, { auth: true });
  },

  listAiPayments(params: ListParams = {}): Promise<Page<AdminAiPayment>> {
    return request<Page<AdminAiPayment>>('GET', `${ADMIN_BASE}/ai/payments${listQuery(params)}`, { auth: true });
  },

  async aiSummary(): Promise<AdminAiSummaryRow[]> {
    return (await request<{ data: AdminAiSummaryRow[] }>('GET', `${ADMIN_BASE}/ai/summary`, { auth: true })).data;
  },

  async aiModel(): Promise<AdminAiModel> {
    return (await request<{ data: AdminAiModel }>('GET', `${ADMIN_BASE}/ai/model`, { auth: true })).data;
  },

  async setAiModel(model: string): Promise<AdminAiModel> {
    return (await request<{ data: AdminAiModel }>('PUT', `${ADMIN_BASE}/ai/model`, { body: { model }, auth: true })).data;
  },

  async aiProvider(): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('GET', `${ADMIN_BASE}/ai/provider`, { auth: true })).data;
  },

  async refreshAiProvider(): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('POST', `${ADMIN_BASE}/ai/provider/refresh`, { auth: true })).data;
  },

  async saveAiProviderSettings(settings: AiProviderSettingsUpdate): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('PUT', `${ADMIN_BASE}/ai/provider/settings`, { body: settings, auth: true })).data;
  },

  async acknowledgeAiProviderAlert(id: string): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('POST', `${ADMIN_BASE}/ai/provider/alerts/${encodeURIComponent(id)}/acknowledge`, { auth: true })).data;
  },

  async testAiProviderChannel(): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('POST', `${ADMIN_BASE}/ai/provider/channel/test`, { auth: true })).data;
  },

  async changeAiProviderLimit(input: AiLimitInput): Promise<{ data: AiProviderStatus; change: { status: 'confirmed' | 'uncertain' } }> {
    return request('POST', `${ADMIN_BASE}/ai/provider/limit`, { body: input, auth: true });
  },

  async authorizeAiLimitRaise(input: AiLimitRaiseInput): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('PUT', `${ADMIN_BASE}/ai/provider/limit/raise`, { body: input, auth: true })).data;
  },

  async stopAiLimitRaise(): Promise<AiProviderStatus> {
    return (await request<{ data: AiProviderStatus }>('DELETE', `${ADMIN_BASE}/ai/provider/limit/raise`, { auth: true })).data;
  },

  async getSettings(): Promise<AdminSettings> {
    return (await request<{ data: AdminSettings }>('GET', `${ADMIN_BASE}/settings`, { auth: true })).data;
  },

  async updateSettings(settings: AdminSettingsUpdate): Promise<AdminSettings> {
    return (await request<{ data: AdminSettings }>('PUT', `${ADMIN_BASE}/settings`, { body: settings, auth: true })).data;
  },

  async insightsSummary(params: SummaryParams): Promise<InsightsSummary> {
    return (await request<{ data: InsightsSummary }>('GET', `${ADMIN_BASE}/insights/summary${listQuery(params as ListParams)}`, { auth: true })).data;
  },

  async annotateUser(id: string, input: AnnotationInput, basis?: CategoryBasis): Promise<AdminAccount> {
    return (await request<{ data: AdminAccount }>('PUT', userPath(id, 'annotation', basis), { body: input, auth: true })).data;
  },

  listInstitutions(params: ListParams = {}): Promise<Page<Institution>> {
    return request<Page<Institution>>('GET', `${ADMIN_BASE}/institutions${listQuery(params)}`, { auth: true });
  },

  async institutionOptions(): Promise<{ id: string; name: string }[]> {
    return (await request<{ data: { id: string; name: string }[] }>('GET', `${ADMIN_BASE}/institutions/options`, { auth: true })).data;
  },

  async createInstitution(input: InstitutionInput): Promise<Institution> {
    return (await request<{ data: Institution }>('POST', `${ADMIN_BASE}/institutions`, { body: input, auth: true })).data;
  },

  async updateInstitution(id: string, input: InstitutionInput): Promise<Institution> {
    return (await request<{ data: Institution }>('PUT', `${ADMIN_BASE}/institutions/${encodeURIComponent(id)}`, { body: input, auth: true })).data;
  },

  async removeInstitution(id: string): Promise<Institution> {
    return (await request<{ data: Institution }>('DELETE', `${ADMIN_BASE}/institutions/${encodeURIComponent(id)}`, { auth: true })).data;
  },

  async researchProject(id: string): Promise<AdminProject & { content: string }> {
    return (await request<{ data: AdminProject & { content: string } }>('GET', `${ADMIN_BASE}/projects/${encodeURIComponent(id)}/content`, { auth: true })).data;
  },

  listProjects(params: ListParams = {}): Promise<Page<AdminProject>> {
    return request<Page<AdminProject>>('GET', `${ADMIN_BASE}/projects${listQuery(params)}`, { auth: true });
  },

  listFeedback(params: ListParams = {}): Promise<Page<AdminFeedback>> {
    return request<Page<AdminFeedback>>('GET', `${ADMIN_BASE}/insights/feedback${listQuery(params)}`, { auth: true });
  },

  async setFeedbackStatus(id: string, status: FeedbackStatus): Promise<AdminFeedback> {
    return (await request<{ data: AdminFeedback }>('PUT', `${ADMIN_BASE}/insights/feedback/${encodeURIComponent(id)}`, { body: { status }, auth: true })).data;
  },

  listAuditLog(params: ListParams = {}): Promise<Page<AuditEntry>> {
    return request<Page<AuditEntry>>('GET', `${ADMIN_BASE}/audit-log${listQuery(params)}`, { auth: true });
  },

  listAllowedEmails(params: ListAllowedEmailsParams = {}): Promise<AllowedEmailPage> {
    return request<AllowedEmailPage>('GET', `${ADMIN_BASE}/allowed-emails${usersQueryString(params)}`, { auth: true });
  },

  async addAllowedEmail(email: string): Promise<AllowedEmail> {
    return (await request<{ data: AllowedEmail }>('POST', `${ADMIN_BASE}/allowed-emails`, { body: { email }, auth: true })).data;
  },

  async removeAllowedEmail(id: string): Promise<AllowedEmail> {
    return (await request<{ data: AllowedEmail }>('DELETE', allowedEmailPath(id), { auth: true })).data;
  },

  async getAutoresearch(): Promise<AutoresearchOverview> {
    return (await request<{ data: AutoresearchOverview }>('GET', `${ADMIN_BASE}/autoresearch`, { auth: true })).data;
  },

  async updateAutoresearchConfig(update: Partial<AutoresearchConfig>): Promise<AutoresearchOverview> {
    return (await request<{ data: AutoresearchOverview }>('PUT', `${ADMIN_BASE}/autoresearch/config`, { body: update, auth: true })).data;
  },

  async setAutoresearchKey(provider: AutoresearchProviderId, value: string): Promise<AutoresearchKeyStatus> {
    return (await request<{ data: AutoresearchKeyStatus }>('PUT', `${ADMIN_BASE}/autoresearch/keys/${encodeURIComponent(provider)}`, { body: { value }, auth: true })).data;
  },

  async clearAutoresearchKey(provider: AutoresearchProviderId): Promise<AutoresearchKeyStatus> {
    return (await request<{ data: AutoresearchKeyStatus }>('DELETE', `${ADMIN_BASE}/autoresearch/keys/${encodeURIComponent(provider)}`, { auth: true })).data;
  },

  async verifyAutoresearchKey(provider: AutoresearchProviderId): Promise<AutoresearchKeyVerifyResult> {
    return (await request<{ data: AutoresearchKeyVerifyResult }>('POST', `${ADMIN_BASE}/autoresearch/keys/${encodeURIComponent(provider)}/verify`, { auth: true })).data;
  },

  async generateAutoresearchWorkerToken(): Promise<{ token: string; status: AutoresearchWorkerStatus }> {
    return (await request<{ data: { token: string; status: AutoresearchWorkerStatus } }>('POST', `${ADMIN_BASE}/autoresearch/worker-token`, { auth: true })).data;
  },

  async revokeAutoresearchWorkerToken(): Promise<AutoresearchWorkerStatus> {
    return (await request<{ data: AutoresearchWorkerStatus }>('DELETE', `${ADMIN_BASE}/autoresearch/worker-token`, { auth: true })).data;
  },

  listAutoresearchRuns(params: ListParams = {}): Promise<Page<AutoresearchRun>> {
    return request<Page<AutoresearchRun>>('GET', `${ADMIN_BASE}/autoresearch/runs${listQuery(params)}`, { auth: true });
  },

  async enqueueAutoresearchRun(input: EnqueueAutoresearchRunInput): Promise<AutoresearchRun> {
    return (await request<{ data: AutoresearchRun }>('POST', `${ADMIN_BASE}/autoresearch/runs`, { body: input, auth: true })).data;
  },

  async enqueueAutoresearchBatch(input: EnqueueAutoresearchBatchInput): Promise<EnqueueAutoresearchBatchResult> {
    return (await request<{ data: EnqueueAutoresearchBatchResult }>('POST', `${ADMIN_BASE}/autoresearch/runs/batch`, { body: input, auth: true })).data;
  },

  async updateAutoresearchRunPriority(id: string, priority: number): Promise<AutoresearchRun> {
    return (await request<{ data: AutoresearchRun }>('PATCH', `${ADMIN_BASE}/autoresearch/runs/${encodeURIComponent(id)}/priority`, { body: { priority }, auth: true })).data;
  },

  async requeueAutoresearchRun(id: string): Promise<AutoresearchRun> {
    return (await request<{ data: AutoresearchRun }>('POST', `${ADMIN_BASE}/autoresearch/runs/${encodeURIComponent(id)}/requeue`, { auth: true })).data;
  },

  async getAutoresearchRunProof(id: string): Promise<AutoresearchRunProof> {
    return (await request<{ data: AutoresearchRunProof }>('GET', `${ADMIN_BASE}/autoresearch/runs/${encodeURIComponent(id)}/proof`, { auth: true })).data;
  },

  async cancelAutoresearchRun(id: string): Promise<AutoresearchRun> {
    return (await request<{ data: AutoresearchRun }>('POST', `${ADMIN_BASE}/autoresearch/runs/${encodeURIComponent(id)}/cancel`, { auth: true })).data;
  },

  listAutoresearchSubmissions(params: ListParams = {}): Promise<Page<AutoresearchSubmission>> {
    return request<Page<AutoresearchSubmission>>('GET', `${ADMIN_BASE}/autoresearch/submissions${listQuery(params)}`, { auth: true });
  },

  async triageAutoresearchSubmission(
    id: string,
    input: TriageAutoresearchSubmissionInput,
  ): Promise<AutoresearchSubmission> {
    return (
      await request<{ data: AutoresearchSubmission }>(
        'PATCH',
        `${ADMIN_BASE}/autoresearch/submissions/${encodeURIComponent(id)}`,
        { body: input, auth: true },
      )
    ).data;
  },

  async promoteAutoresearchSubmission(
    id: string,
    input: PromoteAutoresearchSubmissionInput,
  ): Promise<{ submission: AutoresearchSubmission; run: AutoresearchRun }> {
    return (
      await request<{ data: { submission: AutoresearchSubmission; run: AutoresearchRun } }>(
        'POST',
        `${ADMIN_BASE}/autoresearch/submissions/${encodeURIComponent(id)}/promote`,
        { body: input, auth: true },
      )
    ).data;
  },
};
