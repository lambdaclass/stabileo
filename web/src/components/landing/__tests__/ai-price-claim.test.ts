import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dictionaries = import.meta.glob('../../../lib/i18n/locales/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const AT_COST =
  /at cost\b|al costo\b|a preço de custo|prix coûtant|selbstkosten|prezzo di costo|sesuai biaya|po kosztach|себестоимост|maliyet fiyat|maliyeti karşılayan ücret|giá vốn|giá gốc|chỉ đủ bù|önköltség|kostprijs|按成本|成本价|原価|実費|원가/i;

describe('what the site says about the price of the AI', () => {
  const landing = Object.entries(dictionaries).flatMap(([file, text]) =>
    text.split('\n').filter((line) => /^\s*['"]landing\./.test(line)).map((line) => ({ file, line })),
  );

  it('never says it is sold at cost: the credits carry a markup', () => {
    expect(landing.length).toBeGreaterThan(1_000);
    expect(landing.filter(({ line }) => AT_COST.test(line))).toEqual([]);
  });

  it('the pricing table calls it paid, for firms and for universities', () => {
    const table = readFileSync(new URL('../LandingPricing.svelte', import.meta.url), 'utf8');
    const row = table.slice(table.indexOf("mod: 'modAi'"), table.indexOf("mod: 'modEdu'"));
    expect(row.match(/k: 'pricePaid'/g)).toHaveLength(2);
  });
});
