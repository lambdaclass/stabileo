import { request } from './client';

export interface ErasureCategory {
  key: string;
  count: number;
  action: string;
}

export interface ErasureImpact {
  account: { exists: boolean; active: boolean; admin: boolean; google: boolean };
  categories: ErasureCategory[];
  blockers: string[];
  reviews: string[];
  external: { system: string; action: string; count: number | null }[];
  warnings: string[];
  /** False while account erasure is only taken by mail. */
  self_service: boolean;
}

export interface ErasureReceipt {
  reference: string;
  kind: string;
  status: 'received' | 'verified' | 'restricted' | 'needs_review' | 'executed' | 'closed';
  received_at: string;
  executed_at: string | null;
  /** Whether what was done is already in the record kept outside the server. */
  confirmed: boolean;
  results: Record<string, { count: number; action: string }>;
  review_reasons: string[];
  pending: string[];
}

export type ServiceRequestKind = 'cancellation' | 'withdrawal';

export interface ServiceRequestInput {
  kind: ServiceRequestKind;
  email: string;
  name?: string;
  contract?: string;
  details?: string;
  locale?: string;
}

export interface ServiceRequestReceipt {
  reference: string;
  kind: ServiceRequestKind;
  received_at: string;
}

const BASE = '/api/v1/privacy';

export const privacyApi = {
  async impact(): Promise<ErasureImpact> {
    return (await request<{ data: ErasureImpact }>('GET', `${BASE}/erasure/impact`, { auth: true })).data;
  },

  async erase(input: { reauth_code: string; verifier: string }): Promise<ErasureReceipt> {
    const body = { ...input, confirm: true };
    return (await request<{ data: ErasureReceipt }>('POST', `${BASE}/erasure`, { body, auth: true })).data;
  },

  async submitServiceRequest(input: ServiceRequestInput): Promise<ServiceRequestReceipt> {
    return (await request<{ data: ServiceRequestReceipt }>('POST', `${BASE}/requests`, { body: input })).data;
  },
};
