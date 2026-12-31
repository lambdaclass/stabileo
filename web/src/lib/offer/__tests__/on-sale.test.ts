import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = vi.hoisted(() => vi.fn());
vi.mock('../../api/billing', () => ({ billingApi: { config } }));
const { offerOnSale } = await import('../on-sale');

const built = (billing: boolean) => vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, billing });

describe('whether the published offer can be bought', () => {
  beforeEach(() => config.mockReset());

  it('is never asked by a build without billing', async () => {
    built(false);
    config.mockResolvedValue({ on_sale: true });
    expect(await offerOnSale()).toBe(false);
    expect(config).not.toHaveBeenCalled();
  });

  it('is what the server says; closed, an older server or a failure is no', async () => {
    built(true);
    config.mockResolvedValueOnce({ enabled: true, on_sale: true });
    expect(await offerOnSale()).toBe(true);
    for (const answer of [{ enabled: true, on_sale: false }, { enabled: true }, null]) {
      config.mockResolvedValueOnce(answer);
      expect(await offerOnSale()).toBe(false);
    }
    config.mockRejectedValueOnce(new Error('offline'));
    expect(await offerOnSale()).toBe(false);
  });
});
