import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../../lib/i18n/research-routes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/i18n/research-routes')>()),
  researchLocales: () => ['en', 'es'],
}));

import { paperLanguageNotice, paperTextLocale } from '../text-locale';
import { rs } from '../i18n';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

it.fails.each([
  ['it', 'Questa pagina è disponibile in inglese e spagnolo. Per le altre lingue viene visualizzato il testo inglese.'],
  ['de', 'Diese Seite ist auf Englisch und Spanisch verfügbar. In anderen Sprachen wird die englische Fassung angezeigt.'],
  ['fr', 'Cette page est disponible en anglais et espagnol. Pour les autres langues, la version anglaise est affichée.'],
])('known wrong result: #2595 %s notice for an English and Spanish paper names the languages in the notice’s own language', (locale, notice) => {
  setLocale(locale);
  expect(paperTextLocale('pastrana-2026')).toBe('en');
  expect(paperLanguageNotice('pastrana-2026', rs().researchLanguages)).toBe(notice);
});

it.each([
  ['en', 'This page is available in English and Spanish. Other languages display this page in English.'],
  ['es', 'Esta página está disponible en inglés y español. En los demás idiomas se muestra la versión en inglés.'],
])('%s notice for a paper written in the reader’s language lists its languages', (locale, notice) => {
  setLocale(locale);
  expect(paperTextLocale('pastrana-2026')).toBe(locale);
  expect(paperLanguageNotice('pastrana-2026', rs().researchLanguages)).toBe(notice);
});
