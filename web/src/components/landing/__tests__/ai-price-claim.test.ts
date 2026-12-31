import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';

const dictionaries = import.meta.glob('../../../lib/i18n/locales/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const pages = {
  ...import.meta.glob('../../../lib/blog/pages/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../../lib/blog/translations/*/page-*.ts', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>;

const AT_COST =
  /at cost\b|al costo\b|a preço de custo|prix coûtant|selbstkosten|prezzo di costo|sesuai biaya|po kosztach|себестоимост|maliyet fiyat|maliyeti karşılayan ücret|giá vốn|giá gốc|đủ bù|önköltség|kostprijs|按成本|成本价|原価|実費|원가/i;

const COVERS_COST =
  /cover what they cost|covers? (?:its|their) costs?|cubre[n]? su costo|cobre(?:m)? seu custo|couvre leur coût|deckt die (?:anfallenden )?Kosten|copre ciò che cost|kosten dekt|te dekken wat ze kosten|pokrywającej ich koszt|покрывающей их|maliyetlerini karşıla|költségeket fedező|menutup biayanya|bù đắp chi phí|費用をまかなう|コストをまかなう|비용을 충당|覆盖其成本/i;

describe('what the site says about the price of the AI', () => {
  const landing = Object.entries(dictionaries).flatMap(([file, text]) =>
    text.split('\n').filter((line) => /^\s*['"]landing\./.test(line)).map((line) => ({ file, line })),
  );

  it('never says it is sold at cost: the credits carry a markup', () => {
    expect(landing.length).toBeGreaterThan(1_000);
    expect(landing.filter(({ line }) => AT_COST.test(line))).toEqual([]);
  });

  it('no page of the site says it either, in any language', () => {
    expect(Object.keys(pages).length).toBeGreaterThan(100);
    expect(Object.entries(pages).filter(([, text]) => AT_COST.test(text)).map(([file]) => file)).toEqual([]);
  });

  it('nor that its price covers what it costs', () => {
    expect(landing.filter(({ line }) => COVERS_COST.test(line))).toEqual([]);
    expect(Object.entries(pages).filter(([, text]) => COVERS_COST.test(text)).map(([file]) => file)).toEqual([]);
  });

  it.each([...PUBLIC_LOCALES])('%s: nor does the page as it is rendered', async (locale) => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    const { render } = await import('svelte/server');
    const { ensurePublicLocale, setPublicLocale } = await import('../../../lib/i18n/store.svelte');
    await ensurePublicLocale(locale);
    setPublicLocale(locale);
    const { default: PricesPage } = await import('../PricesPage.svelte');
    const text = render(PricesPage).body.replace(/<[^>]*>/g, ' ');
    expect(text).toContain('Stabileo+');
    expect(text).not.toMatch(COVERS_COST);
    expect(text).not.toMatch(AT_COST);
  });

  it('the pricing table calls it paid, for firms and for universities', () => {
    const table = readFileSync(new URL('../LandingPricing.svelte', import.meta.url), 'utf8');
    const row = table.slice(table.indexOf("mod: 'modAi'"), table.indexOf("mod: 'modEdu'"));
    expect(row.match(/k: 'pricePaid'/g)).toHaveLength(2);
  });
});
