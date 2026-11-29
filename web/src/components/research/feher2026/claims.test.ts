import { expect, it, vi } from 'vitest';
import * as features from '../../../lib/features';
import { publicI18n, setPublicLocale } from '../../../lib/i18n/store.svelte';
import { shapeStrings, translations } from './strings';

it('reports the measured curvature difference and leaves the lost equilibrium unverified', () => {
  for (const s of Object.values(translations)) {
    const body = JSON.stringify(s).split('11.38').join('11,38');
    expect(body).toMatch(/11,38[^"}]{0,150}(?:2[.,]7\s*%|%2[.,]7)|(?:2[.,]7\s*%|%2[.,]7)[^"}]{0,150}11,38/);
  }
  expect(translations.en.lost).toMatch(/could not verify/);
  expect(translations.en.lost).not.toMatch(/would snap/);
});

it.each([
  ['de', /halbe Spannweite/i, /Bogenlänge/i],
  ['fr', /demi-portée/i, /longueur d.arc/i],
  ['hu', /fesztáv felén/i, /ívhossz/i],
  ['tr', /açıklığın yarıs/i, /yay uzunluğunun ilk yarısı/i],
] as const)('known wrong result: #2613 — %s describes the applied half-load in both published versions', (locale, span, arc) => {
  const previousLocale = publicI18n.locale;
  const research = vi.spyOn(features, 'research');
  try {
    setPublicLocale(locale);
    for (const enabled of [true, false]) {
      research.mockReturnValue(enabled);
      const strings = shapeStrings();
      const detail = strings.why.items.map(item => item.title + ' ' + item.body).join(' ');
      expect(detail).not.toMatch(span);
      expect(detail).toMatch(arc);
      expect(strings.openNote).not.toMatch(span);
      if (!enabled) expect(strings.openNote).toMatch(arc);
    }
  } finally {
    setPublicLocale(previousLocale);
    research.mockRestore();
  }
});
