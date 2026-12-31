import { request } from '../lib/api/client';
import { ADMIN_BASE, listQuery, type ListParams, type Page } from '../lib/api/admin';
import type { ErasureImpact } from '../lib/api/privacy';

export type PrivacyKind = 'erasure' | 'access' | 'objection' | 'cancellation' | 'withdrawal';
export type PrivacyStatus = 'received' | 'verified' | 'restricted' | 'needs_review' | 'executed' | 'closed' | 'rejected' | 'cancelled';
export type TaskStatus = 'pending' | 'done' | 'not_applicable' | 'failed';
export type DeliveryKind = 'receipt' | 'answer' | 'both';
export type DeliveryChannel = 'email' | 'profile' | 'form' | 'post' | 'other';
export type ClosingCode = 'done' | 'no_account' | 'unverified' | 'duplicate' | 'withdrawn_by_requester' | 'out_of_scope' | 'other';

export interface PrivacyTask {
  id: string;
  system: string;
  action: string;
  status: TaskStatus;
  details: Record<string, unknown>;
  due_at: string | null;
  completed_at: string | null;
  completed_by_id: string | null;
  evidence_kind: string | null;
  note: string | null;
}

export interface ReviewDecision {
  decision: string;
  basis: string;
  note?: string | null;
  decided_at?: string;
  erased?: string[];
  restored?: boolean;
}

export interface ReviewItem {
  id: string;
  at?: string | null;
  kind?: string | null;
  excerpt?: string | null;
  platform?: string;
  state?: string;
  event?: string;
  reason?: string;
}

/** The record of erasures kept outside the server: `failing` when erasures wait for it or it does not agree. */
export interface RegisterStatus {
  status: 'ok' | 'failing' | 'off';
  seen_at: string | null;
  waiting: number;
  problem: string | null;
}

/** Whether the record kept outside the database already covers what was done. */
export type LedgerCoverage = 'recorded' | 'unconfirmed' | 'missing' | 'none';

export interface PrivacyRequestRow {
  id: string;
  reference: string;
  kind: PrivacyKind;
  channel: 'profile' | 'email' | 'admin' | 'form';
  status: PrivacyStatus;
  received_at: string;
  ack_due_at: string | null;
  due_at: string | null;
  overdue: boolean;
  late: ('acknowledgement' | 'answer' | 'review' | 'tasks')[];
  /** Of a cancellation or a withdrawal: met after its term. Recording it late does not remove it. */
  delays: ('acknowledgement' | 'answer')[];
  /** The external record announced an erasure step that nobody confirmed. */
  uncertain: boolean;
  /** When an execution was ordered that waits for the external record to answer. */
  ordered: string | null;
  pending_tasks: number;
  contact_email: string | null;
  subject_email: string | null;
  locale: string | null;
  account_id: string | null;
  verification_method: string | null;
  verification: Record<string, unknown>;
  verified_at: string | null;
  restricted_at: string | null;
  executed_at: string | null;
  closed_at: string | null;
  closing_code: ClosingCode | null;
  closing_reason: string | null;
  receipt_sent_at: string | null;
  receipt_channel: DeliveryChannel | null;
  answered_at: string | null;
  answer_channel: DeliveryChannel | null;
  review_reasons: string[];
  review_due_at: string | null;
  results: Record<string, unknown> & { review?: Record<string, ReviewDecision> };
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
  review_options: Record<string, string[]>;
  review_items: Record<string, ReviewItem[]>;
  ledger: LedgerCoverage;
  bases: string[];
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
const post = <T>(path: string, body?: unknown) => one<T>(request('POST', `${BASE}${path}`, { body, auth: true }));

export const adminPrivacyApi = {
  list(params: ListParams = {}): Promise<Page<PrivacyRequestRow> & { meta: { register?: RegisterStatus } }> {
    return request('GET', `${BASE}/requests${listQuery(params)}`, { auth: true });
  },
  get(requestId: string): Promise<PrivacyRequestDetail> {
    return one(request('GET', `${BASE}/requests/${id(requestId)}`, { auth: true }));
  },
  register(input: RegisterInput): Promise<PrivacyRequestDetail> {
    return post('/requests', input);
  },
  update(requestId: string, patch: Record<string, unknown>): Promise<PrivacyRequestDetail> {
    return one(request('PUT', `${BASE}/requests/${id(requestId)}`, { body: patch, auth: true }));
  },
  impact(requestId: string): Promise<ErasureImpact> {
    return one(request('GET', `${BASE}/requests/${id(requestId)}/impact`, { auth: true }));
  },
  verify(requestId: string, method: string, note: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/verify`, { method, note });
  },
  link(requestId: string, account: { account_id?: string; account_email?: string }): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/link`, account);
  },
  withoutAccount(requestId: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/no-account`);
  },
  restrict(requestId: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/restrict`);
  },
  execute(requestId: string, confirmReference: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/execute`, { confirm_reference: confirmReference });
  },
  review(requestId: string, input: { code: string; decision: string; basis: string; note?: string; items?: string[]; confirm_reference: string }): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/review`, input);
  },
  delivery(requestId: string, kind: DeliveryKind, at: string, channel: DeliveryChannel, code?: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/deliveries`, { kind, at, channel, code });
  },
  close(requestId: string, code: ClosingCode, reason?: string): Promise<PrivacyRequestDetail> {
    return post(`/requests/${id(requestId)}/close`, { code, reason });
  },
  updateTask(taskId: string, seenAction: string, status: TaskStatus, evidenceKind: string | null, note: string): Promise<PrivacyTask> {
    return one(request('PUT', `${BASE}/tasks/${id(taskId)}`, { body: { action: seenAction, status, evidence_kind: evidenceKind, note }, auth: true }));
  },
};
