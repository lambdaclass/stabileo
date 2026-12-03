import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryLabel, parseCommunity } from '../community';

const body = {
  data: {
    accounts: 83,
    located: 80,
    geo: 'ready',
    countries: [{ country: 'BR', count: 14 }, { country: 'AR', count: 13 }],
    cities: [{ country: 'AR', city: 'La Plata', lat: -34.92, lon: -57.95, count: 3 }],
    updated_at: '2026-12-03T22:32:36Z',
  },
};

describe('parseCommunity', () => {
  it('reads the backend answer', () => {
    expect(parseCommunity(body)).toEqual({
      accounts: 83,
      located: 80,
      geo: 'ready',
      countries: [{ country: 'BR', count: 14 }, { country: 'AR', count: 13 }],
      cities: [{ country: 'AR', city: 'La Plata', lat: -34.92, lon: -57.95, count: 3 }],
    });
  });

  it('drops malformed rows and keeps the rest', () => {
    const parsed = parseCommunity({ data: { ...body.data, countries: [{ country: 'BR', count: 'x' }, { country: 'AR', count: 13 }], cities: [{ country: 'AR', lat: null, lon: 1, count: 3 }] } });
    expect(parsed?.countries).toEqual([{ country: 'AR', count: 13 }]);
    expect(parsed?.cities).toEqual([]);
  });

  it.each([null, {}, { data: null }, { data: { accounts: '83', countries: [], cities: [] } }, { error: 'not_found' }])('rejects %j', (raw) => {
    expect(parseCommunity(raw)).toBeNull();
  });

  it('reads an unknown location status as off', () => {
    expect(parseCommunity({ data: { ...body.data, geo: 'weird' } })?.geo).toBe('off');
  });
});

describe('loadCommunity', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('asks the backend once and shares the answer', async () => {
    vi.stubGlobal('window', {});
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(body) });
    vi.stubGlobal('fetch', fetch);
    const { loadCommunity } = await import('../community');
    const [a, b] = await Promise.all([loadCommunity(), loadCommunity()]);
    expect(a?.accounts).toBe(83);
    expect(b).toBe(a);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/community$/);
  });

  it('answers null when the backend fails, and asks again next time', async () => {
    vi.stubGlobal('window', {});
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: false, json: () => Promise.resolve({}) });
    vi.stubGlobal('fetch', fetch);
    const { loadCommunity } = await import('../community');
    expect(await loadCommunity()).toBeNull();
    expect(await loadCommunity()).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('asks again once the answer is five minutes old, and after 15 s while places are loading', async () => {
    vi.stubGlobal('window', {});
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const loading = { data: { ...body.data, geo: 'loading', countries: [], cities: [] } };
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(loading) })
      .mockResolvedValue({ ok: true, json: () => Promise.resolve(body) });
    vi.stubGlobal('fetch', fetch);
    const { loadCommunity } = await import('../community');
    expect((await loadCommunity())?.geo).toBe('loading');
    clock.mockReturnValue(1_014_000);
    expect((await loadCommunity())?.geo).toBe('loading');
    clock.mockReturnValue(1_016_000);
    expect((await loadCommunity())?.geo).toBe('ready');
    clock.mockReturnValue(1_016_000 + 299_000);
    await loadCommunity();
    expect(fetch).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(1_016_000 + 301_000);
    await loadCommunity();
    expect(fetch).toHaveBeenCalledTimes(3);
    clock.mockRestore();
  });

  it('does not ask while the site is being prerendered', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('window', { __prerenderCapture: true });
    const { loadCommunity } = await import('../community');
    expect(await loadCommunity()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('countryLabel', () => {
  it('names a country in the reader’s language', () => {
    expect(countryLabel('AR', 'en')).toBe('Argentina');
    expect(countryLabel('DE', 'es')).toBe('Alemania');
  });
});
