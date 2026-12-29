import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { OFFER, offerPrice } from '../offer';
import { offerCopy } from '../i18n';
import { PUBLIC_LOCALES } from '../../i18n/offered';

describe('the prices the public site announces', () => {
  beforeAll(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }));

  it('is written whole in every public language', () => {
    expect(Object.keys(offerCopy).sort()).toEqual([...PUBLIC_LOCALES].sort());
    for (const [locale, copy] of Object.entries(offerCopy)) {
      expect(Object.keys(copy), locale).toEqual(Object.keys(offerCopy.en));
      expect(copy.refund, locale).toContain('{n}');
      expect(copy.seller, locale).toContain('Paddle.com');
      for (const text of Object.values(copy)) expect(text.trim().length, locale).toBeGreaterThan(1);
    }
  });

  it('names the currency, and no value of a credit in money', () => {
    expect(offerPrice(2_000, 'en').replace(/\s/g, ' ')).toBe('USD 20');
    for (const copy of Object.values(offerCopy)) expect(Object.values(copy).join(' ')).not.toMatch(/=|\bcents?\b|centavo/i);
  });

  it.each(['en', 'es', 'de', 'ja'])('shows the plan, both packs and the refund term in %s', async (locale) => {
    const { render } = await import('svelte/server');
    const { ensurePublicLocale, setPublicLocale } = await import('../../i18n/store.svelte');
    await ensurePublicLocale(locale as 'en');
    setPublicLocale(locale as 'en');
    const { default: OfferPrices } = await import('../../../components/landing/OfferPrices.svelte');
    const text = render(OfferPrices).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    for (const { amount, credits } of [OFFER.plan, ...OFFER.packs]) {
      expect(text).toContain(offerPrice(amount, locale).replace(/\s/g, ' '));
      expect(text).toContain(credits.toLocaleString(locale));
    }
    expect(text).toContain(offerCopy[locale].refund.replace('{n}', '14'));
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('says it is not on sale yet, in both builds, until the server says otherwise', async () => {
    const { render } = await import('svelte/server');
    const { setPublicLocale } = await import('../../i18n/store.svelte');
    setPublicLocale('en');
    const { default: OfferPrices } = await import('../../../components/landing/OfferPrices.svelte');
    for (const billing of [false, true]) {
      vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, billing });
      expect(render(OfferPrices).body.includes(offerCopy.en.soon)).toBe(true);
    }
  });

  it('is on the public page only behind the switch', () => {
    const page = readFileSync(new URL('../../../components/landing/PricesPage.svelte', import.meta.url), 'utf8');
    expect(page).toMatch(/\{#if OFFER_PUBLISHED\}.*OfferPrices.*\{\/if\}/);
  });
});
