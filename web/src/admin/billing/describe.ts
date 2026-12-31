/** What staff read about an issue or a reconciliation run, from what the server answered; never a guess. */

const DESCRIBED = new Set([
  'unexpected_transaction', 'unmatched_event', 'event_failed', 'incomplete_transaction', 'duplicate_subscription', 'version_conflict',
  'refund_unrecovered', 'chargeback', 'amount_mismatch', 'currency_mismatch', 'owner_mismatch', 'unknown_price', 'reconciliation_stalled',
  'erased_account_payment', 'erased_account_not_closed',
]);

export const issueKey = (kind: string): string => `adminBilling.issue.${DESCRIBED.has(kind) ? kind : 'other'}`;

export interface ReportLine { key: string; params: Record<string, string | number>; tone: 'ok' | 'warn' | 'info' }

interface Step { read?: number; applied?: number; seen?: number; recovered?: number; complete?: boolean; error?: string | null }
export interface ReconcileReport { events?: Step; transactions?: Step; events_waiting?: number; events_given_up?: number }

/** One line per fact, in the order they matter: "finished" is said only when the log was read to its end and nothing waits. */
export function reportLines(report: ReconcileReport): ReportLine[] {
  const lines: ReportLine[] = [];
  const events = report.events ?? {};
  lines.push({ key: 'adminBilling.report.read', params: { read: events.read ?? 0, applied: events.applied ?? 0 }, tone: 'info' });
  lines.push(
    events.complete
      ? { key: 'adminBilling.report.complete', params: {}, tone: 'ok' }
      : { key: 'adminBilling.report.incomplete', params: { error: events.error ?? '—' }, tone: 'warn' },
  );
  if (report.transactions) {
    lines.push({ key: 'adminBilling.report.transactions', params: { seen: report.transactions.seen ?? 0, recovered: report.transactions.recovered ?? 0 }, tone: report.transactions.complete === false ? 'warn' : 'info' });
  }
  if (report.events_waiting) lines.push({ key: 'adminBilling.report.waiting', params: { n: report.events_waiting }, tone: 'warn' });
  if (report.events_given_up) lines.push({ key: 'adminBilling.report.givenUp', params: { n: report.events_given_up }, tone: 'warn' });
  return lines;
}

export interface Evidence { closable: boolean; checks: { check: string; ok: boolean; value: unknown }[] }

export const failingChecks = (evidence: Evidence): string[] => evidence.checks.filter((c) => !c.ok).map((c) => c.check);

/** An issue's details for display, without anything that looks like a link or a token. */
export function safeDetails(details: Record<string, unknown> | null | undefined): string {
  return JSON.stringify(details ?? {}, null, 2)
    .replace(/https?:\/\/[^\s"']+/g, '[link]')
    .replace(/\b(pdl_[a-z]+_[A-Za-z0-9_]{6,}|_ptxn=[A-Za-z0-9_]+|token=[A-Za-z0-9._-]+)/g, '[token]');
}
