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
      expect(copy.seller, locale).toContain('Paddle.com');
      for (const text of Object.values(copy)) expect(text.trim().length, locale).toBeGreaterThan(1);
    }
  });

  it('names the currency, and no value of a credit in money', () => {
    expect(offerPrice(2_000, 'en').replace(/\s/g, ' ')).toBe('USD 20');
    for (const copy of Object.values(offerCopy)) expect(Object.values(copy).join(' ')).not.toMatch(/=|\bcents?\b|centavo/i);
  });

  it.each(['en', 'es', 'de', 'ja'])('shows the plan, both packs and how refunds work in %s', async (locale) => {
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
    expect(text).toContain(OFFER.plan.name);
    for (const said of ['usage', 'monthly', 'packs', 'tax', 'refund', 'free', 'example'] as const) expect(text).toContain(offerCopy[locale][said]);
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

  it.each(PUBLIC_LOCALES)('%s: the table links to the prices, the prices back to the table, and both targets take the focus', async (locale) => {
    const { render } = await import('svelte/server');
    const { ensurePublicLocale, setPublicLocale, tPublic } = await import('../../i18n/store.svelte');
    await ensurePublicLocale(locale);
    setPublicLocale(locale);
    const { default: PricesPage } = await import('../../../components/landing/PricesPage.svelte');
    const html = render(PricesPage).body;
    const text = html.replace(/<!--[^>]*-->|<[^>]*>/g, '');
    for (const said of [tPublic('landing.pricingH'), tPublic('landing.pricingP'), offerCopy[locale].intro, offerCopy[locale].aiNote]) expect(text).toContain(said);
    expect(text).toContain(tPublic('landing.pricingCommunity').replace(/\[\w+\|([^\]]+)\]/g, '$1'));
    expect(html).toContain('href="https://github.com/lambdaclass/stabileo/issues"');
    expect(html.indexOf('data-testid="help"')).toBeGreaterThan(html.indexOf('data-testid="offer"'));
    expect(html.indexOf('model-table')).toBeGreaterThan(0);
    expect(html.indexOf('model-table')).toBeLessThan(html.indexOf('data-testid="offer"'));
    expect(html.match(/<table/g)).toHaveLength(1);
    expect(html.match(/<td[^>]*is-paid[^>]*><!--[^>]*--><a[^>]*href="#offer-title"|<td[^>]*is-paid[^>]*>(?:<!--[^>]*-->)*<a[^>]*href="#offer-title"/g)).toHaveLength(2);
    expect(html.match(/href="#offer-title"/g)).toHaveLength(3);
    expect(html.match(/href="#pricing-title"/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*id="pricing-title"[^>]*tabindex="-1"/);
    expect(html).toMatch(/<h2[^>]*id="offer-title"[^>]*tabindex="-1"/);
    for (const path of ['refunds', 'terms', 'privacy']) expect(html).toContain(`href="/${locale}/${path}/"`);
    expect(html).not.toMatch(/checkout|paddle\.js|_ptxn/i);
  });

  it('is on the public page only behind the switch', () => {
    const page = readFileSync(new URL('../../../components/landing/PricesPage.svelte', import.meta.url), 'utf8');
    expect(page).toMatch(/\{#if OFFER_PUBLISHED\}.*OfferPrices.*\{\/if\}/);
  });
});
