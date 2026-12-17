import { adminApi, type AdminFeedback, type FeedbackStatus, type InsightsSummary, type Segment, type SummaryParams, type SummaryPeriod } from '../lib/api/admin';
import type { PeriodQuery } from '../lib/api/marketing-admin';
import { adminAuth } from './admin-auth.svelte';
import { adminDay } from './format';
import { createListStore } from './list-store.svelte';

export type MetricsPeriod = { kind: 'days'; days: number } | { kind: 'all' } | { kind: 'range'; from: string; to: string };

export const FIRST_DAY = '2026-10-15';

export function periodParams(p: MetricsPeriod): SummaryPeriod {
  if (p.kind === 'all') return { period: 'all' };
  if (p.kind === 'range') return { from: p.from, to: p.to };
  return { days: p.days };
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const ACQUISITION_MAX_DAYS = 366;

export function acquisitionPeriod(p: MetricsPeriod, today: Date = new Date()): PeriodQuery {
  if (p.kind === 'range') {
    const earliest = isoDay(new Date(Date.parse(`${p.to}T00:00:00Z`) - (ACQUISITION_MAX_DAYS - 1) * 86_400_000));
    return { from: p.from < earliest ? earliest : p.from, to: p.to };
  }
  if (p.kind === 'days' && p.days <= 366) return { days: p.days };
  const yearAgo = adminDay(today.getTime() - 365 * 86_400_000);
  const from = yearAgo > FIRST_DAY ? yearAgo : FIRST_DAY;
  return { from, to: adminDay(today.getTime()) };
}

let summary = $state<InsightsSummary | null>(null);
let period = $state<MetricsPeriod>({ kind: 'days', days: 30 });
let segment = $state<Segment | null>(null);
let institution = $state<string | null>(null);
let loading = $state(false);
let error = $state<unknown>(null);
let seq = 0;

export const adminMetrics = {
  get summary() { return summary; },
  get period() { return period; },
  get days() { return period.kind === 'days' ? period.days : null; },
  get segment() { return segment; },
  get institution() { return institution; },
  get loading() { return loading; },
  get error() { return error; },

  async load(next: { period?: MetricsPeriod; segment?: Segment | null; institution?: string | null } = {}): Promise<void> {
    if (next.period) period = next.period;
    if (next.segment !== undefined) segment = next.segment;
    if (next.institution !== undefined) institution = next.institution;
    const params: SummaryParams = {
      ...periodParams(period),
      ...(segment ? { segment } : {}),
      ...(institution ? { institution } : {}),
    };
    const mine = ++seq;
    loading = true;
    try {
      const s = await adminAuth.call(() => adminApi.insightsSummary(params));
      if (mine !== seq) return;
      summary = s;
      error = null;
    } catch (e) {
      if (mine !== seq) return;
      error = e;
    } finally {
      if (mine === seq) loading = false;
    }
  },

  reset(): void {
    seq++;
    summary = null;
    period = { kind: 'days', days: 30 };
    segment = null;
    institution = null;
    loading = false;
    error = null;
  },
};

export const adminProjects = createListStore((p) => adminApi.listProjects(p));
export const adminAudit = createListStore((p) => adminApi.listAuditLog(p));

const feedbackList = createListStore<AdminFeedback>((p) => adminApi.listFeedback(p));

export const adminFeedback = Object.assign(feedbackList, {
  async setStatus(id: string, status: FeedbackStatus): Promise<void> {
    const updated = await adminAuth.call(() => adminApi.setFeedbackStatus(id, status));
    feedbackList.replace(updated);
  },
});
