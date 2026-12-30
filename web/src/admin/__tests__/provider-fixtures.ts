import type { AiLimitAccess, AiLimitChange, AiLimitRaise, AiProviderAlert, AiProviderAlertKind, AiProviderCard, AiProviderStatus } from '../../lib/api/admin';

const M = 1_000_000;
export const NOW = '2026-12-30T18:00:00Z';
export const AiProviderAlertKinds: AiProviderAlertKind[] = ['usage', 'reserve', 'projection', 'balance', 'recharge', 'refused', 'provider', 'credential', 'stale', 'spike', 'expiry', 'peer', 'raise'];

export function card(patch: Partial<AiProviderCard> = {}): AiProviderCard {
  return {
    environment: 'production',
    state: 'ok',
    failure: null,
    taken_at: '2026-12-30T17:57:00Z',
    attempted_at: '2026-12-30T17:57:00Z',
    rotated_at: null,
    expires_at: null,
    spent: { day: 6.2 * M, week: 31.4 * M, month: 92.5 * M, total: 418.9 * M },
    byok: { in_limit: false, month: 0 },
    limit: { scope: 'key_limit', limit_micros: 250 * M, remaining_micros: 157.5 * M, used_percent: 37, reset: 'monthly', resets_at: '2027-01-01T00:00:00Z' },
    key_limit: { limit_micros: 250 * M, remaining_micros: 157.5 * M, reset: 'monthly' },
    outlook: { reserve_micros: 20 * M, reserve_basis: 'minimum', rate_micros: 0.4 * M, hours_left: 393.7, runs_out_at: '2027-01-16T03:42:00Z', before_reset: false },
    inference: { last_success_at: '2026-12-30T17:52:00Z', active: 1, finished_day: 84, failures_day: { timeout: 1 } },
    recorded: { day: { micros: 6.05 * M, pending: 1, missing: 0 }, month: { micros: 91.9 * M, pending: 1, missing: 2 } },
    days: Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.parse('2026-12-01T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10), micros: Math.round((2 + 3 * Math.abs(Math.sin(i * 1.7)) + (i === 17 ? 9 : 0)) * M) })),
    alerts: [],
    ...patch,
  };
}

export function alert(patch: Partial<AiProviderAlert> = {}): AiProviderAlert {
  return {
    id: 'a1',
    kind: 'usage',
    level: 85,
    severity: 'warning',
    details: { used_percent: 86.4, limit_micros: 250 * M, remaining_micros: 34 * M },
    opened_at: '2026-12-30T14:20:00Z',
    resolved_at: null,
    acknowledged_at: null,
    delivery: 'sent',
    notified_at: '2026-12-30T14:20:20Z',
    escalated_at: null,
    ...patch,
  };
}

export const access = (patch: Partial<AiLimitAccess> = {}): AiLimitAccess => ({ via: 'openrouter', ready: true, allowed: true, recent: true, recent_minutes: 15, maximum_micros: 500 * M, ...patch });

export const raise = (patch: Partial<AiLimitRaise> = {}): AiLimitRaise => ({
  possible: true, enabled: false, state: 'off', reason: null, needed: false,
  trigger_micros: null, step_micros: null, period_cap_micros: null, expires_at: null, authorized_at: null, raised_micros: 0,
  ...patch,
});

export const authorizedRaise = (patch: Partial<AiLimitRaise> = {}): AiLimitRaise =>
  raise({ enabled: true, state: 'ready', trigger_micros: 40 * M, step_micros: 50 * M, period_cap_micros: 100 * M, expires_at: '2027-01-20T00:00:00Z', authorized_at: NOW, ...patch });

export const limitChange = (patch: Partial<AiLimitChange> = {}): AiLimitChange => ({
  id: 'c1', origin: 'admin', status: 'confirmed', failure: null, previous_micros: 200 * M, requested_micros: 250 * M, found_micros: 250 * M,
  requested_at: '2026-12-28T15:00:00Z', settled_at: '2026-12-28T15:00:01Z', by: 'Admin', ...patch,
});

const COVERAGE = ['limit', 'reserve', 'balance', 'recharge', 'payment_alerts', 'responsible', 'channel', 'channel_tested', 'escalation', 'heartbeat', 'staging', 'limits'];

export function status(patch: Partial<AiProviderStatus> = {}, unmet: string[] = []): AiProviderStatus {
  return {
    environment: 'production',
    now: NOW,
    available: true,
    own: card(),
    peer: {
      environment: 'staging',
      state: 'ok',
      taken_at: '2026-12-30T17:57:00Z',
      failure: null,
      card: card({
        environment: 'staging',
        spent: { day: 0.12 * M, week: 1.9 * M, month: 7.75 * M, total: 61.2 * M },
        limit: { scope: 'workspace', limit_micros: 25 * M, remaining_micros: 5.1 * M, used_percent: 79.6, reset: 'monthly', resets_at: '2027-01-01T00:00:00Z' },
        key_limit: { limit_micros: 50 * M, remaining_micros: 42.25 * M, reset: 'monthly' },
        outlook: { reserve_micros: 2 * M, reserve_basis: 'measured', rate_micros: 0.02 * M, hours_left: 255, runs_out_at: '2027-01-10T09:00:00Z', before_reset: false },
        inference: { last_success_at: '2026-12-29T09:00:00Z', active: 0, finished_day: 0, failures_day: {} },
        recorded: { day: { micros: 0.12 * M, pending: 0, missing: 0 }, month: { micros: 7.7 * M, pending: 0, missing: 0 } },
        rotated_at: '2026-12-19T15:00:00Z',
      }),
    },
    account: { state: 'measured', balance_micros: 612.4 * M, taken_at: '2026-12-30T17:57:00Z', failure: null, reserve_micros: 24 * M, hours_left: 1210 },
    first_at_risk: 'limit',
    channel: { configured: true, escalation: true, heartbeat: true, undelivered: false, tested_at: '2026-12-28T12:00:00Z', delivered_at: '2026-12-28T12:00:00Z' },
    settings: {
      sample_minutes: 5,
      intervention_hours: 12,
      reserve_micros: 20 * M,
      reserve_margin_percent: 50,
      spike_factor: 4,
      spike_micros: 10 * M,
      escalate_minutes: 30,
      levels: [70, 85, 95],
      language: 'es',
      operator: { recharge: 'on', recharge_threshold_micros: 100 * M, balance: 'unknown', payment_alerts: true, responsible: true, deputy: true, confirmed_at: '2026-12-29T12:00:00Z' },
    },
    limits: { access: access(), raise: raise(), changes: [] },
    alerts: [],
    history: [],
    coverage: COVERAGE.map((key) => ({ key, met: !unmet.includes(key) })),
    ...patch,
  };
}

/** Production about to be cut: little quota, no way to read the balance, nobody told. */
export function atRisk(): AiProviderStatus {
  return status(
    {
      own: card({
        limit: { scope: 'key_limit', limit_micros: 250 * M, remaining_micros: 9.8 * M, used_percent: 96.1, reset: 'monthly', resets_at: '2027-01-01T00:00:00Z' },
        outlook: { reserve_micros: 31.5 * M, reserve_basis: 'measured', rate_micros: 1.6 * M, hours_left: 6.1, runs_out_at: '2026-12-31T00:06:00Z', before_reset: true },
        inference: { last_success_at: '2026-12-30T17:20:00Z', active: 3, finished_day: 212, failures_day: { key_limit: 4, timeout: 2, rate_limited: 1 } },
      }),
      peer: { environment: 'staging', state: 'not_connected', taken_at: null, card: null },
      account: { state: 'unavailable', balance_micros: null, taken_at: null, failure: 'not_configured', reserve_micros: null, hours_left: null },
      channel: { configured: false, escalation: false, heartbeat: false, undelivered: false, tested_at: null, delivered_at: null },
      alerts: [
        alert({ id: 'a1', level: 95, severity: 'critical', details: { used_percent: 96.1, limit_micros: 250 * M, remaining_micros: 9.8 * M }, delivery: 'off', notified_at: null }),
        alert({ id: 'a2', kind: 'refused', level: 0, severity: 'critical', details: { requests: 4, category: 'key_limit' }, delivery: 'failed', notified_at: null }),
        alert({ id: 'a3', kind: 'projection', level: 1, severity: 'critical', details: { hours_left: 6.1 }, acknowledged_at: '2026-12-30T16:00:00Z', escalated_at: '2026-12-30T15:00:00Z' }),
        alert({ id: 'a4', kind: 'spike', level: 0, details: { last_hour_micros: 14.2 * M, usual_hour_micros: 0.6 * M } }),
      ],
      limits: { access: access({ via: null, ready: false, maximum_micros: null }), raise: raise({ possible: false }), changes: [] },
      history: [alert({ id: 'h1', kind: 'provider', level: 0, details: {}, opened_at: '2026-12-22T10:00:00Z', resolved_at: '2026-12-22T10:40:00Z' })],
    },
    ['reserve', 'balance', 'recharge', 'channel', 'channel_tested', 'escalation', 'heartbeat', 'staging', 'limits'],
  );
}
