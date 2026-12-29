import { expect, it } from 'vitest';
import * as publicEntries from 'virtual:public-i18n';
import * as appEntries from 'virtual:app-i18n';
import { de as lazyDe } from 'virtual:app-i18n/de';
import { fr as lazyFr } from 'virtual:app-i18n/fr';
import { tr as lazyTr } from 'virtual:app-i18n/tr';
import { hu as lazyHu } from 'virtual:app-i18n/hu';
import { it as lazyIt } from 'virtual:app-i18n/it';
import { zh as lazyZh } from 'virtual:app-i18n/zh';
import { nl as lazyNl } from 'virtual:app-i18n/nl';
import { ru as lazyRu } from 'virtual:app-i18n/ru';
import { id as lazyId } from 'virtual:app-i18n/id';
import { ja as lazyJa } from 'virtual:app-i18n/ja';
import { vi as lazyVi } from 'virtual:app-i18n/vi';
import { ko as lazyKo } from 'virtual:app-i18n/ko';
import { pl as lazyPl } from 'virtual:app-i18n/pl';
import en from '../locales/en';
import es from '../locales/es';
import pt from '../locales/pt';
import de from '../locales/de';
import fr from '../locales/fr';
import tr from '../locales/tr';
import hu from '../locales/hu';
import itDict from '../locales/it';
import zh from '../locales/zh';
import nl from '../locales/nl';
import ru from '../locales/ru';
import id from '../locales/id';
import ja from '../locales/ja';
import vi from '../locales/vi';
import ko from '../locales/ko';
import pl from '../locales/pl';
import browserDe from '../locales/browser/de';
import fullDe from '../locales/full/de';
import browserFr from '../locales/browser/fr';
import fullFr from '../locales/full/fr';
import browserTr from '../locales/browser/tr';
import fullTr from '../locales/full/tr';
import browserHu from '../locales/browser/hu';
import fullHu from '../locales/full/hu';
import browserIt from '../locales/browser/it';
import fullIt from '../locales/full/it';
import browserZh from '../locales/browser/zh';
import fullZh from '../locales/full/zh';
import browserNl from '../locales/browser/nl';
import fullNl from '../locales/full/nl';
import browserRu from '../locales/browser/ru';
import fullRu from '../locales/full/ru';
import browserId from '../locales/browser/id';
import fullId from '../locales/full/id';
import browserJa from '../locales/browser/ja';
import fullJa from '../locales/full/ja';
import browserVi from '../locales/browser/vi';
import fullVi from '../locales/full/vi';
import browserKo from '../locales/browser/ko';
import fullKo from '../locales/full/ko';
import browserPl from '../locales/browser/pl';
import fullPl from '../locales/full/pl';
import { isComplete } from '../offered';
import type { Translations } from '../types';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const;
const LAZY = ['de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const;

async function mesherDictionary(locale: typeof LOCALES[number]): Promise<Translations> {
  if (!__PUBLIC_FEATURES__.proPlatesUnified) return {};
  const { default: dictionaries } = await import('virtual:mesher-i18n');
  return dictionaries[locale];
}

it('#2399 retains the diagram-game navigation label in the eager dictionary', () => {
  expect(publicEntries.en['landing.navGame']).toBe(en['landing.navGame']);
});

function expectExactPartition(expected: Translations, ...dictionaries: Translations[]) {
  const entries = dictionaries.flatMap(dictionary => Object.entries(dictionary));
  const combined = Object.fromEntries(entries);
  expect(Object.keys(combined)).toHaveLength(entries.length);
  expect(combined).toEqual(expected);
}

it.each(LOCALES.filter(isComplete))('#2365 %s dictionaries preserve every translation exactly once', async locale => {
  const source = { en, es, pt, de, fr, tr, hu, it: itDict, zh, nl, ru, id, ja, vi, ko, pl }[locale];
  const mesher = await mesherDictionary(locale);
  if (__PUBLIC_FEATURES__.proPlatesUnified) {
    expect(mesher).toEqual(Object.fromEntries(Object.entries(source).filter(([key]) => key.startsWith('mesher.'))));
  }
  expectExactPartition(source, publicEntries[locale], appEntries[locale], mesher);
});

it.each(LOCALES.filter((l) => !isComplete(l)))('%s, not offered, ships no public or app entries', locale => {
  expect(publicEntries[locale]).toEqual({});
  expect(appEntries[locale]).toEqual({});
});

it.each(LAZY.filter(isComplete))('%s lazy app dictionary shares public strings without dropping app translations', locale => {
  expect({ de: lazyDe, fr: lazyFr, tr: lazyTr, hu: lazyHu, it: lazyIt, zh: lazyZh, nl: lazyNl, ru: lazyRu, id: lazyId, ja: lazyJa, vi: lazyVi, ko: lazyKo, pl: lazyPl }[locale]).toEqual(appEntries[locale]);
});

it.each(([
  ['de', browserDe, fullDe],
  ['fr', browserFr, fullFr],
  ['tr', browserTr, fullTr],
  ['hu', browserHu, fullHu],
  ['it', browserIt, fullIt],
  ['zh', browserZh, fullZh],
  ['nl', browserNl, fullNl],
  ['ru', browserRu, fullRu],
  ['id', browserId, fullId],
  ['ja', browserJa, fullJa],
  ['vi', browserVi, fullVi],
  ['ko', browserKo, fullKo],
  ['pl', browserPl, fullPl],
] as const).filter(([locale]) => isComplete(locale)))('#2365 %s browser dictionaries match the Node-compatible full dictionary', async (locale, browser, full) => {
  expectExactPartition(full, browser, await mesherDictionary(locale));
});
