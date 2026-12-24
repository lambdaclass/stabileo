import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { OFFER, offerPrice } from '../offer';
import { offerCopy } from '../offer-i18n';
import { PUBLIC_LOCALES } from '../../i18n/offered';

const catalog = readFileSync(new URL('../../../../../backend/apps/stabileo_billing/lib/stabileo_billing/catalog.ex', import.meta.url), 'utf8');

function sold(key: string) {
  const from = catalog.indexOf(`key: "${key}"`);
  expect(from, key).toBeGreaterThan(0);
  const entry = catalog.slice(from, from + 500);
  const number = (field: string) => Number(entry.match(new RegExp(`${field}: (?:@\\w+ \\* )?([\\d_]+)`))![1].replaceAll('_', ''));
  return { amount: number('unit_amount'), credits: number('credits(?:_micros)?') };
}

describe('the prices the public site announces', () => {
  beforeAll(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }));

  it.each([OFFER.plan, ...OFFER.packs])('$key costs and grants what the server sells', ({ key, amount, credits }) => {
    expect(sold(key)).toEqual({ amount, credits });
  });

  it('is written whole in every public language', () => {
    expect(Object.keys(offerCopy).sort()).toEqual([...PUBLIC_LOCALES].sort());
    for (const [locale, copy] of Object.entries(offerCopy)) {
      expect(Object.keys(copy), locale).toEqual(Object.keys(offerCopy.en));
      expect(copy.refund, locale).toContain('{n}');
      expect(copy.seller, locale).toContain('Paddle.com');
      for (const text of Object.values(copy)) expect(text.trim().length, locale).toBeGreaterThan(3);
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
    const { default: OfferPrices } = await import('../../../components/billing/OfferPrices.svelte');
    const text = render(OfferPrices).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    for (const { amount, credits } of [OFFER.plan, ...OFFER.packs]) {
      expect(text).toContain(offerPrice(amount, locale).replace(/\s/g, ' '));
      expect(text).toContain(credits.toLocaleString(locale));
    }
    expect(text).toContain(offerCopy[locale].refund.replace('{n}', '14'));
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('says it is not on sale yet while purchases are off, and only then', async () => {
    const { render } = await import('svelte/server');
    const { setPublicLocale } = await import('../../i18n/store.svelte');
    setPublicLocale('en');
    const { default: OfferPrices } = await import('../../../components/billing/OfferPrices.svelte');
    for (const billing of [false, true]) {
      vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, billing });
      expect(render(OfferPrices).body.includes(offerCopy.en.soon)).toBe(!billing);
    }
  });

  it('is on the public page only behind the switch', () => {
    const page = readFileSync(new URL('../../../components/landing/PricesPage.svelte', import.meta.url), 'utf8');
    expect(page).toMatch(/\{#if OFFER_PUBLISHED\}.*OfferPrices.*\{\/if\}/);
  });
});
