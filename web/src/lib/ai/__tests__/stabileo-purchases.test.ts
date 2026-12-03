import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOUNT = { balance_micros: 0, providers: [{ id: 'anthropic', models: ['claude-opus-5-5'] }], max_output_tokens: 64000, purchases: { enabled: true, amounts_cents: [500, 1000] } };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const payment = (status: string) => ({ id: 'pay-1', source: 'stripe', amount_cents: 1000, currency: 'usd', status, refunded_cents: 0, paid_at: null, inserted_at: '2026-12-02T12:00:00Z' });

async function service() {
  vi.resetModules();
  const { aiService } = await import('../service.svelte');
  const { setAuthHooks } = await import('../../api/client');
  setAuthHooks({ accessToken: () => 'access-1', refresh: async () => 'ok' });
  aiService.account = { ...ACCOUNT } as typeof aiService.account;
  return aiService;
}

function tab() {
  return { location: { href: '' }, opener: {} as unknown, close: vi.fn() };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('buying balance', () => {
  it('opens the tab at once, sends it to the checkout, and waits for the payment', async () => {
    const aiService = await service();
    const opened = tab();
    const win = { open: vi.fn(() => opened) } as unknown as Window;
    fetchMock.mockResolvedValueOnce(json(201, { data: { ...payment('pending'), checkout_url: 'https://checkout.stripe.test/c/pay/cs_1' } }));

    const buying = aiService.buy(1000, win);
    expect(win.open).toHaveBeenCalledWith('', '_blank');
    expect(aiService.purchase).toBe('starting');
    await buying;

    expect(opened.location.href).toBe('https://checkout.stripe.test/c/pay/cs_1');
    expect(opened.opener).toBeNull();
    expect(aiService.purchase).toBe('pending');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/ai\/purchases$/);
    expect(JSON.parse(String(init.body))).toEqual({ amount_cents: 1000 });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access-1');
    aiService.stopPolling();
  });

  it('keeps asking until the payment is paid, then reads the new balance and stops', async () => {
    const aiService = await service();
    const win = { open: vi.fn(() => tab()) } as unknown as Window;
    fetchMock.mockResolvedValueOnce(json(201, { data: { ...payment('pending'), checkout_url: 'https://c.test' } }));
    await aiService.buy(1000, win);

    fetchMock.mockResolvedValueOnce(json(200, { data: payment('pending') }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(aiService.purchase).toBe('pending');

    fetchMock.mockResolvedValueOnce(json(200, { data: payment('paid') }));
    fetchMock.mockResolvedValueOnce(json(200, { data: { ...ACCOUNT, balance_micros: 10_000_000 } }));
    await vi.advanceTimersByTimeAsync(3000);

    expect(aiService.purchase).toBe('paid');
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.filter((u) => u.endsWith('/purchases/pay-1/refresh'))).toHaveLength(2);
    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it('NEGATIVE: an expired checkout ends as failed and adds nothing', async () => {
    const aiService = await service();
    fetchMock.mockResolvedValueOnce(json(201, { data: { ...payment('pending'), checkout_url: 'https://c.test' } }));
    await aiService.buy(1000, { open: vi.fn(() => tab()) } as unknown as Window);

    fetchMock.mockResolvedValueOnce(json(200, { data: payment('expired') }));
    await aiService.checkPurchase();

    expect(aiService.purchase).toBe('failed');
    expect(aiService.account?.balance_micros).toBe(0);
  });

  it('NEGATIVE: a blocked tab starts no payment, and a refused start closes the tab', async () => {
    const aiService = await service();
    await aiService.buy(1000, { open: vi.fn(() => null) } as unknown as Window);
    expect(aiService.purchase).toBe('blocked');
    expect(fetchMock).not.toHaveBeenCalled();

    const opened = tab();
    fetchMock.mockResolvedValueOnce(json(403, { error: 'ai_purchases_disabled', message: 'off' }));
    await aiService.buy(1000, { open: vi.fn(() => opened) } as unknown as Window);
    expect(aiService.purchase).toBe('error');
    expect(opened.close).toHaveBeenCalled();
    expect(opened.location.href).toBe('');
  });

  it('offers buying only when the backend says so', async () => {
    const aiService = await service();
    expect(aiService.purchasable).toBe(true);
    expect(aiService.amountsCents).toEqual([500, 1000]);
    aiService.account = { ...ACCOUNT, purchases: { enabled: false, amounts_cents: [500] } } as typeof aiService.account;
    expect(aiService.purchasable).toBe(false);
  });
});
