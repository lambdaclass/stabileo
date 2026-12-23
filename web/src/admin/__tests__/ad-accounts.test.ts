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
  returned_week1: false, week1_eligible: true, retained: false, retained_on: null, retained_eligible: true, days_active: 1, last_active_on: '2026-12-01',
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
    expect(ids('first')).toEqual(['solver', 'toured']);
    expect(ids('returned')).toEqual(['solver', 'toured']);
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
    expect(viewCounts(ROWS)).toEqual({ all: 5, first: 2, solved: 1, tutorial: 1, none: 2, untracked: 1, returned: 2, retained: 1, lost: 1 });
    expect(filterAccounts([account({ outcome: 'none', returned_week1: true, retained: true })], { view: 'retained', campaign: '', search: '' })).toEqual([]);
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
  returned_week1: { count: 0, of: 0 }, retained: { count: 0, of: 0 }, so_far: { first_result: 0, returned_week1: 0, retained: 0 },
  retained_by_outcome: { solved: { count: 0, of: 0 }, tutorial: { count: 0, of: 0 }, none: { count: 0, of: 0 } },
  median_hours_to_first_result: null, ...over,
});

const DATA: AdAccounts = {
  period: { from: '2026-11-22', to: '2026-12-21' },
  retention: { definition: { min_days: 2, window: 30, weeks: null, min_weeks: null, require: null }, judged_after: 15 },
  totals: summary({
    accounts: 5, tracked: 4, outcomes: { solved: 1, tutorial: 1, none: 2, untracked: 1 }, activated: 1, active_now: 1,
    returned_week1: { count: 2, of: 3 }, retained: { count: 1, of: 3 }, so_far: { first_result: 2, returned_week1: 2, retained: 1 },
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
    expect(body).toContain('Las 5 cuentas del embudo');
    expect(body).not.toContain('aa-tile');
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

  it('says so when no ad brought an account, and when no account is old enough to be judged yet', async () => {
    const { default: Panel } = await import('../ads/AdAccountsPanel.svelte');
    expect(render(Panel, { props: { data: { ...DATA, totals: summary(), accounts: [], cohorts: [] } } }).body).toContain('Ninguna cuenta llegó por publicidad');
    const young = render(Panel, { props: { data: { ...DATA, totals: { ...DATA.totals, retained: { count: 0, of: 0 } } } } }).body;
    expect(young).toContain('Todavía ninguna cuenta del período cumplió 15 días.');
  });

  it('speaks English and Portuguese too', async () => {
    const { adAccountsCopy } = await import('../ads/ad-accounts-copy');
    expect(adAccountsCopy('en').title).toBe('The {n} accounts in the funnel');
    expect(adAccountsCopy('pt-BR').funnel.title).toBe('Dos anúncios às contas que ficam');
    expect(adAccountsCopy('de').funnel.title).toBe('From the ads to the accounts that stay');
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
    expect(keys(adAccountsCopy('es')).sort()).toEqual(keys(adAccountsCopy('en')).sort());
    expect(keys(adAccountsCopy('pt')).sort()).toEqual(keys(adAccountsCopy('en')).sort());
  });
});

describe('the ads funnel, spend to the accounts that stay', () => {
  const ADS = { accounts: 5, paid: 5, analyzed: 1, saved: 0, exported: 0, return_eligible: 3, returned: 2, median_hours_to_save: null, spend: [{ amount: '50', currency: 'USD' }], impressions: 20000, clicks: 250 };
  const CHAIN = { ...DATA.totals, so_far: { first_result: 4, returned_week1: 2, retained: 1 } };

  it('puts between two stages exactly one over the other, and what each costs', async () => {
    const { funnelStages } = await import('../ads/ad-funnel');
    const s = Object.fromEntries(funnelStages(ADS, CHAIN).map((x) => [x.key, x]));
    expect(Object.keys(s)).toEqual(['spend', 'impressions', 'clicks', 'accounts', 'first', 'week1', 'stayed']);
    expect([s.spend.link, s.impressions.link]).toEqual([undefined, undefined]);
    expect(s.clicks.link).toMatch(/^1[,.]3[\s\u00a0]?%$/);
    expect(s.accounts.link).toMatch(/^2[\s\u00a0]?%$/);
    expect(s.first.link).toMatch(/^80[\s\u00a0]?%$/);
    expect(s.week1.link).toMatch(/^50[\s\u00a0]?%$/);
    expect(s.stayed.link).toMatch(/^50[\s\u00a0]?%$/);
    expect([s.first.value, s.week1.value, s.stayed.value]).toEqual(['4', '2', '1']);
    expect(s.impressions.cost).toMatch(/2[,.]50/);
    expect(s.clicks.cost).toMatch(/0[,.]20/);
    expect(s.accounts.cost).toMatch(/10[,.]00/);
    expect(s.first.cost).toMatch(/12[,.]50/);
    expect(s.stayed.cost).toMatch(/50[,.]00/);
    expect([s.accounts.view, s.first.view, s.week1.view, s.stayed.view, s.clicks.view]).toEqual(['all', 'first', 'returned', 'retained', undefined]);
  });

  it('takes the account count from the ads until the accounts have loaded, and costs nothing it cannot know', async () => {
    const { funnelStages } = await import('../ads/ad-funnel');
    const early = Object.fromEntries(funnelStages(ADS, null).map((x) => [x.key, x]));
    expect(early.accounts.value).toBe('5');
    expect([early.first.value, early.week1.value, early.stayed.value, early.stayed.link, early.stayed.cost]).toEqual(['—', '—', '—', '—', '—']);
    const noSpend = Object.fromEntries(funnelStages({ ...ADS, spend: [], impressions: null, clicks: null }, CHAIN).map((x) => [x.key, x]));
    expect([noSpend.spend.value, noSpend.clicks.value, noSpend.accounts.link, noSpend.accounts.cost]).toEqual(['—', '—', '—', '—']);
  });

  it('shows each card with its number, the share from the stage before, its cost, and only the line that matters', async () => {
    const { default: Funnel } = await import('../ads/AdsFunnel.svelte');
    const body = render(Funnel, { props: { data: { period: DATA.period, totals: { ...ADS, ads: ADS }, channels: [], triggers: [], campaigns: [], daily: [] }, report: { ...DATA, totals: CHAIN } } }).body;
    expect(body).toContain('De la publicidad a las cuentas que se quedan');
    expect(body).toContain('En los anuncios');
    expect(body).toContain('En Stabileo');
    expect(body).toMatch(/data-testid="fn-value-stayed"[^>]*>1</);
    expect(body).toMatch(/data-testid="fn-link-week1"[^>]*>50[\s\u00a0]?%</);
    expect(body).toContain('Resolvieron 1 · tutorial 1');
    expect(body).toMatch(/data-testid="fn-criterion"[^>]*>Activas: al menos 2 días/);
    expect(body).not.toMatch(/Sin datos de uso|Activas hoy|Mediana|≈/);
    expect(body).toMatch(/<button[^>]*data-testid="fn-open-stayed"/);
    expect(body).not.toContain('fn-open-clicks');
  });
});

describe('a funnel stage and its list view count the same accounts', () => {
  it('a step of the list is inside the one before, as in the funnel', () => {
    const rows = [
      account({ id: 'a', outcome: 'solved', returned_week1: true, retained: true }),
      account({ id: 'b', outcome: 'tutorial', returned_week1: true }),
      account({ id: 'c', outcome: 'solved' }),
      account({ id: 'd', outcome: 'none', returned_week1: true, retained: true }),
    ];
    const counts = viewCounts(rows);
    expect([counts.first, counts.returned, counts.retained]).toEqual([3, 2, 1]);
  });

  it('a click on a stage picks its view for the list', async () => {
    const { adView } = await import('../ads/ad-view.svelte');
    adView.show('retained');
    expect(adView.value).toBe('retained');
    adView.set('all');
  });
});

describe('staying follows the admin\'s active definition', () => {
  it('says which definition and from which day the accounts are judged', async () => {
    const { default: Panel } = await import('../ads/AdAccountsPanel.svelte');
    const body = render(Panel, { props: { data: DATA } }).body;
    expect(body).toMatch(/quedó activa después de su primera semana \(al menos 2 días[^)]*, contando desde el día 8\)/);
    expect(body).toContain('que ya cumplieron 15 días');
    const weekly = render(Panel, { props: { data: { ...DATA, retention: { definition: { min_days: 1, window: 28, weeks: 4, min_weeks: 2, require: null }, judged_after: 21 }, totals: { ...DATA.totals, retained: { count: 0, of: 0 } } } } }).body;
    expect(weekly).toContain('Todavía ninguna cuenta del período cumplió 21 días.');
  });
});
