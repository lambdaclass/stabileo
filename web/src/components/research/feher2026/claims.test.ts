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
  ['hu', /fesztáv felén|fél fesztáv/i, /ívhossz/i],
  ['tr', /açıklığın yarıs|yarım açıklı/i, /yay uzunluğunun ilk yarısı/i],
  ['pt', /meio vão|metade do vão/i, /primeira metade do comprimento de arco/i],
  ['it', /mezza campata|metà (?:della )?campata/i, /prima metà della lunghezza d.arco/i],
  ['nl', /halve overspanning|helft van de overspanning/i, /eerste helft van de booglengte/i],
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

it.each([['it', /distanze mediane/, '0,01125 rad'], ['nl', /mediane afstanden/, '0.01125 rad']] as const)('the %s table intro states median curve distances and the optimum-angle tolerance', (locale, median, tolerance) => {
  expect(translations[locale].tableIntro).toMatch(median);
  expect(translations[locale].tableIntro).toContain(tolerance);
});

it('the Portuguese copy reruns after a confirmed change and says “na primeira metade”', () => {
  const body = JSON.stringify(translations.pt);
  expect(translations.pt.interactive).toContain('confirmar uma mudança refaz o cálculo');
  expect(body).not.toMatch(/em a primeira metade|recalculada ao vivo/);
});
