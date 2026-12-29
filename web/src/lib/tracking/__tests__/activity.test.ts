import { describe, it, expect, vi, beforeEach } from 'vitest';

type Account = { id: string; consents?: { usage_analytics: boolean } };
const auth = { isAuthenticated: false, account: null as Account | null, epoch: 0 };
const consent = { granted: true, listener: null as ((c: string) => void) | null };
type Call = { path: string; body: unknown; as: string | null; signal?: AbortSignal; resend?: () => boolean };
const sent: Call[] = [];
let answer: { recorded: string[] } = { recorded: [] };
let respond: ((call: Call) => Promise<unknown>) | null = null;
const firstSave = vi.fn();
const activation = vi.fn();

vi.mock('../../features', () => ({ accounts: () => true }));
vi.mock('../../store/auth.svelte', () => ({ authStore: auth }));
vi.mock('../../telemetry/consent.svelte', () => ({
  usageConsent: {
    get granted() { return consent.granted; },
    onChange: (l: (c: string) => void) => { consent.listener = l; return () => {}; },
  },
}));
vi.mock('../../api/client', () => ({
  request: vi.fn(async (_m: string, path: string, opts: { body: unknown; signal?: AbortSignal; resend?: () => boolean }) => {
    const call = { path, body: opts.body, as: auth.account?.id ?? null, signal: opts.signal, resend: opts.resend };
    sent.push(call);
    if (respond) return respond(call);
    return { data: answer };
  }),
}));
vi.mock('../tracking', () => ({ tracking: { firstSave, activation } }));

const { milestone, reportActivity, pendingMilestones, resetActivityForTests } = await import('../activity.svelte');

const store = new Map<string, string>();

function signIn(id: string, usage = true): void {
  if (auth.account?.id !== id) auth.epoch++;
  auth.isAuthenticated = true;
  auth.account = { id, consents: { usage_analytics: usage } };
}
function signOut(): void {
  auth.epoch++;
  auth.isAuthenticated = false;
  auth.account = null;
}
function choose(choice: 'granted' | 'denied' | 'undecided'): void {
  consent.granted = choice === 'granted';
  consent.listener?.(choice);
}
const milestonesSent = () => sent.flatMap((s) => (s.body as { milestones: string[] }).milestones);

/** The next request waits until told what to answer. */
function hold(): { settle: (recorded: string[]) => void; fail: () => void } {
  let settle!: (r: string[]) => void;
  let fail!: () => void;
  respond = () => new Promise((resolve, reject) => {
    respond = null;
    settle = (recorded) => resolve({ data: { recorded } });
    fail = () => reject(new Error('offline'));
  });
  return { settle: (r) => settle(r), fail: () => fail() };
}

beforeEach(() => {
  signOut();
  consent.granted = true;
  resetActivityForTests();
  sent.length = 0;
  respond = null;
  answer = { recorded: [] };
  store.clear();
  firstSave.mockClear();
  activation.mockClear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal('location', { pathname: '/app/basic', search: '' });
  vi.stubGlobal('document', { cookie: '' });
});

describe('account activity', () => {
  it('sends a milestone reached with a session and permission, and the pixel event the server answers', async () => {
    signIn('acc-1');
    answer = { recorded: ['first_save'] };
    milestone('first_save');
    await reportActivity();
    expect(sent.map(({ path, body }) => ({ path, body }))).toEqual([{ path: '/api/v1/marketing/activity', body: { milestones: ['first_save'], attribution: {}, page: '/app/basic' } }]);
    expect(pendingMilestones()).toEqual([]);
    expect(firstSave).toHaveBeenCalledExactlyOnceWith('acc-1');
  });

  it('reports the day once, and a milestone the backend had already seen sends no pixel event', async () => {
    signIn('acc-2');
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
    signIn('acc-4');
    answer = { recorded: ['first_tutorial', 'activation'] };
    milestone('first_tutorial');
    await reportActivity();

    expect(sent.at(-1)?.body).toMatchObject({ milestones: ['first_tutorial'] });
    expect(activation).toHaveBeenCalledExactlyOnceWith('acc-4', 'tutorial');
  });

  it('a solve that activates says so, and a later report without activation sends nothing', async () => {
    signIn('acc-5');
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
    signIn('acc-6');
    answer = { recorded: [] };
    for (const m of ['first_analysis', 'first_save', 'first_export', 'first_tutorial'] as const) milestone(m);
    await reportActivity();
    const lists = sent.map((s) => (s.body as { milestones: string[] }).milestones);
    expect(lists.flat().sort()).toEqual(['first_analysis', 'first_export', 'first_save', 'first_tutorial']);
    expect(lists.every((l) => l.length <= 4)).toBe(true);
  });
});

describe('what is never kept nor sent', () => {
  it('a milestone reached without a session is not kept for whoever signs in, with or without permission', async () => {
    milestone('first_tutorial');
    expect(pendingMilestones()).toEqual([]);
    signIn('denied', false);
    await reportActivity();
    expect(sent).toEqual([]);
    signIn('accepted');
    await reportActivity();
    expect(sent.map((s) => s.as)).toEqual(['accepted']);
    expect(milestonesSent()).toEqual([]);
  });

  it('nothing before accepting is recovered after accepting, whether the browser or the account had not', async () => {
    signIn('acc-1', false);
    milestone('first_export');
    signIn('acc-1');
    await reportActivity();
    choose('denied');
    milestone('first_save');
    choose('granted');
    await reportActivity();
    expect(milestonesSent()).toEqual([]);

    milestone('first_export');
    await reportActivity();
    expect(milestonesSent()).toEqual(['first_export']);
  });

  it('one that failed under A does not go out under B, nor under A again after signing out', async () => {
    signIn('a');
    respond = async () => { throw new Error('offline'); };
    milestone('first_export');
    await reportActivity();
    expect(pendingMilestones()).toEqual(['first_export']);
    respond = null;
    sent.length = 0;

    signIn('b');
    await reportActivity();
    signOut();
    signIn('a');
    await reportActivity();
    expect(sent.map((s) => s.as)).toEqual(['b', 'a']);
    expect(milestonesSent()).toEqual([]);
  });

  it('one that failed is retried for the same account, session and permission', async () => {
    signIn('a');
    respond = async () => { throw new Error('offline'); };
    milestone('first_export');
    await reportActivity();
    respond = null;
    sent.length = 0;
    await reportActivity();
    expect(milestonesSent()).toEqual(['first_export']);
  });

  const changes: [string, () => void][] = [
    ['signing out', signOut],
    ['another account', () => signIn('b')],
    ['signing out and in again', () => { signOut(); signIn('a'); }],
    ['withdrawing the permission', () => choose('denied')],
    ['withdrawing it and accepting again', () => { choose('denied'); choose('granted'); }],
    ['an erasure', () => { signOut(); choose('undecided'); }],
    ['the account withdrawing it', () => signIn('a', false)],
  ];

  it.each(changes)('an answer that arrives after %s emits no conversion and records nothing', async (_name, change) => {
    signIn('a');
    const held = hold();
    milestone('first_save');
    const done = reportActivity();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    change();
    held.settle(['first_save', 'activation']);
    await done;
    expect(firstSave).not.toHaveBeenCalled();
    expect(activation).not.toHaveBeenCalled();
    expect(pendingMilestones()).toEqual([]);
    expect(sent[0].resend?.()).toBe(false);
  });

  it.each(changes)('a failure that arrives after %s is not queued again', async (_name, change) => {
    signIn('a');
    const held = hold();
    milestone('first_save');
    const done = reportActivity();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    change();
    held.fail();
    await done;
    await reportActivity();
    expect(pendingMilestones()).toEqual([]);
    expect(milestonesSent()).toEqual(['first_save']);
  });

  it('withdrawing the permission cancels the request under way at once', async () => {
    signIn('a');
    const held = hold();
    milestone('first_save');
    const done = reportActivity();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    choose('denied');
    expect(sent[0].signal?.aborted).toBe(true);
    held.fail();
    await done;
  });
});

describe('the first analysis', () => {
  it('a solve the app started (an example opening) is not the person\'s first analysis; a failed one still uses up the skip', async () => {
    const { analysisFinished, skipNextAnalysis } = await import('../activity.svelte');
    signIn('acc-3');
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
    signIn('acc-5');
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
    signIn('acc-6');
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
