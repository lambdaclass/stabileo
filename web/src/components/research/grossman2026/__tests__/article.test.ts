import { OFFERED_LOCALES } from '../../../../lib/i18n/offered';
import { expect, it } from 'vitest';
import { RESEARCH_DICTIONARIES } from '../../i18n';
import { articleStrings } from '../article';
import { springTranslations } from '../translations';
import { checkLabel, comparisonNames } from '../check-labels';
import { comparisonRows, evidence, stripComparison } from '../evidence';

it.each(OFFERED_LOCALES)('provides localized evidence prose and check labels in %s', (locale) => {
  const dictionary = RESEARCH_DICTIONARIES[locale];
  const strings = articleStrings(dictionary, locale);
  expect(strings.springsFoamComparison).toContain(new Intl.NumberFormat(locale).format(-0.146).replace('-', '−'));
  expect(strings.springsStripBias).toContain(new Intl.NumberFormat(locale).format(0.371));
  expect(strings.springsFoamComparison).not.toMatch(/\{\w+\}/);
  for (const check of evidence.flatMap(g => g.checks)) {
    expect(check.id).toBeTruthy();
    expect(checkLabel(check, locale)).not.toBe('');
    if (locale !== 'en') expect(checkLabel(check, locale)).not.toBe(check.name);
  }
});
it.each(['de','fr','tr'] as const)('translates every spring key in %s', (locale) => {
  for (const key of Object.keys(RESEARCH_DICTIONARIES.en).filter(key => key.startsWith('springs'))) {
    expect(springTranslations[locale]).toHaveProperty(key);
  }
});
it('publishes the four direct disagreements without a pending badge', () => {
  expect(stripComparison.filter(row => !row.passed).map(row => row.eta)).toEqual([0, 0.05, 0.1, 0.2]);
});

it('has a research dictionary for every offered locale', () => {
  for (const locale of OFFERED_LOCALES) expect(RESEARCH_DICTIONARIES).toHaveProperty(locale);
});

const comparisonLabels = {
  en: ['comparison allowance of #', 'digitization uncertainty ±#'],
  es: ['margen de comparación de #', 'incertidumbre de digitalización ±#'],
  pt: ['margem de comparação de #', 'incerteza de digitalização ±#'],
  it: ['margine di confronto di #', 'incertezza di digitalizzazione ±#'],
  nl: ['vergelijkingsmarge van #', 'digitaliseringsonzekerheid ±#'],
  de: ['Vergleichstoleranz von #', 'Digitalisierungsunsicherheit ±#'],
  fr: ['marge de comparaison de #', 'incertitude de numérisation ±#'],
  tr: ['# karşılaştırma payı', 'sayısallaştırma belirsizliği ±#'],
  hu: ['# összehasonlítási ráhagyás', 'digitalizálási bizonytalanság ±#'],
  zh: ['# 对比容差', '数字化不确定度为 ±#'],
} satisfies Record<keyof typeof RESEARCH_DICTIONARIES, string[]>;

it.each(Object.entries(comparisonLabels))('known wrong result: #2613 — %s assigns each uncertainty to its own quantity', (locale, labels) => {
  const text = articleStrings(RESEARCH_DICTIONARIES[locale], locale).springsFoamComparison;
  const format = new Intl.NumberFormat(locale);
  expect(text).toContain(labels[0].replace('#', format.format(0.003)));
  expect(text).toContain(labels[1].replace('#', format.format(0.002)));

});

it.each(OFFERED_LOCALES)('names every paper-against-Stabileo row in %s', (locale) => {
  const names = comparisonNames(comparisonRows as { id: string; eta?: number }[], locale);
  const english = comparisonNames(comparisonRows as { id: string; eta?: number }[], 'en');
  for (const row of comparisonRows) {
    expect(names[row.id!]).toBeTruthy();
    expect(names[row.id!]).not.toBe(row.id);
    if (locale !== 'en') expect(names[row.id!]).not.toBe(english[row.id!]);
  }
});

it('uses the periodic samples for the periodic eta range', () => {
  const periodic = comparisonRows.find(r => r.id === 'fig5-periodic')!;
  expect(comparisonNames([{ id: 'other', samples: [[0.9, 0]] }, periodic as { id: string }], 'en')['fig5-periodic']).toContain('0.45');
});

it('formats both disordered modulus coordinates in French', () => {
  const names = comparisonNames(comparisonRows.map(row => ({ id: row.id! })), 'fr');
  for (const id of ['fig9-bulk', 'fig9-shear']) expect(names[id]).toContain('η = 0,01');
});

it('assigns the measured eta to the named Fig. 9 modulus', () => {
  for (const id of ['fig9-bulk', 'fig9-shear']) {
    const original = comparisonNames([{ id }], 'fr')[id];
    expect(comparisonNames([{id, eta: 0.02}], 'fr')[id]).toBe(original.replace('0,01', '0,02'));
  }
  expect(springTranslations.de.springsFoamComparison).not.toContain('aufwärts gerichteten Fehlerbalken');
  expect(springTranslations.fr.springsFoamComparison).not.toContain('barres d’erreur ascendantes');
});

it('separates Hungarian tuple coordinates from decimal commas', () => {
  const s = RESEARCH_DICTIONARIES.hu;
  expect(s.springsOrderedConvention).toContain('(1; 0,5; 0)');
  expect(s.springsTryOrdered).toContain('(1; 0,5)');
  expect(s.springsTryEqualWeight).toContain('(2; 0,5)');
});
