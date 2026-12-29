import { request } from './client';

export interface AiServiceAccount {
  balance_micros: number;
  available: boolean;
  model: string;
  max_output_tokens: number;
  purchases?: { enabled: boolean; amounts_cents: number[] };
  balance_request?: { id: string; status: 'new' | 'read'; inserted_at: string } | null;
}

export interface AiPayment {
  id: string;
  source: string;
  amount_cents: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded' | 'disputed';
  refunded_cents: number;
  paid_at: string | null;
  inserted_at: string;
}

export interface AiLedgerEntry {
  id: string;
  kind: 'signup_grant' | 'admin_grant' | 'usage' | 'refund' | 'purchase' | 'subscription_grant';
  amount_micros: number;
  balance_after_micros: number;
  ai_request_id: string | null;
  inserted_at: string;
}

const BASE = '/api/v1/ai';

export const aiApi = {
  async account(): Promise<AiServiceAccount> {
    return (await request<{ data: AiServiceAccount }>('GET', `${BASE}/account`, { auth: true })).data;
  },

  async startPurchase(amountCents: number): Promise<AiPayment & { checkout_url: string }> {
    return (await request<{ data: AiPayment & { checkout_url: string } }>('POST', `${BASE}/purchases`, { body: { amount_cents: amountCents }, auth: true })).data;
  },

  async refreshPurchase(id: string): Promise<AiPayment> {
    return (await request<{ data: AiPayment }>('POST', `${BASE}/purchases/${encodeURIComponent(id)}/refresh`, { auth: true })).data;
  },

  async releaseInFlight(): Promise<number> {
    return (await request<{ data: { released: number } }>('DELETE', `${BASE}/requests/in-flight`, { auth: true })).data.released;
  },

  usage(offset = 0): Promise<{ data: AiLedgerEntry[]; meta: { total: number; limit: number; offset: number } }> {
    return request('GET', `${BASE}/usage?limit=50&offset=${offset}`, { auth: true });
  },
};
