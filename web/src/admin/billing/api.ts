import { API_URL, ApiError, accessToken, request } from '../../lib/api/client';
import { ADMIN_BASE, listQuery } from '../../lib/api/admin';

const BASE = `${ADMIN_BASE}/billing`;

export type Mode = 'test' | 'live';
export type Params = Record<string, string | number | boolean | undefined | null>;
export interface Listed<T> { data: T[]; meta: { total: number; limit: number; offset: number } }
type Row = Record<string, unknown>;

export type SalesState = 'closed' | 'staff' | 'open';

export interface BillingOverview {
  enabled: boolean;
  provider: string | null;
  configured: boolean;
  problem: string | null;
  mode: Mode;
  live_allowed: boolean;
  simulator: boolean;
  role: 'viewer' | 'manager' | null;
  policy: Record<string, unknown>;
  policy_defaults: Record<string, unknown>;
  live_policy?: Record<string, unknown>;
  live_undecided?: string[];
  sales?: Record<Mode, SalesState>;
}

export interface AdminPrice {
  id: string;
  version: number;
  currency: string;
  unit_amount: number;
  interval: string | null;
  interval_count: number;
  credits: number;
  credit_expiry: string;
  is_active: boolean;
  note: string | null;
  provider_prices: { provider: string; mode: Mode; external_product_id: string | null; external_price_id: string }[];
}

export interface AdminProduct {
  id: string;
  key: string;
  kind: 'plan' | 'credit_pack';
  name: string;
  entitlements: Record<string, boolean>;
  is_active: boolean;
  prices: AdminPrice[];
}

const get = async <T>(path: string, params: Params = {}) =>
  (await request<{ data: T }>('GET', `${BASE}${path}${listQuery(params as never)}`, { auth: true })).data;
const list = <T = Row>(path: string, params: Params = {}) =>
  request<Listed<T>>('GET', `${BASE}${path}${listQuery(params as never)}`, { auth: true });
const send = async <T>(method: 'POST' | 'PUT', path: string, body: Params | Record<string, unknown> = {}) =>
  (await request<{ data: T }>(method, `${BASE}${path}`, { body, auth: true })).data;

export const adminBillingApi = {
  overview: () => get<BillingOverview>('/overview'),
  setEnabled: (enabled: boolean, reason: string) => send<{ enabled: boolean }>('PUT', '/enabled', { enabled, reason }),
  products: () => get<AdminProduct[]>('/products'),
  createPrice: (productId: string, body: Record<string, unknown>) => send<AdminPrice>('POST', `/products/${productId}/prices`, body),
  setPriceActive: (priceId: string, active: boolean, reason: string) => send<AdminPrice>('POST', `/prices/${priceId}/${active ? 'activate' : 'withdraw'}`, { reason }),
  linkPrice: (priceId: string, body: Record<string, unknown>) => send<{ linked: boolean }>('POST', `/prices/${priceId}/link`, body),
  pushPrice: (priceId: string, reason: string) => send<{ external_price_id: string }>('POST', `/prices/${priceId}/push`, { reason }),
  subscriptions: (params: Params) => list('/subscriptions', params),
  cancelSubscription: (id: string, immediately: boolean, reason: string) => send<Row>('POST', `/subscriptions/${id}/cancel`, { immediately, reason }),
  transactions: (params: Params) => list('/transactions', params),
  refund: (id: string, body: Record<string, unknown>) => send<Row>('POST', `/transactions/${id}/refunds`, body),
  adjustments: (params: Params) => list('/adjustments', params),
  orders: (params: Params) => list('/orders', params),
  events: (params: Params) => list('/events', params),
  issues: (params: Params) => list('/issues', params),
  resolveIssue: (id: string, note: string, status = 'resolved') => send<Row>('POST', `/issues/${id}/resolve`, { note, status }),
  grant: (body: Record<string, unknown>) => send<Row>('POST', '/grants', body),
  ledger: (accountId: string, params: Params) => list(`/accounts/${encodeURIComponent(accountId)}/ledger`, params),
  retryEvent: (id: string) => send<Row>('POST', `/events/${id}/retry`),
  issueEvidence: (id: string) => get<import('./describe').Evidence & { transaction: Row | null }>(`/issues/${id}/evidence`),
  closeVerified: (id: string) => send<Row>('POST', `/issues/${id}/close-verified`),
  refundRequests: (params: Params) => list('/refund-requests', params),
  settleRefundRequest: (id: string, reason: string) => send<Row>('POST', `/refund-requests/${id}/settle`, { reason }),
  setPolicy: (policy: Record<string, unknown>, mode: Mode, reason: string) => send<Record<string, unknown>>('PUT', '/policy', { policy, mode, reason }),
  setSales: (state: SalesState, mode: Mode, reason: string) => send<{ state: SalesState }>('PUT', '/sales', { state, mode, reason }),
  access: () => get<{ email: string; billing_role: string | null }[]>('/access'),
  setAccess: (email: string, role: string | null, reason: string) => send<Row>('PUT', `/access/${encodeURIComponent(email)}`, { role, reason }),
  metrics: (params: Params) => get<Record<string, any>>('/metrics', params),
  aiCosts: (params: Params) => get<Record<string, any>>('/ai-costs', params),
  audit: (params: Params) => list('/audit', params),
  reconcile: () => send<import('./describe').ReconcileReport>('POST', '/reconcile'),
  simulate: (action: string, id: string, body: Record<string, unknown> = {}) => send<Row>('POST', `/simulator/${action}/${id}`, body),
  flush: () => send<{ delivered: number }>('POST', '/simulator/flush'),
  /** The accountant's CSV as a file to save; JSON errors come back as an ApiError. */
  async exportCsv(params: Params): Promise<{ blob: Blob; name: string }> {
    const token = accessToken();
    const resp = await fetch(`${API_URL}${BASE}/export${listQuery(params as never)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) throw new ApiError(resp.status, `http_${resp.status}`, resp.statusText);
    const disposition = resp.headers.get('content-disposition') ?? '';
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `stabileo-${params.mode ?? 'test'}-${params.from ?? ''}-${params.to ?? ''}.csv`;
    return { blob: await resp.blob(), name };
  },
};
