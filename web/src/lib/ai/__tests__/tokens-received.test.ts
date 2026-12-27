import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { auth, usage, service } = vi.hoisted(() => ({ auth: { account: null as { id: string } | null }, usage: vi.fn(), service: { account: null as unknown, refresh: vi.fn() } }));
vi.mock('../../store/auth.svelte', () => ({ authStore: auth }));
vi.mock('../service.svelte', () => ({ aiService: service }));
vi.mock('../../api/ai', () => ({ aiApi: { usage } }));

import { RECHECK_MS, tokensReceived } from '../tokens-received.svelte';
import { SEEN_KEY } from '../tokens-seen';

const granted = (id: string, tokens = 500) => ({ id, kind: 'admin_grant', amount_micros: tokens * 10_000, balance_after_micros: tokens * 10_000, ai_request_id: null, inserted_at: '2026-12-26T12:00:00Z' });
const answers = (...entries: unknown[]) => usage.mockResolvedValue({ data: entries, total: entries.length });

let store: Map<string, string>;
let clock = 0;
const later = () => (clock += RECHECK_MS);

beforeEach(async () => {
  store = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  auth.account = { id: 'ada' };
  answers();
  await tokensReceived.check('ada', later());
  usage.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  service.account = null;
  service.refresh.mockReset();
});

describe('asking whether tokens arrived', () => {
  it('tells of them once, and again only of a later grant', async () => {
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBe(5_000_000);
    tokensReceived.close();
    expect(tokensReceived.micros).toBeNull();
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBeNull();
    answers(granted('g2', 100), granted('g1'));
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBe(1_000_000);
  });

  it('waits between two questions, but not for another account', async () => {
    const now = later();
    await tokensReceived.check('ada', now);
    await tokensReceived.check('ada', now + RECHECK_MS - 1);
    expect(usage).toHaveBeenCalledTimes(1);
    auth.account = { id: 'bob' };
    await tokensReceived.check('bob', now + 1);
    expect(usage).toHaveBeenCalledTimes(2);
  });

  it('never shows one account what another was given', async () => {
    let answer!: (v: unknown) => void;
    usage.mockReturnValue(new Promise((r) => (answer = r)));
    const asking = tokensReceived.check('ada', later());
    auth.account = { id: 'bob' };
    answer({ data: [granted('g1')], total: 1 });
    await asking;
    expect(tokensReceived.micros).toBeNull();

    auth.account = { id: 'ada' };
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBe(5_000_000);
    auth.account = null;
    expect(tokensReceived.micros).toBeNull();
  });

  it('remembers what each account saw on a shared browser', async () => {
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    tokensReceived.close();
    auth.account = { id: 'bob' };
    answers(granted('g9'));
    await tokensReceived.check('bob', later());
    tokensReceived.close();
    expect(JSON.parse(store.get(SEEN_KEY)!)).toEqual({ ada: 'g1', bob: 'g9' });
  });

  it('is silent when the question fails, and asks again without waiting', async () => {
    const now = later();
    usage.mockRejectedValueOnce(new Error('offline'));
    await expect(tokensReceived.check('ada', now)).resolves.toBeUndefined();
    expect(tokensReceived.micros).toBeNull();
    answers(granted('g1'));
    await tokensReceived.check('ada', now + 1);
    expect(tokensReceived.micros).toBe(5_000_000);
  });

  it.each(['not json', '[]', 'null', '3'])('works over a stored value it cannot read: %s', async (broken) => {
    store.set(SEEN_KEY, broken);
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBe(5_000_000);
    tokensReceived.close();
    expect(JSON.parse(store.get(SEEN_KEY)!)).toEqual({ ada: 'g1' });
  });

  it('closes even where the browser refuses to store', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } });
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    expect(tokensReceived.micros).toBe(5_000_000);
    expect(() => tokensReceived.close()).not.toThrow();
    expect(tokensReceived.micros).toBeNull();
  });

  it('asks when the person comes back to the tab, and not once it is stopped', async () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    vi.stubGlobal('document', doc);
    vi.spyOn(Date, 'now').mockImplementation(later);
    const stop = tokensReceived.watch('ada');
    expect(usage, 'a hidden tab asks nothing').not.toHaveBeenCalled();
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(usage).toHaveBeenCalledTimes(1);
    stop();
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(usage).toHaveBeenCalledTimes(1);
  });

  it('brings the balance of an open assistant up to date, and leaves a closed one alone', async () => {
    answers(granted('g1'));
    await tokensReceived.check('ada', later());
    expect(service.refresh).not.toHaveBeenCalled();
    service.account = { balance_micros: 0 };
    await tokensReceived.check('ada', later());
    expect(service.refresh).toHaveBeenCalledTimes(1);
  });
});
