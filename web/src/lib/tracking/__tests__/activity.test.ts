import { describe, it, expect, vi, beforeEach } from 'vitest';

const auth = { isAuthenticated: false, account: null as { id: string } | null };
const sent: { path: string; body: unknown }[] = [];
let answer: { recorded: string[] } = { recorded: [] };
const firstSave = vi.fn();
const activation = vi.fn();

vi.mock('../../features', () => ({ accounts: () => true }));
vi.mock('../../store/auth.svelte', () => ({ authStore: auth }));
vi.mock('../../api/client', () => ({
  request: vi.fn(async (_m: string, path: string, opts: { body: unknown }) => {
    sent.push({ path, body: opts.body });
    return { data: answer };
  }),
}));
vi.mock('../tracking', () => ({ tracking: { firstSave, activation } }));

const { milestone, reportActivity, pendingMilestones, resetActivityForTests } = await import('../activity.svelte');

const store = new Map<string, string>();

beforeEach(() => {
  resetActivityForTests();
  sent.length = 0;
  store.clear();
  firstSave.mockClear();
  activation.mockClear();
  auth.isAuthenticated = false;
  auth.account = null;
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal('location', { pathname: '/app/basic', search: '' });
  vi.stubGlobal('document', { cookie: '' });
});

describe('account activity', () => {
  it('keeps milestones reached before signing in, and sends them once there is a session', async () => {
    milestone('first_analysis');
    await reportActivity();
    expect(sent).toEqual([]);
    expect(pendingMilestones()).toEqual(['first_analysis']);

    auth.isAuthenticated = true;
    auth.account = { id: 'acc-1' };
    answer = { recorded: ['first_analysis', 'first_save'] };
    milestone('first_save');
    await reportActivity();

    expect(sent).toEqual([{ path: '/api/v1/marketing/activity', body: { milestones: ['first_analysis', 'first_save'], attribution: {}, page: '/app/basic' } }]);
    expect(pendingMilestones()).toEqual([]);
    expect(firstSave).toHaveBeenCalledExactlyOnceWith('acc-1');
  });

  it('reports the day once, and a milestone the backend had already seen sends no pixel event', async () => {
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-2' };
    answer = { recorded: [] };
    await reportActivity();
    await reportActivity();
    expect(sent).toHaveLength(1);

    milestone('first_save');
    await reportActivity();
    expect(sent).toHaveLength(2);
    expect(firstSave).not.toHaveBeenCalled();
  });
});

describe('activation', () => {
  it('sends the pixel\'s Activation once the server answers it, saying what activated the account', async () => {
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-4' };
    answer = { recorded: ['first_tutorial', 'activation'] };
    milestone('first_tutorial');
    await reportActivity();

    expect(sent.at(-1)?.body).toMatchObject({ milestones: ['first_tutorial'] });
    expect(activation).toHaveBeenCalledExactlyOnceWith('acc-4', 'tutorial');
  });

  it('a solve that activates says so, and a later report without activation sends nothing', async () => {
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-5' };
    answer = { recorded: ['first_analysis', 'activation'] };
    milestone('first_analysis');
    await reportActivity();
    expect(activation).toHaveBeenCalledExactlyOnceWith('acc-5', 'solve');

    answer = { recorded: ['first_tutorial'] };
    milestone('first_tutorial');
    await reportActivity();
    expect(activation).toHaveBeenCalledTimes(1);
  });

  it('the four milestones the browser reports go in one call', async () => {
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-6' };
    answer = { recorded: [] };
    for (const m of ['first_analysis', 'first_save', 'first_export', 'first_tutorial'] as const) milestone(m);
    await reportActivity();
    const lists = sent.map((s) => (s.body as { milestones: string[] }).milestones);
    expect(lists.flat().sort()).toEqual(['first_analysis', 'first_export', 'first_save', 'first_tutorial']);
    expect(lists.every((l) => l.length <= 4)).toBe(true);
  });
});

describe('the first analysis', () => {
  it('a solve the app started (an example opening) is not the person\'s first analysis; a failed one still uses up the skip', async () => {
    const { analysisFinished, skipNextAnalysis } = await import('../activity.svelte');
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-3' };
    answer = { recorded: ['first_analysis'] };

    skipNextAnalysis();
    analysisFinished(false);
    analysisFinished(false);
    await reportActivity();
    expect(sent.flatMap((s) => (s.body as { milestones: string[] }).milestones)).toEqual([]);

    analysisFinished(true);
    await reportActivity();
    expect(sent.at(-1)!.body).toMatchObject({ milestones: ['first_analysis'] });
  });
});

describe('what is already recorded', () => {
  it('a milestone the backend recorded is not sent again from this page, and nothing is written to the device', async () => {
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-5' };
    answer = { recorded: ['first_export'] };
    milestone('first_export');
    await reportActivity();
    expect(store.size).toBe(0);

    const calls = sent.length;
    milestone('first_export');
    await reportActivity();
    expect(sent).toHaveLength(calls);
  });

  it('an analysis the app started is not the person\'s however long it takes', async () => {
    const { analysisFinished, skipNextAnalysis } = await import('../activity.svelte');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const startedAt = Date.now();
      skipNextAnalysis();
      vi.setSystemTime(startedAt + 120_000);
      expect(analysisFinished(true, startedAt)).toBe(false);
      expect(analysisFinished(true, Date.now())).toBe(true);
      expect(analysisFinished(false, Date.now())).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a skip the app asked for expires if its solve never finishes', async () => {
    const { analysisFinished, skipNextAnalysis } = await import('../activity.svelte');
    auth.isAuthenticated = true;
    auth.account = { id: 'acc-6' };
    answer = { recorded: ['first_analysis'] };
    skipNextAnalysis(0);
    analysisFinished(true, 31_000);
    await reportActivity();
    expect(sent.at(-1)!.body).toMatchObject({ milestones: ['first_analysis'] });
  });
});

describe('the day', () => {
  it('is the Buenos Aires day, not the UTC one', async () => {
    const { today } = await import('../activity.svelte');
    expect(today(Date.UTC(2026, 10, 5, 2, 59))).toBe('2026-11-04');
    expect(today(Date.UTC(2026, 10, 5, 3, 0))).toBe('2026-11-05');
  });
});
