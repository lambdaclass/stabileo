import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import PragerSyngeExplorer from '../stabileo-papers/PragerSyngeExplorer.svelte';
import { CANTILEVER, FICHERA, PRAGER_COPY, fill, scaleX, scaleY } from '../stabileo-papers/prager-synge-explorer';
import { PAPER_LOCALES } from '../stabileo-papers/types';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

it('copies the audited Fichera adaptive rows of Paper 08', () => {
  expect(FICHERA.map((r) => [r.level, r.subTets, r.dofs, r.primal, r.midpoint, r.check])).toEqual([
    ['L0', 168, 981, 51.39, 25.69, 0.124],
    ['L2', 320, 1752, 34.34, 17.17, 0.21],
    ['L4', 752, 3930, 25.39, 12.69, 0.463],
    ['L5', 1048, 5484, 21.38, 10.69, 0.63],
  ]);
  expect(FICHERA.map((r) => r.primalBound)).toEqual(['≤', '≈', '≈', '≤']);
  expect(FICHERA.at(-1)!.midpointBound).toBe('≤');
});

it('copies the audited cantilever scaling rows of Paper 08', () => {
  expect(CANTILEVER.map((r) => [r.subTets, r.dofs, r.check, r.primal, r.midpoint])).toEqual([
    [384, 2115, 0.288, 45.42, 22.71],
    [1296, 6771, 0.95, 30.99, 15.5],
    [3072, 15651, 2.174, 24.37, 12.19],
    [10368, 51555, 7.181, 17.97, 8.99],
    [50400, 245889, 33.93, 12.1, 6.05],
  ]);
  for (let i = 1; i < CANTILEVER.length; i++) {
    expect(scaleX(CANTILEVER[i].subTets)).toBeGreaterThan(scaleX(CANTILEVER[i - 1].subTets));
    expect(scaleY(CANTILEVER[i].check)).toBeLessThan(scaleY(CANTILEVER[i - 1].check));
  }
});

it('fills status templates by key', () => {
  expect(fill('{a} and {b}', { a: '1', b: '2' })).toBe('1 and 2');
});

it.each(PAPER_LOCALES)('renders the explorer in %s at the finest level and mesh, with the pipeline', (locale) => {
  setLocale(locale);
  const copy = PRAGER_COPY[locale];
  const body = render(PragerSyngeExplorer).body;
  expect(body).toContain(escape(copy.title));
  expect(body).toContain(locale === 'en' ? '≤ 21.38%' : '≤ 21,38%');
  expect(body).toContain(locale === 'en' ? '50,400' : '50.400');
  expect(body).toContain(locale === 'en' ? '245,889' : '245.889');
  expect(body).toContain(locale === 'en' ? '33.930 s' : '33,930 s');
  for (const label of [copy.solver[0], copy.exact[0], copy.checker[0], copy.accept[0], copy.reject[0]]) expect(body).toContain(escape(label));
  expect(body).toContain(escape(copy.caveat));
  expect(body.match(/role="status"/g)).toHaveLength(2);
});
