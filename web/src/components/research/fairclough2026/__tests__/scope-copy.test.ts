import { describe, expect, it } from 'vitest';
import { translations } from '../translations';

const seven: Record<keyof typeof translations, string> = {
  en: 'seven', es: 'siete', pt: 'sete', de: 'sieben', fr: 'sept', tr: 'yedi', hu: 'hét', it: 'sette', zh: '七', nl: 'zeven', ru: 'семь', id: 'tujuh', ja: '七', vi: 'bảy', ko: '일곱', pl: 'sied',
};

const definesUnitWeightAsFixed = (method: string) => /^\s*=/.test(method.slice(method.indexOf('ρgL/σ') + 'ρgL/σ'.length));

describe('Fairclough scope copy matches the live Table 1 controls', () => {
  it.each(Object.keys(seven) as (keyof typeof translations)[])('%s reproduces every Table 1 row and limits only the author reference to ρgL/σ = 1.65', locale => {
    const t = translations[locale];
    expect(t.missing).toContain(seven[locale]);
    expect(t.missing).toMatch(/1[.,]65/);
    expect(t.agreement).toMatch(/1[.,]65/);
    expect(t.agreement).toContain(seven[locale]);
    expect(t.method).toContain('ρgL/σ');
    expect(definesUnitWeightAsFixed(t.method)).toBe(false);
  });
});

it.each([
  'normalized unit weight ρgL/σ = 1.65. The ten connections',
  'normalized unit weight ρgL/σ = 1,65; ten connections',
  'normalized unit weight ρgL/σ=1.65',
  'normalized unit weight ρgL/σ = 2.0, the case',
])('a method that fixes the unit weight in its definition is rejected: %s', text => {
  expect(definesUnitWeightAsFixed(text)).toBe(true);
});

it('a method that defines ρgL/σ and then names the opening case is accepted', () => {
  expect(definesUnitWeightAsFixed('a normalized unit weight ρgL/σ. At ρgL/σ = 1.65, the case the page opens on, four connections carry compression.')).toBe(false);
});
