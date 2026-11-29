import { expect, it } from 'vitest';
import { translations } from './strings';

it('reports the measured curvature difference and leaves the lost equilibrium unverified', () => {
  for (const s of Object.values(translations)) {
    const body = JSON.stringify(s).split('11.38').join('11,38');
    expect(body).toMatch(/11,38[^"}]{0,150}(?:2[.,]7\s*%|%2[.,]7)|(?:2[.,]7\s*%|%2[.,]7)[^"}]{0,150}11,38/);
  }
  expect(translations.en.lost).toMatch(/could not verify/);
  expect(translations.en.lost).not.toMatch(/would snap/);
});

it.fails('known wrong result: #2595 every locale gives median curve distances, the three tolerances and confirmation-triggered reruns', () => {
  for (const [locale, s] of Object.entries(translations)) {
    expect(s.tableIntro, locale).toMatch(/0[.,]002/);
    expect(s.tableIntro, locale).toMatch(/0[.,]008/);
    expect(s.tableIntro, locale).toMatch(/5\s*%|%5/);
    expect(s.tableIntro, locale).toMatch(/0[.,]01125/);
    expect(s.tableIntro, locale).toMatch(/median|mediana|medianen|médianes|medyan|mediánja|中位数/i);
    expect(s.interactive, locale).toMatch(/confirm|conferm|véglegesítése|Bestätigung|onaylandığında|确认/i);
  }
});
