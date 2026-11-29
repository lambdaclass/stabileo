import { expect, it } from 'vitest';
import { card } from '../shell1985/card';
import { strings as elastica } from '../mattiasson1981/i18n';
import { translations as koiter } from '../ferrari2025/strings';

it.skip('known wrong result: #2505 — identifies the withheld hemisphere in each gallery hook', () => {
  for (const entry of Object.values(card)) expect(entry.hook).toContain('#798');
});

it.skip('known wrong result: #2505 — offers the baseline as one of the available meshes in each locale', () => {
  const choose = {en: 'Choose', es: 'Elegí', pt: 'Escolha', de: 'wählen', fr: 'Choisir', tr: 'seçin', hu: 'kiválasztása', zh: '选择'};
  for (const [locale, verb] of Object.entries(choose)) expect(elastica[locale as keyof typeof choose].meshLive).toContain(verb);
});

it.skip('known wrong result: #2505 — identifies the six-point branch coefficients as estimates', () => {
  const estimates = {en: 'estimate', es: 'estiman', pt: 'estimam', de: 'schätzen', fr: 'estiment', tr: 'tahmin', hu: 'becsl', zh: '估计'};
  for (const [locale, word] of Object.entries(estimates)) expect(koiter[locale as keyof typeof estimates].method).toContain(word);
});
