import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_LOCALES } from '../../i18n/offered';

afterEach(() => { vi.doUnmock('../../offer/published'); vi.unstubAllGlobals(); vi.resetModules(); });

async function site(published: boolean) {
  vi.resetModules();
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, accounts: true });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.doMock('../../offer/published', () => ({ OFFER_PUBLISHED: published }));
  const { render } = await import('svelte/server');
  const { setPublicLocale } = await import('../../i18n/store.svelte');
  setPublicLocale('en');
  const { default: Footer } = await import('../../../components/landing/LandingFooter.svelte');
  const { routeKind } = await import('../../public-route');
  const { findStandingPage } = await import('../pages');
  const { withSales } = await import('../pages/sales');
  const { publicFeatureEnabledWithFlags } = await import('../../public-feature-policy');
  const flags = { research: true, tools: true, diagramGame: true, accounts: true };
  return {
    footer: render(Footer).body,
    route: routeKind(new URL('https://stabileo.test/en/refunds/')),
    page: findStandingPage('/refunds'),
    listed: publicFeatureEnabledWithFlags('/refunds', flags),
    terms: withSales('/terms', findStandingPage('/terms')!.i18n.en.blocks, 'en'),
    plainTerms: findStandingPage('/terms')!.i18n.en.blocks,
    withSales,
  };
}

const dictionaries = import.meta.glob('../../i18n/locales/*.ts', { import: 'default' });

const width = (s: string) => s.length + (s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0);

const headings = (blocks: { k: string }[]) => blocks.filter((b): b is { k: 'h'; t: string } => b.k === 'h').map((b) => b.t);

describe('the refund policy and the terms of sale', () => {
  it('are nowhere on the site until they are approved', async () => {
    const { footer, route, page, listed, terms, plainTerms } = await site(false);
    expect(page).toBeUndefined();
    expect(listed).toBe(false);
    expect(footer).not.toContain('/refunds');
    expect(route).toEqual({ kind: 'landing', path: '/refunds' });
    expect(terms).toEqual(plainTerms);
  });

  it('are published together: the page, its footer link, and the sections of the terms and the privacy policy', async () => {
    const { footer, route, page, listed, terms, plainTerms, withSales } = await site(true);
    expect(page?.path).toBe('/refunds');
    expect(listed).toBe(true);
    expect([...footer.matchAll(/href="\/en\/(terms|refunds|privacy)\/"/g)].map(([, path]) => path)).toEqual(['terms', 'refunds', 'privacy']);
    expect(route).toEqual({ kind: 'blog', path: '/refunds' });
    expect(headings(terms).slice(-4)).toEqual(['Plans, payments and credits', ...headings(plainTerms).slice(-3)]);
    expect(terms).toHaveLength(plainTerms.length + 2);
    expect(headings(withSales('/privacy', plainTerms, 'en')).at(-1)).toBe('Purchases and payments');
    expect(withSales('/usage-data', plainTerms, 'en')).toBe(plainTerms);
  });

  it('say the same in every public language', async () => {
    const { refundsPage } = await import('../pages/refunds');
    const { ensureBlogLocale } = await import('../translations.svelte');
    await import('../pages');
    for (const locale of PUBLIC_LOCALES) {
      await ensureBlogLocale(locale);
      const body = refundsPage.i18n[locale]!;
      expect(body, locale).toBeDefined();
      expect(body.description.length, locale).toBeLessThanOrEqual(160);
      expect(width(body.metaTitle!), locale).toBeGreaterThanOrEqual(25);
      expect(width(body.description), locale).toBeGreaterThanOrEqual(90);
      expect(body.blocks.map((b) => b.k), locale).toEqual(refundsPage.i18n.en.blocks.map((b) => b.k));
      const refund = JSON.stringify([body.lead, body.blocks]);
      const dictionary = (await dictionaries[`../../i18n/locales/${locale}.ts`]()) as Record<string, string>;
      for (const button of ['legal.withdrawButton', 'legal.cancelServiceButton']) expect(refund, `${locale}: ${button}`).toContain(JSON.stringify(dictionary[button]).slice(1, -1));
      expect(refund, locale).toContain('paddle.net');
      expect(refund, locale).toMatch(/24[.,]240/);
      const [countries] = body.blocks.filter((b) => b.k === 'ul') as { items: string[] }[];
      expect(countries.items.map((item) => item.match(/(?<!\d|\d[.,])\d{1,2}(?!\d|[.,]\d)/g)?.map(Number).filter((n) => n !== 34 && n !== 1)), locale).toEqual([[10], [14], [14, 7, 5], undefined]);
      expect(refund, locale).toContain('contact@stabileo.com');
      expect(refund, locale).toContain('Paddle.com');
      const [, terms] = body.sales.terms as [unknown, { items: string[] }];
      expect(terms.items, locale).toHaveLength(9);
      for (const said of ['stabileo.com/prices', 'stabileo.com/refunds', 'Merchant of Record', '30']) expect(terms.items.join(' '), locale).toContain(said);
      const [, privacy] = body.sales.privacy as [unknown, { items: string[] }];
      expect(privacy.items, locale).toHaveLength(3);
    }
  });
});
