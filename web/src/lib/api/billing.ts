import { request } from './client';

export type BillingMode = 'test' | 'live';
export type CreditOrigin = 'subscription' | 'purchase' | 'welcome' | 'promo' | 'admin' | 'compensation' | 'legacy';

export interface BillingClient {
  provider: 'paddle' | 'simulated';
  environment: string;
  client_token?: string;
}

export interface BillingConfig {
  enabled: boolean;
  mode: BillingMode;
  sandbox: boolean;
  /** Whether anyone may buy now. Missing from an older server, which reads as no. */
  on_sale?: boolean;
  client: BillingClient | null;
}

export interface BillingPrice {
  id: string;
  product_id: string;
  version: number;
  currency: string;
  unit_amount: number;
  interval: 'month' | 'year' | null;
  interval_count: number;
  credits: number;
  credit_expiry: string;
  region: string | null;
  is_active: boolean;
}

export interface BillingProduct {
  id: string;
  key: string;
  kind: 'plan' | 'credit_pack';
  name: string;
  description: string | null;
  entitlements: Record<string, boolean>;
  position: number;
  price: BillingPrice | null;
}

export interface CreditsSummary {
  balance_micros: number;
  by_origin: Record<CreditOrigin, number>;
  expiring: { origin: CreditOrigin; remaining_micros: number; expires_at: string }[];
}

export interface BillingSubscription {
  id: string;
  status: 'trialing' | 'active' | 'past_due' | 'paused' | 'canceled';
  plan: string | null;
  price: BillingPrice | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  started_at: string | null;
  canceled_at: string | null;
}

export interface BillingAccount {
  mode: BillingMode;
  sandbox: boolean;
  provider: string | null;
  plan: string;
  subscription: BillingSubscription | null;
  credits: CreditsSummary;
  live_credits: CreditsSummary | null;
  entitlements: Record<string, boolean>;
  top_up?: TopUpEligibility;
  /** False while new purchases are closed to this account; what it already has does not change. */
  can_buy?: boolean;
}

export interface TopUpEligibility {
  allowed: boolean;
  reason: 'plan_required' | 'included_credits_left' | null;
  rule: 'plan_exhausted' | 'plan' | 'anyone';
  quota: { included_left_micros: number; held_micros: number; left_micros: number; balance_micros: number };
  pending_decisions: string[];
}

export interface BillingOrder {
  id: string;
  kind: 'subscription' | 'credit_pack' | 'payment_method';
  status: 'open' | 'completed' | 'failed' | 'expired' | 'canceled';
  external_id: string | null;
  checkout_url: string | null;
  price_id: string | null;
  inserted_at: string;
}

export interface BillingTransaction {
  id: string;
  kind: string;
  status: string;
  currency: string | null;
  subtotal: number;
  tax: number;
  total: number;
  refunded_amount: number;
  credits_granted_micros: number;
  credits_reversed_micros: number;
  invoice_number: string | null;
  billed_at: string | null;
  product: string | null;
  inserted_at: string;
}

export interface CreditEntry {
  id: string;
  kind: string;
  amount_micros: number;
  balance_after_micros: number;
  inserted_at: string;
}

export interface Page<T> {
  data: T[];
  meta: { total: number; limit: number; offset: number };
}

const BASE = '/api/v1/billing';

async function data<T>(p: Promise<{ data: T }>): Promise<T> {
  return (await p).data;
}

export const billingApi = {
  config: () => data(request<{ data: BillingConfig }>('GET', `${BASE}/config`)),
  catalog: () => data(request<{ data: { mode: BillingMode; products: BillingProduct[] } }>('GET', `${BASE}/catalog`)),
  account: () => data(request<{ data: BillingAccount }>('GET', `${BASE}/account`, { auth: true })),
  credits: (offset = 0) => request<Page<CreditEntry>>('GET', `${BASE}/account/credits?limit=50&offset=${offset}`, { auth: true }),
  transactions: (offset = 0) => request<Page<BillingTransaction>>('GET', `${BASE}/account/transactions?limit=50&offset=${offset}`, { auth: true }),
  checkout: (priceId: string) =>
    data(request<{ data: { order: BillingOrder; client: BillingClient } }>('POST', `${BASE}/checkout`, { body: { price_id: priceId }, auth: true })),
  refresh: (orderId: string) => data(request<{ data: BillingOrder }>('POST', `${BASE}/orders/${encodeURIComponent(orderId)}/refresh`, { auth: true })),
  cancel: () => data(request<{ data: BillingSubscription }>('POST', `${BASE}/subscription/cancel`, { auth: true })),
  reactivate: () => data(request<{ data: BillingSubscription }>('POST', `${BASE}/subscription/reactivate`, { auth: true })),
  change: (priceId: string) => data(request<{ data: BillingSubscription }>('POST', `${BASE}/subscription/change`, { body: { price_id: priceId }, auth: true })),
  paymentMethod: () =>
    data(request<{ data: BillingClient & { external_id: string; url: string | null } }>('POST', `${BASE}/subscription/payment-method`, { auth: true })),
  portal: () => data(request<{ data: { url: string } }>('GET', `${BASE}/portal`, { auth: true })),
  receipt: (transactionId: string) =>
    data(request<{ data: { url: string } }>('GET', `${BASE}/transactions/${encodeURIComponent(transactionId)}/receipt`, { auth: true })),
  simulatePay: (orderId: string, card: string, country: string) =>
    data(request<{ data: BillingOrder }>('POST', `${BASE}/simulator/orders/${encodeURIComponent(orderId)}/pay`, { body: { card, country }, auth: true })),
};
