/** The real session, permission and API client under the activity queue, with only the network intercepted. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Account, Session } from '../../api/auth';

vi.mock('../../features', async (original) => ({ ...(await original<object>()), accounts: () => true }));

const person = (id: string, usage: boolean) => ({
  id, email: `${id}@example.invalid`, name: id, company: null, job_title: null, country: null, locale: 'es', email_verified_at: null,
  inserted_at: '2026-12-01T12:00:00Z', consents: { usage_analytics: usage, usage_analytics_decided: true, model_research: false },
}) as unknown as Account;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (recorded: string[]) => json(200, { data: { recorded } });

let storage: Map<string, string>;
let activity: { milestones: string[]; auth: string | undefined }[];
let answers: (() => Response | Promise<Response>)[];
let sessions: Map<string, Session>;
let onStorage: ((e: { key: string | null; newValue: string | null }) => void)[];
let events: string[];

const session = (account: Account): Session => ({ access_token: `access-${account.id}`, refresh_token: `refresh-${account.id}`, expires_in: 900, account });

/** What another tab does to the shared storage, and what the browser tells this one. */
function elsewhere(key: string, value: string | null): void {
  if (value === null) storage.delete(key);
  else storage.set(key, value);
  for (const l of onStorage) l({ key, newValue: value });
}

async function load() {
  vi.resetModules();
  const { authStore } = await import('../../store/auth.svelte');
  const { usageConsent } = await import('../../telemetry/consent.svelte');
  const queue = await import('../activity.svelte');
  const { tracking } = await import('../tracking');
  events = [];
  vi.spyOn(tracking, 'firstSave').mockImplementation(async (id) => void events.push(`first_save ${id}`));
  vi.spyOn(tracking, 'activation').mockImplementation(async (id) => void events.push(`activation ${id}`));
  const signIn = async (account: Account) => {
    sessions.set('exchange', session(account));
    await authStore.signInWithGoogle(() => ({ answer: Promise.resolve({ code: 'c', verifier: 'v' }), cancel: () => {} })).result;
  };
  return { authStore, usageConsent, signIn, ...queue };
}

beforeEach(() => {
  storage = new Map();
  activity = [];
  answers = [];
  sessions = new Map();
  onStorage = [];
  const localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, String(v)),
    removeItem: (k: string) => void storage.delete(k),
  };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', { localStorage, addEventListener: (type: string, l: never) => { if (type === 'storage') onStorage.push(l); } });
  vi.stubGlobal('location', { pathname: '/app/basic', search: '' });
  vi.stubGlobal('document', { cookie: '' });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('/google/exchange')) return json(200, sessions.get('exchange'));
    if (pathname.endsWith('/refresh')) {
      const next = sessions.get((JSON.parse(String(init.body)) as { refresh_token: string }).refresh_token);
      return next ? json(200, next) : json(401, { error: 'refresh_failed', message: 'no' });
    }
    if (pathname.endsWith('/logout')) return new Response(null, { status: 204 });
    if (!pathname.endsWith('/marketing/activity')) throw new Error(`unexpected ${pathname}`);
    activity.push({ milestones: (JSON.parse(String(init.body)) as { milestones: string[] }).milestones, auth: (init.headers as Record<string, string>).Authorization });
    return (answers.shift() ?? (() => ok([])))();
  }));
});

afterEach(() => vi.unstubAllGlobals());

const A = person('a', true);
const B = person('b', true);
const REFUSED = person('refused', false);

describe('activity across sessions, on the wire', () => {
  it('a tutorial finished signed out reaches nobody: neither who refused nor who accepted', async () => {
    const { milestone, reportActivity, signIn, authStore } = await load();
    milestone('first_tutorial');
    await signIn(REFUSED);
    await reportActivity();
    expect(activity).toEqual([]);
    await authStore.logout();
    storage.delete('stabileo-usage-consent');
    const next = await load();
    await next.signIn(B);
    await next.reportActivity();
    expect(activity).toEqual([{ milestones: [], auth: 'Bearer access-b' }]);
  });

  it('an export that failed under A never goes out under B; B\'s own does, with its conversion', async () => {
    const { milestone, reportActivity, signIn, authStore } = await load();
    await signIn(A);
    const offline = () => { throw new Error('offline'); };
    answers = [offline, offline];
    milestone('first_export');
    await reportActivity();
    expect(activity).toHaveLength(2);
    await authStore.logout();
    await signIn(B);
    await reportActivity();
    expect(activity.filter((c) => c.auth === 'Bearer access-b')).toEqual([{ milestones: [], auth: 'Bearer access-b' }]);

    answers = [() => ok(['first_save'])];
    milestone('first_save');
    await reportActivity();
    expect(activity.at(-1)).toEqual({ milestones: ['first_save'], auth: 'Bearer access-b' });
    expect(events).toEqual(['first_save b']);
  });

  it('when another tab signed in as B, A\'s refused request is not sent again as B', async () => {
    const { milestone, reportActivity, signIn, authStore } = await load();
    await signIn(A);
    sessions.set('refresh-b', session(B));
    storage.set('stabileo-refresh-token', 'refresh-b');
    answers = [() => json(401, { error: 'invalid_token', message: 'no' })];
    milestone('first_save');
    await reportActivity();
    expect(authStore.account?.id).toBe('b');
    expect(activity).toEqual([{ milestones: ['first_save'], auth: 'Bearer access-a' }, { milestones: [], auth: 'Bearer access-b' }]);
    expect(events).toEqual([]);
  });

  it('a renewed session of the same account does send it again', async () => {
    const { milestone, reportActivity, signIn } = await load();
    await signIn(A);
    sessions.set('refresh-a', { ...session(A), access_token: 'access-a2' });
    answers = [() => json(401, { error: 'invalid_token', message: 'no' }), () => ok(['first_save'])];
    milestone('first_save');
    await reportActivity();
    expect(activity.map((c) => c.auth)).toEqual(['Bearer access-a', 'Bearer access-a2']);
    expect(events).toEqual(['first_save a']);
  });

  it.each([
    ['signing out', () => elsewhere('stabileo-refresh-token', null)],
    ['refusing usage', () => elsewhere('stabileo-usage-consent', JSON.stringify({ choice: 'denied' }))],
  ])('%s in another tab silences the answer under way and empties the queue here', async (_name, act) => {
    const { milestone, reportActivity, pendingMilestones, signIn } = await load();
    await signIn(A);
    let release!: () => void;
    answers = [() => new Promise<Response>((resolve) => { release = () => resolve(ok(['first_save', 'activation'])); })];
    milestone('first_save');
    const done = reportActivity();
    await vi.waitFor(() => expect(activity).toHaveLength(1));
    act();
    milestone('first_export');
    release();
    await done;
    await reportActivity();
    expect(events).toEqual([]);
    expect(pendingMilestones()).toEqual([]);
    expect(activity).toHaveLength(1);
  });
});
