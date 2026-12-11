import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import TrussBucklingExplorer from '../stabileo-papers/TrussBucklingExplorer.svelte';
import { TRUSS_BENCHMARKS, TRUSS_DEFAULT, kirschGap, overCertified, trussCopy } from '../stabileo-papers/truss-buckling-explorer';
import { PAPER_LOCALES } from '../stabileo-papers/types';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const strip = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '');

it('carries the 11 rows of the paper’s benchmark table, with the Kirsch truss as the only elastic one', () => {
  expect(TRUSS_BENCHMARKS.map((b) => [b.id, b.michell, b.certLb, b.exactUb, b.naive, b.nlp])).toEqual([
    ['kirsch_3bar_345', 50, 50, 50, 81.57, 81.57],
    ['strut_buckling_1bar', 4, 5.058, 5.06, 5.06, 5.06],
    ['truss_3bar_cant', 10, 11.449, 11.455, 11.45, 11.45],
    ['truss_5bar_cant', 13.67, 17.026, 17.043, 17.04, 24.7],
    ['truss_10bar_mod', 22, 24.151, 24.2, 24.2, 27.75],
    ['truss_10bar_slend', 22, 28.092, 28.162, 30.19, 33.57],
    ['michell_15bar', 22.5, 24.308, 24.381, 24.38, 28.35],
    ['michell_25bar', 12.5, 14.893, 14.953, 17.47, 26.29],
    ['michell_36bar', 20, 22.729, 22.82, 31.87, 49.43],
    ['bridge_warren_11', 25.78, 30.479, 30.541, 30.54, 30.54],
    ['bridge_pratt_17', 31.62, 35.647, 35.736, 35.74, 45.59],
  ]);
  expect(TRUSS_BENCHMARKS.filter((b) => b.elastic).map((b) => b.id)).toEqual(['kirsch_3bar_345']);
  for (const b of TRUSS_BENCHMARKS) {
    expect(b.certLb, b.id).toBeLessThanOrEqual(b.exactUb);
    expect(Number((((b.exactUb - b.certLb) / b.exactUb) * 100).toFixed(2)), b.id).toBeLessThanOrEqual(0.4);
  }
});

it('reproduces the headline gaps: naive rescaling up to 39.7% heavier, 16.8% and 7.2% on the drawn cantilevers, and 42.86% for Kirsch', () => {
  const by = (id: string) => TRUSS_BENCHMARKS.find((b) => b.id === id)!;
  expect(TRUSS_DEFAULT).toBe('michell_36bar');
  expect(overCertified(by('michell_36bar'), 'naive').toFixed(1)).toBe('39.7');
  expect(Math.max(...TRUSS_BENCHMARKS.filter((b) => !b.elastic).map((b) => overCertified(b, 'naive'))).toFixed(1)).toBe('39.7');
  expect(overCertified(by('michell_25bar'), 'naive').toFixed(1)).toBe('16.8');
  expect(overCertified(by('truss_10bar_slend'), 'naive').toFixed(1)).toBe('7.2');
  expect(kirschGap().toFixed(2)).toBe('42.86');
});

it.each(PAPER_LOCALES)('renders the selector, the bar chart, the verdict and the Kirsch schematic in %s', (locale) => {
  setLocale(locale);
  const t = trussCopy[locale];
  const body = strip(render(TrussBucklingExplorer).body);
  expect(body).toContain(t.title);
  expect(body.match(/<option /g)).toHaveLength(11);
  expect(body).toContain('role="img"');
  for (const s of Object.values(t.series)) expect(body).toContain(s);
  expect(body).toMatch(/role="status"/);
  expect(body).toContain(locale === 'en' ? '+39.7%' : '+39,7%');
  expect(body).toContain(locale === 'en' ? '+42.86%' : '+42,86%');
  expect(body).toContain(t.kirschTitle);
});
