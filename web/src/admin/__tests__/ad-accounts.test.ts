import { describe, it, expect, beforeAll } from 'vitest';
import { render } from 'svelte/server';
import type { AdAccount, AdAccounts, AdAccountsSummary } from '../../lib/api/marketing-admin';
import { CSV_HEADERS, NO_CAMPAIGN, campaignsOf, csvRows, filterAccounts, rate, stayed, viewCounts, week1 } from '../ads/ad-accounts';

beforeAll(async () => {
  const { setLocale } = await import('../../lib/i18n');
  setLocale('es');
});

const account = (over: Partial<AdAccount>): AdAccount => ({
  id: 'a', name: null, email: 'a@x.com', signed_up_at: '2026-12-01T15:00:00Z', channel: 'meta', campaign: 'Arranque', ad_set: 'Estudiantes', ad: 'Video A',
  tracked: true, outcome: 'none', solved_at: null, tutorial_at: null, saved_at: null, exported_at: null, activated: false, hours_to_first_result: null,
  returned_week1: false, week1_eligible: true, retained: false, retained_eligible: true, days_active: 1, last_active_on: '2026-12-01',
  category: 'never_returned', cohort: '2026-11-30', age: 21, ...over,
});

const ROWS = [
  account({ id: 'solver', name: 'Ana Pérez', email: 'ana@uba.ar', outcome: 'solved', solved_at: '2026-12-01T16:00:00Z', activated: true, hours_to_first_result: 1, returned_week1: true, retained: true, days_active: 6, category: 'active' }),
  account({ id: 'toured', email: 'tour@x.com', outcome: 'tutorial', tutorial_at: '2026-12-01T17:00:00Z', hours_to_first_result: 2, returned_week1: true }),
  account({ id: 'idle', email: 'idle@x.com', campaign: null, ad_set: null, ad: null }),
  account({ id: 'young', email: 'young@x.com', week1_eligible: false, retained_eligible: false, age: 3, category: 'new' }),
  account({ id: 'silent', email: 'silent@x.com', tracked: false, outcome: 'untracked', days_active: 0, last_active_on: null, category: 'untracked' }),
];

describe('ad accounts, the logic', () => {
  it('a week that has not ended is pending, unless the account already came back', () => {
    expect(week1(ROWS[3])).toBe('pending');
    expect(week1(account({ week1_eligible: false, returned_week1: true }))).toBe('yes');
    expect(week1(ROWS[2])).toBe('no');
    expect(stayed(ROWS[0])).toBe('yes');
    expect(stayed(ROWS[3])).toBe('pending');
    expect(stayed(ROWS[1])).toBe('no');
  });

  it('filters by what each account did, by campaign and by name or email', () => {
    const ids = (view: Parameters<typeof filterAccounts>[1]['view'], campaign = '', search = '') =>
      filterAccounts(ROWS, { view, campaign, search }).map((r) => r.id);
    expect(ids('all')).toEqual(['solver', 'toured', 'idle', 'young', 'silent']);
    expect(ids('solved')).toEqual(['solver']);
    expect(ids('tutorial')).toEqual(['toured']);
    expect(ids('untracked')).toEqual(['silent']);
    expect(ids('retained')).toEqual(['solver']);
    expect(ids('lost')).toEqual(['idle']);
    expect(ids('all', NO_CAMPAIGN)).toEqual(['idle']);
    expect(ids('all', 'Arranque')).toEqual(['solver', 'toured', 'young', 'silent']);
    expect(ids('all', '', '  PÉREZ ')).toEqual(['solver']);
    expect(ids('all', '', 'tour@')).toEqual(['toured']);
  });

  it('counts every view and lists the campaigns', () => {
    expect(viewCounts(ROWS)).toEqual({ all: 5, solved: 1, tutorial: 1, none: 2, untracked: 1, retained: 1, lost: 1 });
    expect(campaignsOf(ROWS)).toEqual({ names: ['Arranque'], unnamed: true });
    expect(rate({ count: 1, of: 4 })).toBe(0.25);
    expect(rate({ count: 0, of: 0 })).toBeNull();
  });

  it('exports one CSV row per account, in the header order', () => {
    const [row] = csvRows([ROWS[0]]);
    expect(row).toHaveLength(CSV_HEADERS.length);
    const at = (h: (typeof CSV_HEADERS)[number]) => row[CSV_HEADERS.indexOf(h)];
    expect([at('email'), at('outcome'), at('activation_reported'), at('returned_week1'), at('retained'), at('today')]).toEqual(['ana@uba.ar', 'solved', 'yes', 'yes', 'yes', 'active']);
    expect(csvRows([ROWS[3]])[0][CSV_HEADERS.indexOf('retained')]).toBe('pending');
  });
});

const summary = (over: Partial<AdAccountsSummary> = {}): AdAccountsSummary => ({
  accounts: 0, tracked: 0, outcomes: { solved: 0, tutorial: 0, none: 0, untracked: 0 }, saved: 0, activated: 0, active_now: 0,
  returned_week1: { count: 0, of: 0 }, retained: { count: 0, of: 0 },
  retained_by_outcome: { solved: { count: 0, of: 0 }, tutorial: { count: 0, of: 0 }, none: { count: 0, of: 0 } },
  median_hours_to_first_result: null, ...over,
});

const DATA: AdAccounts = {
  period: { from: '2026-11-22', to: '2026-12-21' },
  totals: summary({
    accounts: 5, tracked: 4, outcomes: { solved: 1, tutorial: 1, none: 2, untracked: 1 }, activated: 1, active_now: 1,
    returned_week1: { count: 2, of: 3 }, retained: { count: 1, of: 3 },
    retained_by_outcome: { solved: { count: 1, of: 1 }, tutorial: { count: 0, of: 1 }, none: { count: 0, of: 1 } }, median_hours_to_first_result: 1.5,
  }),
  organic: summary({ accounts: 10, retained: { count: 1, of: 4 } }),
  cohorts: [{ week: '2026-11-30', accounts: 5, tracked: 4, first_result: 2, solved: 1, weeks: [{ count: 2, of: 3 }, { count: 1, of: 3 }, { count: 0, of: 0 }, { count: 0, of: 0 }] }],
  accounts: ROWS,
  truncated: false,
};

describe('ad accounts, the panel', () => {
  it('shows who solved, who only finished a tutorial, who stayed, and each account with its ad', async () => {
    const { default: Panel } = await import('../ads/AdAccountsPanel.svelte');
    const { body } = render(Panel, { props: { data: DATA } });
    expect(body).toContain('Cuentas que trajo la publicidad');
    expect(body).toMatch(/data-testid="aa-solved"[^>]*>1</);
    expect(body).toMatch(/data-testid="aa-tutorial"[^>]*>1</);
    expect(body).toMatch(/data-testid="aa-untracked"[^>]*>1</);
    expect(body).toMatch(/data-testid="aa-retained"[^>]*>33[\s\u00a0]?%</);
    expect(body).toContain('1 de 3');
    expect(body).toMatch(/data-testid="aa-stay-solved"[\s\S]*?100[\s\u00a0]?%/);
    expect(body).toMatch(/data-testid="aa-stay-organic"[\s\S]*?25[\s\u00a0]?%/);
    expect(body).toContain('Sin anuncio, para comparar');
    expect((body.match(/data-testid="aa-row"/g) ?? []).length).toBe(5);
    expect(body).toContain('href="/users?user=solver"');
    expect(body).toContain('Ana Pérez');
    expect(body).toContain('Arranque › Estudiantes › Video A');
    expect(body).toContain('Resolvió un modelo');
    expect(body).toContain('Terminó un tutorial');
    expect(body).toContain('title="Se informó como Activación a Meta, TikTok y X."');
    expect(body).toContain('Falta');
    expect(body).toContain('Sin campaña');
  });

  it('says so when no ad brought an account, and when no account is 14 days old yet', async () => {
    const { default: Panel } = await import('../ads/AdAccountsPanel.svelte');
    expect(render(Panel, { props: { data: { ...DATA, totals: summary(), accounts: [], cohorts: [] } } }).body).toContain('Ninguna cuenta llegó por publicidad');
    const young = render(Panel, { props: { data: { ...DATA, totals: { ...DATA.totals, retained: { count: 0, of: 0 } } } } }).body;
    expect(young).toContain('Todavía ninguna cuenta del período cumplió 14 días.');
  });

  it('speaks English and Portuguese too', async () => {
    const { adAccountsCopy } = await import('../ads/ad-accounts-copy');
    expect(adAccountsCopy('en').title).toBe('Accounts the ads brought');
    expect(adAccountsCopy('pt-BR').title).toBe('Contas que vieram dos anúncios');
    expect(adAccountsCopy('de').title).toBe('Accounts the ads brought');
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
    expect(keys(adAccountsCopy('es')).sort()).toEqual(keys(adAccountsCopy('en')).sort());
    expect(keys(adAccountsCopy('pt')).sort()).toEqual(keys(adAccountsCopy('en')).sort());
  });
});
