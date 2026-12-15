import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import PowerLawDampingExplorer from '../stabileo-papers/PowerLawDampingExplorer.svelte';
import { POWER_LAW_COPY, PRESETS, curvePath, kappa, regime, xOf, yOf } from '../stabileo-papers/power-law-damping-explorer';
import { PAPER_LOCALES } from '../stabileo-papers/types';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

it('follows the breakdown law κ(α) = 2/(α + 1) and its three regimes', () => {
  expect(kappa(0)).toBe(2);
  expect(kappa(1)).toBe(1);
  expect(kappa(2)).toBeCloseTo(2 / 3, 12);
  expect(kappa(0.5)).toBeCloseTo(4 / 3, 12);
  expect(kappa(3)).toBe(0.5);
  expect(regime(0)).toBe('conservative');
  expect(regime(0.99)).toBe('conservative');
  expect(regime(1)).toBe('exact');
  expect(regime(1.01)).toBe('unconservative');
  expect(regime(2)).toBe('unconservative');
  expect(PRESETS.map((p) => [p.key, p.alpha])).toEqual([['coulomb', 0], ['fluid', 0.5], ['linear', 1], ['drag', 2]]);
});

it('draws the curve through the plot, falling from κ = 2 to κ = 0.5', () => {
  const path = curvePath(3);
  expect(path.startsWith(`M${xOf(0).toFixed(2)} ${yOf(2).toFixed(2)}`)).toBe(true);
  expect(path.endsWith(`L${xOf(3).toFixed(2)} ${yOf(0.5).toFixed(2)}`)).toBe(true);
  expect(yOf(2)).toBeLessThan(yOf(1));
});

it.each(PAPER_LOCALES)('renders the explorer in %s with its presets, the exact verdict at α = 1 and the caveat', (locale) => {
  setLocale(locale);
  const copy = POWER_LAW_COPY[locale];
  const body = render(PowerLawDampingExplorer).body;
  expect(body).toContain(escape(copy.title));
  for (const preset of PRESETS) expect(body).toContain(escape(copy.preset[preset.key]));
  expect(body).toContain(locale === 'en' ? 'κ = 1.00' : 'κ = 1,00');
  expect(body).toContain(escape(copy.verdict.exact));
  expect(body).toContain(escape(copy.caveat));
  expect(body).toContain('role="status"');
  expect(body).toMatch(/<svg[^>]*role="img"/);
});
