import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { findStandingPage } from '../../blog/pages';
import { LOCALE_NAMES } from '../../i18n/offered';
import { allDictFor } from '../../i18n/locales/all';

const source = (path: string) => readFileSync(new URL(`../../../components/${path}`, import.meta.url), 'utf8');

it.each(['account/AuthDialog.svelte', 'register/RegisterPage.svelte'])(
  'known wrong result: #765 T31 — signup never silently opts into research (%s: a visible box that starts unticked, and only what the user ticks is sent)',
  (path) => {
    const text = source(path);
    expect(text).toMatch(/let allowResearch = \$state\(false\)/);
    expect(text).not.toMatch(/allowResearch = true/);
    expect(text).toMatch(/bind:checked=\{allowResearch\}/);
    expect(text).toMatch(/model_research: allowResearch/);
    expect(text).not.toMatch(/model_research:\s*(true|false)/);
  },
);

const STARTS_OFF: Record<string, [terms: string, hint: string]> = {
  es: ['solo si lo activás: viene apagado', 'Viene apagado'],
  en: ['only if you turn it on: it starts off', 'Off unless you turn it on'],
  pt: ['só se você ativar: vem desligado', 'Vem desligado'],
  de: ['Es ist standardmäßig aus', 'Standardmäßig aus'],
  fr: ['désactivé par défaut', 'Désactivé par défaut'],
  tr: ['varsayılan olarak kapalıdır', 'Varsayılan olarak kapalıdır'],
  hu: ['alapból ki van kapcsolva', 'Alapból ki van kapcsolva'],
  it: ['solo se lo attivi: è disattivato', 'È disattivato'],
  zh: ['默认关闭', '默认关闭'],
  nl: ['het staat standaard uit', 'Staat standaard uit'],
  ru: ['по умолчанию выключено', 'По умолчанию выключено'],
  id: ['defaultnya nonaktif', 'Nonaktif secara default'],
  ja: ['初期状態はオフ', '初期状態はオフ'],
  vi: ['mặc định tắt', 'Mặc định tắt'],
  ko: ['기본값은 꺼짐', '기본값은 꺼짐'],
  pl: ['domyślnie jest wyłączone', 'Domyślnie wyłączone'],
};

it('covers every language the app can offer', () => {
  expect(Object.keys(STARTS_OFF).sort()).toEqual(Object.keys(LOCALE_NAMES).sort());
});

it.each(Object.entries(STARTS_OFF))('%s: the Terms and the profile hint say research use of saved projects starts off', (locale, [terms, hint]) => {
  expect(JSON.stringify(findStandingPage('/terms')?.i18n[locale as 'en'])).toContain(terms);
  expect(allDictFor(locale)['account.researchHint']).toContain(hint);
});
