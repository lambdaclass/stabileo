import { describe, expect, it } from 'vitest';
import { failingChecks, issueKey, reportLines, safeDetails } from '../describe';
import { adminBillingCopy } from '../copy';

describe('what staff read about reconciliation', () => {
  it('a run that read the whole log with nothing waiting says it finished', () => {
    const lines = reportLines({ events: { read: 12, applied: 3, complete: true }, transactions: { seen: 4, recovered: 1, complete: true }, events_waiting: 0, events_given_up: 0 });
    expect(lines.map((l) => l.key)).toEqual(['adminBilling.report.read', 'adminBilling.report.complete', 'adminBilling.report.transactions']);
    expect(lines[0].params).toEqual({ read: 12, applied: 3 });
  });

  it('a run that read the log but left events waiting never reads as finished alone', () => {
    const keys = reportLines({ events: { read: 3, applied: 0, complete: true }, events_waiting: 3, events_given_up: 1 }).map((l) => [l.key, l.tone]);
    expect(keys).toContainEqual(['adminBilling.report.waiting', 'warn']);
    expect(keys).toContainEqual(['adminBilling.report.givenUp', 'warn']);
  });

  it('a run cut short says where and why', () => {
    const lines = reportLines({ events: { read: 2, applied: 2, complete: false, error: ':cursor_not_advancing' } });
    expect(lines[1]).toEqual({ key: 'adminBilling.report.incomplete', params: { error: ':cursor_not_advancing' }, tone: 'warn' });
  });

  it('every described issue kind has its text in each admin language, and an unknown kind falls back', () => {
    for (const kind of ['unexpected_transaction', 'unmatched_event', 'duplicate_subscription', 'version_conflict', 'event_failed']) {
      for (const copy of Object.values(adminBillingCopy)) expect((copy as Record<string, string>)[issueKey(kind)]).toBeTruthy();
    }
    expect(issueKey('something_new')).toBe('adminBilling.issue.other');
  });

  it('the failing checks of the evidence are named', () => {
    expect(failingChecks({ closable: false, checks: [{ check: 'completed', ok: true, value: 'completed' }, { check: 'no_other_open_issue', ok: false, value: ['amount_mismatch'] }] })).toEqual(['no_other_open_issue']);
  });

  it('technical details never show a link or a token', () => {
    const text = safeDetails({ url: 'https://pay.example/c?_ptxn=txn_1', key: 'pdl_sdbx_apikey_01habcdef', ok: 1 });
    expect(text).not.toMatch(/example|txn_1|apikey/);
    expect(text).toContain('[link]');
    expect(text).toContain('[token]');
  });
});
