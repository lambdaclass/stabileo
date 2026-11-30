import { expect, it } from 'vitest';
import { profileByName } from '../../data/steel-profiles';
import { allDictFor } from '../locales/all';

const ipe = profileByName('IPE 300')!;
const equivalentDepthMm = Math.sqrt((12 * ipe.iy) / ipe.a) * 10;
const deeperPercent = Math.round((equivalentDepthMm / ipe.h - 1) * 100);
const momentLowPercent = Math.round((1 - ipe.h / equivalentDepthMm) * 100);

it('the equivalent rectangle of an IPE 300 is about 44 % deeper than the section', () => {
  expect(Math.round((equivalentDepthMm / ipe.h - 1) * 100)).toBe(44);
  expect(Math.round((1 - ipe.h / equivalentDepthMm) * 100)).toBe(31);
});

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'nl', 'zh'] as const)(
  '%s states the IPE 300 depth error and the low gradient moment', locale => {
    const text = allDictFor(locale)['diag.model.thermalDepthUnknown'];
    expect(text).toContain('IPE 300');
    expect(text).toMatch(new RegExp(`(?<!\\d)${deeperPercent} ?%|%${deeperPercent}(?!\\d)`));
    expect(text).toMatch(new RegExp(`(?<!\\d)${momentLowPercent} ?%|%${momentLowPercent}(?!\\d)`));
    expect(text).not.toMatch(/(?<!\d)30 ?%|%30(?!\d)/);
  },
);
