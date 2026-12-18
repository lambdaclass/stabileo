import { request } from './client';

export type SpendOperation = 'chat' | 'conversation' | 'build_model' | 'read_plan' | 'engineering_review' | 'edit_model';
export type ModelTier = 'economico' | 'intermedio' | 'frontera';

export interface SpendLimits {
  confirm_above_micros: number;
  per_operation_cap_micros: number | null;
  monthly_cap_micros: number | null;
  own: boolean;
}

export interface SpendWarning {
  kind: 'not_enough_for' | 'monthly_cap_near' | 'monthly_cap_reached' | 'expiring_soon';
  operations?: SpendOperation[];
  micros?: number;
}

export interface SpendSummary {
  mode: 'test' | 'live';
  balance_micros: number;
  held_micros: number;
  available_micros: number;
  spent_month_micros: number;
  limits: SpendLimits;
  warnings: SpendWarning[];
}

export interface Alternative {
  kind: 'tier' | 'one_sheet' | 'one_element' | 'single_question';
  tier?: ModelTier;
  sheets?: number;
  operation?: SpendOperation;
  p50_micros: number;
  p95_micros: number;
}

export interface Estimate {
  operation: SpendOperation;
  tier: ModelTier;
  sheets: number | null;
  p50_micros: number;
  p95_micros: number;
  source: 'measured' | 'assumed';
  needs_confirmation: boolean;
  fits: boolean;
  blocked_by: 'per_operation_cap' | 'monthly_cap' | 'available' | null;
  available_micros: number;
  alternatives: Alternative[];
}

export interface Hold {
  id: string;
  operation: SpendOperation;
  idempotency_key: string;
  reserved_micros: number;
  consumed_micros: number;
  status: 'open' | 'settled' | 'released' | 'expired';
}

export interface Movement {
  id: string;
  category: 'granted' | 'reserved' | 'consumed' | 'released' | 'expired' | 'taken_back' | 'restored' | 'other';
  micros: number;
  at: string;
  operation: SpendOperation | null;
}

const BASE = '/api/v1/billing/spend';
const data = async <T>(p: Promise<{ data: T }>): Promise<T> => (await p).data;

export const spendApi = {
  summary: () => data(request<{ data: SpendSummary }>('GET', BASE, { auth: true })),
  setLimits: (body: { confirm_above_credits?: number | null; per_operation_cap_credits?: number | null; monthly_cap_credits?: number | null }) =>
    data(request<{ data: SpendSummary }>('PUT', `${BASE}/limits`, { body, auth: true })),
  estimate: (body: { operation: SpendOperation; tier?: ModelTier; sheets?: number }) =>
    data(request<{ data: Estimate }>('POST', `${BASE}/estimates`, { body, auth: true })),
  reserve: (body: { operation: SpendOperation; credits: number; idempotency_key: string; confirmed?: boolean }) =>
    data(request<{ data: Hold }>('POST', `${BASE}/reservations`, { body, auth: true })),
  consume: (id: string, credits: number, stepKey: string) =>
    data(request<{ data: Hold }>('POST', `${BASE}/reservations/${encodeURIComponent(id)}/consume`, { body: { credits, step_key: stepKey }, auth: true })),
  release: (id: string) => data(request<{ data: Hold }>('POST', `${BASE}/reservations/${encodeURIComponent(id)}/release`, { auth: true })),
  history: () => data(request<{ data: Movement[] }>('GET', `${BASE}/history`, { auth: true })),
};
