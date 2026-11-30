import { describe, expect, it } from 'vitest';
import { translations } from '../translations';

const seven: Record<keyof typeof translations, string> = {
  en: 'seven', es: 'siete', pt: 'sete', de: 'sieben', fr: 'sept', tr: 'yedi', hu: 'hét', it: 'sette', zh: '七', nl: 'zeven',
};

const authorReference = /ρgL\/σ\s*=\s*1[.,]65(?!\d)/;

describe('Fairclough scope copy matches the live Table 1 controls', () => {
  it.each(Object.keys(seven) as (keyof typeof translations)[])('%s reproduces every Table 1 row and limits only the author reference to ρgL/σ = 1.65', locale => {
    const t = translations[locale];
    expect(t.missing).toContain(seven[locale]);
    expect(t.missing).toMatch(/1[.,]65/);
    expect(t.agreement).toMatch(/1[.,]65/);
    expect(t.agreement).toContain(seven[locale]);
    expect(t.method).not.toMatch(authorReference);
  });
});

it.each(['ρgL/σ = 1.65', 'ρgL/σ = 1,65;', 'en ρgL/σ=1.65)', 'ρgL/σ = 1.65. Next'])('the author reference is caught in %s', text => {
  expect(text).toMatch(authorReference);
});

it('a different load ratio is not mistaken for the author reference', () => {
  expect('ρgL/σ = 1.655').not.toMatch(authorReference);
});
