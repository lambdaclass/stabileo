import { afterEach, describe, expect, it, vi } from 'vitest';
import { challengeOf, connectOpenRouter, openRouterKeyUrl, OpenRouterConnectError, OPENROUTER_CHANNEL } from '../openrouter-connect';

interface FakePopup { location: { href: string }; close: ReturnType<typeof vi.fn> }

function fakeWindow(popup: FakePopup | null) {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const win = {
    location: { origin: 'https://stabileo.test' },
    open: vi.fn(() => popup),
    addEventListener: (type: string, fn: (e: unknown) => void) => { (listeners[type] ??= []).push(fn); },
    removeEventListener: (type: string, fn: (e: unknown) => void) => { listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn); },
  };
  const post = (data: unknown, origin = 'https://stabileo.test') => {
    for (const fn of [...(listeners.message ?? [])]) fn({ origin, data });
  };
  return { win: win as unknown as Window, post, listeners };
}

async function opened(popup: FakePopup): Promise<URL> {
  await vi.waitFor(() => expect(popup.location.href).not.toBe(''));
  return new URL(popup.location.href);
}

const okFetch = (key = 'sk-or-v1-new') => vi.fn(async () => new Response(JSON.stringify({ key }), { status: 200 }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('connecting an OpenRouter account', () => {
  it('opens OpenRouter with an S256 challenge of a verifier that stays here, and this site as the callback', async () => {
    const popup: FakePopup = { location: { href: '' }, close: vi.fn() };
    const { win, post } = fakeWindow(popup);
    const fetcher = okFetch();
    const attempt = connectOpenRouter(win, fetcher as unknown as typeof fetch);

    const url = await opened(popup);
    expect(url.origin + url.pathname).toBe('https://openrouter.ai/auth');
    expect(url.searchParams.get('callback_url')).toBe('https://stabileo.test/openrouter-callback.html');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const state = url.searchParams.get('state')!;
    expect(state.length).toBeGreaterThan(10);

    post({ type: OPENROUTER_CHANNEL, code: 'code-1', state });
    await expect(attempt.key).resolves.toBe('sk-or-v1-new');

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [exchangeUrl, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(exchangeUrl).toBe('https://openrouter.ai/api/v1/auth/keys');
    const body = JSON.parse(String(init.body));
    expect(body.code).toBe('code-1');
    expect(body.code_challenge_method).toBe('S256');
    expect(await challengeOf(body.code_verifier)).toBe(url.searchParams.get('code_challenge'));
    expect(popup.location.href).not.toContain(body.code_verifier);
  });

  it('NEGATIVE: a code carrying another attempt\'s state, or from another origin, is ignored', async () => {
    const popup: FakePopup = { location: { href: '' }, close: vi.fn() };
    const { win, post } = fakeWindow(popup);
    const fetcher = okFetch();
    const attempt = connectOpenRouter(win, fetcher as unknown as typeof fetch);
    const state = (await opened(popup)).searchParams.get('state')!;

    post({ type: OPENROUTER_CHANNEL, code: 'stolen', state: 'someone-else' });
    post({ type: OPENROUTER_CHANNEL, code: 'stolen', state }, 'https://evil.test');
    post({ type: 'stabileo-oauth', code: 'stolen', state });
    expect(fetcher).not.toHaveBeenCalled();

    post({ type: OPENROUTER_CHANNEL, code: 'mine', state });
    await expect(attempt.key).resolves.toBe('sk-or-v1-new');
    expect(JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body)).code).toBe('mine');
  });

  it('NEGATIVE: a denial, a refused exchange and an answer without a key all fail without a key', async () => {
    const denied: FakePopup = { location: { href: '' }, close: vi.fn() };
    const a = fakeWindow(denied);
    const first = connectOpenRouter(a.win, okFetch() as unknown as typeof fetch);
    a.post({ type: OPENROUTER_CHANNEL, error: 'denied', state: (await opened(denied)).searchParams.get('state') });
    await expect(first.key).rejects.toMatchObject({ code: 'denied' });

    for (const fetcher of [vi.fn(async () => new Response('{}', { status: 403 })), vi.fn(async () => new Response('{}', { status: 200 })), vi.fn(async () => { throw new TypeError('offline'); })]) {
      const popup: FakePopup = { location: { href: '' }, close: vi.fn() };
      const b = fakeWindow(popup);
      const attempt = connectOpenRouter(b.win, fetcher as unknown as typeof fetch);
      b.post({ type: OPENROUTER_CHANNEL, code: 'c', state: (await opened(popup)).searchParams.get('state') });
      await expect(attempt.key).rejects.toBeInstanceOf(OpenRouterConnectError);
    }
  });

  it('a blocked window and a cancelled attempt fail with their own codes', async () => {
    const blocked = connectOpenRouter(fakeWindow(null).win);
    await expect(blocked.key).rejects.toMatchObject({ code: 'popup_blocked' });

    const popup: FakePopup = { location: { href: '' }, close: vi.fn() };
    const { win, listeners } = fakeWindow(popup);
    const attempt = connectOpenRouter(win, okFetch() as unknown as typeof fetch);
    attempt.cancel();
    await expect(attempt.key).rejects.toMatchObject({ code: 'cancelled' });
    expect(popup.close).toHaveBeenCalled();
    expect(listeners.message).toEqual([]);
  });

  it('links to the key\'s page by the SHA-256 of the key, never the key', async () => {
    const url = await openRouterKeyUrl('sk-or-v1-secret');
    expect(url).toMatch(/^https:\/\/openrouter\.ai\/keys\/[0-9a-f]{64}$/);
    expect(url).not.toContain('sk-or');
  });
});
