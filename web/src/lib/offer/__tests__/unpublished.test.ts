import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_LOCALES } from '../../i18n/offered';

vi.mock('../published', () => ({ OFFER_PUBLISHED: false }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

describe('the prices page before the offer is published', () => {
  it.each(PUBLIC_LOCALES)('%s: tells what is free and how to help, and names nothing that cannot be reached', async (locale) => {
    const { render } = await import('svelte/server');
    const { ensurePublicLocale, setPublicLocale, tPublic } = await import('../../i18n/store.svelte');
    await ensurePublicLocale(locale);
    setPublicLocale(locale);
    const { default: PricesPage } = await import('../../../components/landing/PricesPage.svelte');
    const html = render(PricesPage).body;
    expect(html).toContain(tPublic('landing.pricingP'));
    expect(html).toContain(tPublic('landing.pricingAiNote'));
    expect(html).toContain('data-testid="help"');
    expect(html).not.toContain('Stabileo+');
    expect(html).not.toContain('#offer-title');
    for (const key of ['pricesMetaTitle', 'pricesMetaDescription']) expect(tPublic(`landing.${key}`)).not.toContain('Stabileo+');
  });
});
