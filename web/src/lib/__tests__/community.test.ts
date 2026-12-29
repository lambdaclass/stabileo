import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryLabel, parseCommunity, SIGNUP_OPENED, sliceFromOpening, sliceGrowth } from '../community';

const body = {
  data: {
    accounts: 83,
    located: 80,
    geo: 'ready',
    countries: [{ country: 'BR', count: 14 }, { country: 'AR', count: 13 }],
    cities: [{ country: 'AR', city: 'La Plata', lat: -34.92, lon: -57.95, count: 3 }],
    growth: [
      { date: '2026-11-01', total: 10 },
      { date: '2026-12-03', total: 83 },
    ],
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
      growth: [
        { date: '2026-11-01', total: 10 },
        { date: '2026-12-03', total: 83 },
      ],
    });
  });

  it('drops malformed rows and keeps the rest, defaulting missing growth to []', () => {
    const parsed = parseCommunity({
      data: {
        ...body.data,
        countries: [{ country: 'BR', count: 'x' }, { country: 'AR', count: 13 }],
        cities: [{ country: 'AR', lat: null, lon: 1, count: 3 }],
        growth: [
          { date: 'bad-date', total: 5 },
          { date: '2026-02-30', total: 8 },
          { date: '2026-12-01', total: -1 },
          { date: '2026-12-02', total: 50.5 },
          { date: '2026-12-02', total: 50 },
          { date: '2026-12-02', total: 52 },
          { date: '2026-12-03', total: 40 },
        ],
      },
    });
    expect(parsed?.countries).toEqual([{ country: 'AR', count: 13 }]);
    expect(parsed?.cities).toEqual([]);
    expect(parsed?.growth).toEqual([{ date: '2026-12-02', total: 50 }]);

    const legacy = { ...body.data } as Record<string, unknown>;
    delete legacy.growth;
    expect(parseCommunity({ data: legacy })?.growth).toEqual([]);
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

describe('sliceGrowth', () => {
  const series = [
    { date: '2026-10-01', total: 20 },
    { date: '2026-11-01', total: 120 },
    { date: '2026-11-15', total: 260 },
    { date: '2026-12-01', total: 500 },
    { date: '2026-12-07', total: 760 },
  ];

  it('computes 30-day growth and per-point deltas accurately', () => {
    const all = sliceGrowth(series, 'all');
    expect(all.spanDays).toBe(67);
    expect(all.recentWindow).toBe('30d');
    // Baseline at or before 2026-11-07 is 2026-11-01 (120) -> 760 - 120 = 640
    expect(all.recentAdded).toBe(640);
    expect(all.deltas).toEqual([0, 100, 140, 240, 260]);

    const last30 = sliceGrowth(series, '30d');
    expect(last30.points.map((p) => p.date)).toEqual(['2026-11-15', '2026-12-01', '2026-12-07']);
    // First point in 30d window diffs against the previous point in full series (120 -> 260 = +140)
    expect(last30.deltas).toEqual([140, 240, 260]);
  });

  it('uses 7d window when span is between 7 and 29 days, and handles empty series', () => {
    const short = [
      { date: '2026-11-28', total: 5 },
      { date: '2026-12-07', total: 42 },
    ];
    const s = sliceGrowth(short, 'all');
    expect(s.recentWindow).toBe('7d');
    expect(s.recentAdded).toBe(37);
    expect(sliceGrowth([], 'all').points).toEqual([]);
  });

  it('keeps at least two points when slicing a sparse series to 30d or 90d', () => {
    const sparse = [
      { date: '2026-06-01', total: 10 },
      { date: '2026-10-01', total: 25 },
      { date: '2026-12-07', total: 40 },
    ];
    const last30 = sliceGrowth(sparse, '30d');
    expect(last30.points).toEqual([
      { date: '2026-10-01', total: 25 },
      { date: '2026-12-07', total: 40 },
    ]);
  });
});

describe('sliceFromOpening', () => {
  const live = [
    { date: '2026-10-26', total: 1 },
    { date: '2026-11-10', total: 4 },
    { date: '2026-11-19', total: 5 },
    { date: '2026-11-20', total: 8 },
    { date: '2026-11-21', total: 18 },
    { date: '2026-12-10', total: 969 },
  ];

  it('starts the drawn series on the day sign-up opened, and counts each day and the last 30 days from the whole series', () => {
    const drawn = sliceFromOpening(live, 'all');
    expect(drawn.points).toEqual(live.slice(3));
    expect(drawn.deltas).toEqual([3, 10, 951]);
    expect(drawn.spanDays).toBe(20);
    expect(drawn.recentWindow).toBe('30d');
    expect(drawn.recentAdded).toBe(965);
  });

  it('keeps the span since the opening in every range, so the range buttons stay', () => {
    const long = [{ date: '2026-10-01', total: 2 }, { date: '2026-11-25', total: 30 }, { date: '2027-03-01', total: 900 }, { date: '2027-03-20', total: 1000 }];
    for (const range of ['all', '90d', '30d'] as const) expect(sliceFromOpening(long, range).spanDays, range).toBe(120);
    expect(sliceFromOpening(long, '30d').points).toEqual(long.slice(2));
    expect(sliceFromOpening(long, '30d').deltas).toEqual([870, 100]);
  });

  it('opens on a point of its own, holding the accounts made before it, when the series has none that day', () => {
    const drawn = sliceFromOpening([{ date: '2026-11-10', total: 4 }, { date: '2026-11-24', total: 52 }], 'all');
    expect(drawn.points).toEqual([{ date: SIGNUP_OPENED, total: 4 }, { date: '2026-11-24', total: 52 }]);
    expect(drawn.deltas).toEqual([0, 48]);
    expect(drawn.spanDays).toBe(4);
  });

  it('draws whole a series that starts on or after the opening, one that ends before it, and an empty one', () => {
    for (const series of [[{ date: '2026-11-25', total: 60 }, { date: '2026-12-01', total: 90 }], [{ date: '2026-10-01', total: 2 }, { date: '2026-11-01', total: 3 }], []]) {
      expect(sliceFromOpening(series, 'all')).toEqual(sliceGrowth(series, 'all'));
    }
  });
});
