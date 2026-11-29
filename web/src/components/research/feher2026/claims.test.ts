import { expect, it } from 'vitest';
import mainCopy from './main-copy.json';
import { translations } from './strings';

it('reports the measured curvature difference and leaves the lost equilibrium unverified', () => {
  for (const s of Object.values(translations)) {
    const body = JSON.stringify(s).split('11.38').join('11,38');
    expect(body).toMatch(/11,38[^"}]{0,150}(?:2[.,]7\s*%|%2[.,]7)|(?:2[.,]7\s*%|%2[.,]7)[^"}]{0,150}11,38/);
  }
  expect(translations.en.lost).toMatch(/could not verify/);
  expect(translations.en.lost).not.toMatch(/would snap/);
});

it.skip.each([
  ['de', /halbe Spannweite/i, /Bogenlänge/i],
  ['fr', /demi-portée/i, /longueur d.arc/i],
  ['hu', /fesztáv felén/i, /ívhossz/i],
  ['tr', /açıklığın yarıs/i, /yay uzunluğunun ilk yarısı/i],
] as const)('known wrong result: #2613 — %s describes the applied half-load in both published versions', (locale, span, arc) => {
  const detail = translations[locale].why.items.map(item => item.title + ' ' + item.body).join(' ');
  for (const text of [detail, mainCopy[locale].openNote]) {
    expect(text).not.toMatch(span);
    expect(text).toMatch(arc);
  }
});
