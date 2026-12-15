import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import RareGapBucklingExplorer from '../stabileo-papers/RareGapBucklingExplorer.svelte';
import { C_MAX, C_MIN, GUMBEL_MEDIAN, REGIMES, argmax, effectiveLengths, endCompliance, gumbelShift, mulberry32, naiveGumbel, rareGapCopy, sampleGaps, shiftedGumbel } from '../stabileo-papers/rare-gap-buckling-explorer';
import { PAPER_LOCALES } from '../stabileo-papers/types';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

it('draws the same gaps for the same seed, different gaps for the next seed, and keeps the prefix when more gaps are drawn', () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  const first = Array.from({ length: 5 }, a);
  expect(Array.from({ length: 5 }, b)).toEqual(first);
  for (const u of first) expect(u >= 0 && u < 1).toBe(true);
  expect(sampleGaps(1, 24)).toEqual(sampleGaps(1, 24));
  expect(sampleGaps(2, 24)).not.toEqual(sampleGaps(1, 24));
  expect(sampleGaps(1, 40).slice(0, 24)).toEqual(sampleGaps(1, 24));
  const many = sampleGaps(3, 20000);
  expect(many.every((g) => g > 0)).toBe(true);
  expect(many.reduce((s, g) => s + g, 0) / many.length).toBeCloseTo(2, 1);
});

it('corrects each gap by end compliances between the paper’s strong-pad bounds, and ranks by raw gap when the spread is zero', () => {
  expect(endCompliance(undefined, 1)).toBe(C_MIN);
  expect(endCompliance(0, 1)).toBe(C_MIN);
  expect(endCompliance(50, 1)).toBeCloseTo(C_MAX, 12);
  const gaps = [1, 5, 0.2, 4.9, 3];
  expect(effectiveLengths(gaps, 0)).toEqual(gaps.map((g) => g + 2 * C_MIN));
  expect(argmax(effectiveLengths(gaps, 0))).toBe(argmax(gaps));
  const lengths = effectiveLengths(gaps, 1);
  expect(lengths[3]).toBeCloseTo(4.9 + endCompliance(0.2, 1) + endCompliance(3, 1), 12);
  expect(argmax(lengths)).toBe(3);
  expect(argmax(gaps)).toBe(1);
});

it('shifts the Gumbel law by 2 log M_C: +1.113 for soft pads and +1.098 for strong pads', () => {
  expect(gumbelShift(REGIMES.soft.mc).toFixed(3)).toBe('1.113');
  expect(gumbelShift(REGIMES.strong.mc).toFixed(3)).toBe('1.098');
  expect(naiveGumbel(GUMBEL_MEDIAN)).toBeCloseTo(0.5, 12);
  for (const x of [-1, 0, 0.7, 2.5]) expect(shiftedGumbel(x + gumbelShift(REGIMES.soft.mc), REGIMES.soft.mc)).toBeCloseTo(naiveGumbel(x), 12);
  expect(shiftedGumbel(0, REGIMES.soft.mc)).toBeLessThan(naiveGumbel(0));
});

it.each(PAPER_LOCALES)('renders the beam, the controls, the verdict and the Gumbel chart in %s', (locale) => {
  setLocale(locale);
  const t = rareGapCopy[locale];
  const body = render(RareGapBucklingExplorer).body.replace(/<!--[\s\S]*?-->/g, '');
  expect(body).toContain(t.title);
  expect(body).toContain(t.resample);
  expect(body).toContain('type="range"');
  expect(body.match(/role="img"/g)).toHaveLength(2);
  expect(body).toContain(t.site);
  expect(body).toMatch(/role="status"/);
  const gaps = sampleGaps(1, 24);
  const site = argmax(effectiveLengths(gaps, 1));
  const longest = argmax(gaps);
  expect(body).toContain(site === longest ? t.same(site + 1) : t.different(site + 1, longest + 1));
  expect(body).toContain(locale === 'en' ? '+1.113' : '+1,113');
  expect(body).toContain('aria-pressed="true"');
  expect(body).toContain(t.caveat);
});
