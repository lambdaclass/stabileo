import { request } from '../lib/api/client';
import { ADMIN_BASE, listQuery, type ListParams, type Page } from '../lib/api/admin';
import type { ErasureImpact } from '../lib/api/privacy';

export type PrivacyKind = 'erasure' | 'access' | 'objection' | 'cancellation' | 'withdrawal';
export type PrivacyStatus = 'received' | 'verified' | 'restricted' | 'needs_review' | 'executed' | 'closed' | 'rejected' | 'cancelled';

export interface PrivacyTask {
  id: string;
  system: string;
  action: string;
  status: 'pending' | 'done' | 'not_applicable' | 'failed';
  details: Record<string, unknown>;
  due_at: string | null;
  completed_at: string | null;
  completed_by_id: string | null;
  note: string | null;
}

export interface PrivacyRequestRow {
  id: string;
  reference: string;
  kind: PrivacyKind;
  channel: 'profile' | 'email' | 'admin' | 'form';
  status: PrivacyStatus;
  received_at: string;
  due_at: string | null;
  overdue: boolean;
  contact_email: string | null;
  locale: string | null;
  account_id: string | null;
  verification_method: string | null;
  verified_at: string | null;
  restricted_at: string | null;
  executed_at: string | null;
  closed_at: string | null;
  closing_reason: string | null;
  receipt_sent_at: string | null;
  review_reasons: string[];
  review_due_at: string | null;
  results: Record<string, { count: number; action: string; reason?: string }>;
  notes: string | null;
  assignee_id: string | null;
  identifiers_purged_at: string | null;
  inserted_at: string;
  updated_at: string;
}

export interface PrivacyRequestDetail extends PrivacyRequestRow {
  tasks: PrivacyTask[];
  match: { status: 'none' | 'one' | 'disabled'; account_id?: string };
  open_duplicates: number;
}

export interface RegisterInput {
  kind: PrivacyKind;
  channel?: 'email' | 'admin';
  received_at?: string;
  due_at?: string;
  contact_email?: string;
  account_id?: string;
  account_email?: string;
  notes?: string;
  locale?: string;
}

const BASE = `${ADMIN_BASE}/privacy`;
const one = async <T>(p: Promise<{ data: T }>): Promise<T> => (await p).data;
const id = (v: string) => encodeURIComponent(v);

export const adminPrivacyApi = {
  list(params: ListParams = {}): Promise<Page<PrivacyRequestRow>> {
    return request<Page<PrivacyRequestRow>>('GET', `${BASE}/requests${listQuery(params)}`, { auth: true });
  },
  get(requestId: string): Promise<PrivacyRequestDetail> {
    return one(request('GET', `${BASE}/requests/${id(requestId)}`, { auth: true }));
  },
  register(input: RegisterInput): Promise<PrivacyRequestDetail> {
    return one(request('POST', `${BASE}/requests`, { body: input, auth: true }));
  },
  update(requestId: string, patch: Record<string, unknown>): Promise<PrivacyRequestDetail> {
    return one(request('PUT', `${BASE}/requests/${id(requestId)}`, { body: patch, auth: true }));
  },
  impact(requestId: string): Promise<ErasureImpact> {
    return one(request('GET', `${BASE}/requests/${id(requestId)}/impact`, { auth: true }));
  },
  verify(requestId: string, method: string, note: string): Promise<PrivacyRequestDetail> {
    return one(request('POST', `${BASE}/requests/${id(requestId)}/verify`, { body: { method, note }, auth: true }));
  },
  restrict(requestId: string): Promise<PrivacyRequestDetail> {
    return one(request('POST', `${BASE}/requests/${id(requestId)}/restrict`, { auth: true }));
  },
  execute(requestId: string, confirmReference: string): Promise<PrivacyRequestDetail> {
    return one(request('POST', `${BASE}/requests/${id(requestId)}/execute`, { body: { confirm_reference: confirmReference }, auth: true }));
  },
  review(requestId: string, decision: 'erase' | 'pseudonymize', reason: string): Promise<PrivacyRequestDetail> {
    return one(request('POST', `${BASE}/requests/${id(requestId)}/review`, { body: { decision, reason }, auth: true }));
  },
  updateTask(taskId: string, status: PrivacyTask['status'], note: string): Promise<PrivacyTask> {
    return one(request('PUT', `${BASE}/tasks/${id(taskId)}`, { body: { status, note }, auth: true }));
  },
};
