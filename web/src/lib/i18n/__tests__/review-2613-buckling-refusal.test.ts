import { expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const key = 'course.second-order.refuse.noModeRepresented';
const multiplierBound = /λ\s*>\s*Pcr\s*\/\s*\|N\|/;

it.each(['es', 'en', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'])('%s compares the load factor with the member buckling multiplier', (locale) => {
  const message = allDictFor(locale)[key];
  expect(message).toMatch(multiplierBound);
});

it('rejects a refusal that compares the factor with a load', () => {
  expect('or one above the load at which a member buckles between its nodes').not.toMatch(multiplierBound);
});

const multiplicity: Record<string, RegExp> = {
  es: /contados con multiplicidad/, en: /counted with multiplicity/, pt: /contados com multiplicidade/,
  de: /mit Vielfachheit gezählt/, fr: /comptées avec leur multiplicité/, hu: /multiplicitással/,
  tr: /katlılıkla/, zh: /按重数计/, it: /molteplicità/, nl: /multipliciteit/,
};

it.each(Object.keys(multiplicity))('%s adds counts of modes, eigenvalues counted with multiplicity', (locale) => {
  expect(allDictFor(locale)['course.second-order.doc.intro.so-buckling-phi']).toMatch(multiplicity[locale]);
});

const firstRise: Record<string, string> = {
  es: 'supera cero por primera vez', en: 'first rises above zero', pt: 'supera zero pela primeira vez',
  de: 'erstmals über null steigt', fr: 'dépasse zéro pour la première fois', hu: 'először nő nulla fölé',
  tr: 'ilk kez sıfırın üstüne çıktığı', zh: '首次大于零', it: 'primo salto del conteggio sopra zero', nl: 'voor het eerst boven nul uitkomt',
};

it.each(Object.keys(firstRise))('%s places λ₁ at the first rise of the count, not at a count of one', (locale) => {
  expect(allDictFor(locale)['course.second-order.doc.bk.det.count']).toContain(firstRise[locale]);
});

const excited: Record<string, RegExp> = {
  es: /excitan el modo crítico/, en: /excite the critical mode/, pt: /excitam o modo crítico/,
  de: /kritische Form anregen/, fr: /excitent le mode critique/, hu: /gerjesztik a kritikus alakot/,
  tr: /kritik modu uyardığında/, zh: /激发临界振型/, it: /eccitano il modo critico/, nl: /kritieke knikvorm aanspreken/,
};

it.each(Object.keys(excited))('%s ties unbounded amplification to loads that excite the critical mode', (locale) => {
  expect(allDictFor(locale)['course.second-order.doc.compare.why.string']).toMatch(excited[locale]);
});
