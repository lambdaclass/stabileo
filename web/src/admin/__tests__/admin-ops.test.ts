import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '../../lib/i18n/full-dictionaries';
import { buildCsv, sanitizeCsvCell } from '../csv';
import { buildFeedbackIssueDraft, buildFeedbackIssueUrl, sanitizePagePath } from '../feedback-issue';
import GrowthFunnelPanel from '../GrowthFunnelPanel.svelte';
import {
  acquisitionMatchesSummary,
  championScore,
  computeGrowthVelocity,
  isAcademicChampion,
  rankChampions,
} from '../admin-ops-metrics';
import type { AdminAccount, InsightsSummary } from '../../lib/api/admin';
import type { Acquisition } from '../../lib/api/marketing-admin';

describe('CSV export helper', () => {
  it('quotes RFC-4180 delimiters and neutralizes ASCII, LF, whitespace, and full-width formula injection', () => {
    expect(sanitizeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeCsvCell('+1+2')).toBe("'+1+2");
    expect(sanitizeCsvCell('-SUM(A1)')).toBe("'-SUM(A1)");
    expect(sanitizeCsvCell('@evil')).toBe("'@evil");
    expect(sanitizeCsvCell('\n=1+1')).toBe('"\'\n=1+1"');
    expect(sanitizeCsvCell('  =CMD()')).toBe("'  =CMD()");
    expect(sanitizeCsvCell('＝SUM(A1)')).toBe("'＝SUM(A1)");
    expect(sanitizeCsvCell('\u200B=CMD()')).toBe("'\u200B=CMD()");
    expect(sanitizeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(sanitizeCsvCell(null)).toBe('');

    const out = buildCsv(['name', 'note'], [['Ada', '=1+1'], ['Grace, Hopper', 'line1\nline2']]);
    expect(out).toBe('name,note\r\nAda,\'=1+1\r\n"Grace, Hopper","line1\nline2"\r\n');
  });
});

describe('Feedback GitHub issue link builder', () => {
  it('scrubs emails, phone numbers, URL query params, and page query strings, and omits feedback ID', () => {
    expect(sanitizePagePath('/editor?project=secret-123&token=abc#section')).toBe('/editor');
    expect(sanitizePagePath('https://stabileo.com/en/editor?email=a@b.com')).toBe('/en/editor');

    const draft = buildFeedbackIssueDraft({
      id: 'fb-42',
      kind: 'bug',
      message:
        'Beam 1200-3400-560 mm failed. Email alice.engineer@example.com or call +1 555-867-5309. Link https://user:pw@stabileo.com/m?tok=secret#hash',
      page: '/editor?project=priv-99',
      app_version: '0.6.2',
    });
    expect(draft.title).toContain('[bug]');
    expect(draft.body).toContain('1200-3400-560 mm');
    expect(draft.body).toContain('[redacted-email]');
    expect(draft.body).toContain('[redacted-phone]');
    expect(draft.body).toContain('https://[redacted]@stabileo.com/m?[redacted]');
    expect(draft.body).toContain('Page: `/editor`');
    expect(draft.body).not.toContain('alice.engineer@example.com');
    expect(draft.body).not.toContain('555-867-5309');
    expect(draft.body).not.toContain('priv-99');
    expect(draft.body).not.toContain('tok=secret');
    expect(draft.body).not.toContain('user:pw');
    expect(draft.body).not.toContain('#hash');
    expect(draft.body).not.toContain('fb-42');

    const url = buildFeedbackIssueUrl({
      id: 'fb-42',
      kind: 'bug',
      message: 'Crash on alice@example.com',
      page: '/editor?x=1',
      app_version: '0.6.2',
    });
    expect(url).toMatch(/^https:\/\/github\.com\/lambdaclass\/stabileo\/issues\/new\?/);
    const qs = new URL(url).searchParams;
    expect(qs.get('labels')).toBe('bug,user-feedback');
    expect(qs.get('body')).not.toContain('alice@example.com');
  });
});

function makeSummary(overrides: Partial<InsightsSummary> = {}): InsightsSummary {
  return {
    days: 30,
    since: '2026-11-08T00:00:00Z',
    until: '2026-12-08T00:00:00Z',
    visitors: { visits: 1000, browsers: 600, visits_with_solve: 450, solves: 2200, daily: [] },
    usage: {} as InsightsSummary['usage'],
    gate: { asked: 0, passed: 0 },
    accounts: {
      total: 800,
      new: 400,
      active_7d: 200,
      active_30d: 450,
      sign_ups: [
        ...Array.from({ length: 7 }, (_, i) => ({ day: `2026-11-${String(24 + i).padStart(2, '0')}`, count: 10 })),
        ...Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-${String(1 + i).padStart(2, '0')}`, count: 15 })),
      ],
      consents: { usage_analytics: 500, model_research: 300 },
    },
    projects: { total: 900, accounts: 300, by_mode: [], limit: 50 },
    feedback: { new: 2 },
    ...overrides,
  };
}

describe('GrowthFunnelPanel', () => {
  it('computes calendar 7d vs prior 7d velocity even with omitted zero-signup days and hides WoW on <14d windows', () => {
    const sparse = makeSummary({
      days: 30,
      until: '2026-12-15T00:00:00Z',
      accounts: {
        total: 50,
        new: 30,
        active_7d: 10,
        active_30d: 20,
        // Only 2 days in prior 7d (Dec 1..7) and 2 days in last 7d (Dec 8..14), plus an older Nov day
        sign_ups: [
          { day: '2026-11-20', count: 5 },
          { day: '2026-12-02', count: 4 },
          { day: '2026-12-06', count: 6 },
          { day: '2026-12-09', count: 9 },
          { day: '2026-12-14', count: 6 },
        ],
        consents: { usage_analytics: 10, model_research: 5 },
      },
    });
    const vel = computeGrowthVelocity(sparse);
    expect(vel.prev7).toBe(10);
    expect(vel.last7).toBe(15);
    expect(vel.wowPct).toBe(50);

    const shortWindow = makeSummary({
      days: 7,
      since: '2026-12-01T00:00:00Z',
      until: '2026-12-08T00:00:00Z',
      accounts: {
        total: 100,
        new: 20,
        active_7d: 20,
        active_30d: 40,
        sign_ups: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-${String(1 + i).padStart(2, '0')}`, count: 3 })),
        consents: { usage_analytics: 50, model_research: 20 },
      },
    });
    expect(computeGrowthVelocity(shortWindow).wowPct).toBeNull();
  });

  it('matches acquisition period windows and renders velocity stats and cohort funnel steps without >100% ratios', () => {
    const summary = makeSummary();
    const acq: Acquisition = {
      period: { from: '2026-11-08', to: '2026-12-07' },
      totals: { accounts: 400, paid: 50, analyzed: 300, saved: 180, exported: 90, return_eligible: 250, returned: 125, median_hours_to_save: 2 },
      channels: [],
      triggers: [],
      campaigns: [],
      daily: [],
    };
    const mismatchedAcq: Acquisition = { ...acq, period: { from: '2026-10-01', to: '2026-10-31' } };
    const endMismatchAcq: Acquisition = { ...acq, period: { from: '2026-11-08', to: '2026-11-14' } };

    expect(acquisitionMatchesSummary(summary, acq)).toBe(true);
    expect(acquisitionMatchesSummary(summary, mismatchedAcq)).toBe(false);
    expect(acquisitionMatchesSummary(summary, endMismatchAcq)).toBe(false);
    expect(acquisitionMatchesSummary({ ...summary, since: null }, acq)).toBe(false);
    expect(acquisitionMatchesSummary({ ...summary, segment: 'pro' }, acq)).toBe(false);

    const { body } = render(GrowthFunnelPanel, { props: { summary, acquisition: acq } });
    expect(body).toContain('data-testid="admin-growth-funnel"');
    expect(body).toContain('+50%');
    expect(body).toContain('~30 days');
    expect(body).toContain('signup cohort');
    expect(body).toContain('data-testid="funnel-step-returned"');
    expect(body).toContain('50% (125 of 250 eligible)');
  });
});

describe('ChampionsPanel ranking', () => {
  const mk = (overrides: Partial<AdminAccount>): AdminAccount => ({
    id: 'u1',
    email: 'eng@firm.com',
    name: 'Eng',
    company: null,
    job_title: null,
    country: 'AR',
    locale: 'en',
    email_verified_at: null,
    inserted_at: '2026-11-01T00:00:00Z',
    is_active: true,
    last_sign_in_at: null,
    active_sessions: 1,
    is_admin: false,
    project_count: 0,
    ...overrides,
  });

  it('detects academic domains and university institution names and ranks active non-admin champions highest', () => {
    const prof = mk({ id: 'prof', email: 'prof@uba.ar', project_count: 4, milestones: { first_analysis: 'x', first_save: 'x', first_export: 'x' }, category: 'active' });
    const toronto = mk({ id: 'uoft', email: 'eng@gmail.com', institution: { id: 'i1', name: 'University of Toronto', source: 'domain' }, project_count: 2 });
    const ist = mk({ id: 'ist', email: 'eng@gmail.com', institution: { id: 'i2', name: 'Instituto Superior Técnico', source: 'manual' }, project_count: 2 });
    const adminUser = mk({ id: 'adm', email: 'ops@stabileo.com', is_admin: true, project_count: 99 });
    const idle = mk({ id: 'idle', email: 'idle@gmail.com', project_count: 0 });
    const pro = mk({ id: 'pro', email: 'lead@arup.com', project_count: 2, milestones: { first_analysis: 'x' } });

    expect(isAcademicChampion(prof)).toBe(true);
    expect(isAcademicChampion(toronto)).toBe(true);
    expect(isAcademicChampion(ist)).toBe(true);
    expect(isAcademicChampion(pro)).toBe(false);
    expect(championScore(prof)).toBeGreaterThan(championScore(pro));
    const ranked = rankChampions([idle, adminUser, pro, prof], 6);
    expect(ranked.map((u) => u.id)).toEqual(['prof', 'pro']);
  });
});
