import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { LEGAL_VERSION, PRIVACY_VERSION } from '../legal';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { BASE_LOCALES } from '../../blog/base-locales';
import { ensureBlogLocale } from '../../blog/translations.svelte';
import '../../blog/pages';
import { termsPage } from '../../blog/pages/terms';
import { privacyPage } from '../../blog/pages/privacy';
import { usageDataPage } from '../../blog/pages/usage-data';
import { refundsPage } from '../../blog/pages/refunds';
import { datesIn, longDate, staleEffectiveDates, type DatedPage } from './effective-date';

const TRANSLATIONS = fileURLToPath(new URL('../../blog/translations', import.meta.url));
const DATED: DatedPage[] = [termsPage, privacyPage, usageDataPage, refundsPage];
const STATED: DatedPage[] = [termsPage, privacyPage];

const daysAfter = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const LATER = daysAfter(LEGAL_VERSION, 40);

function movedTo(date: string, page: DatedPage, except?: string): DatedPage {
  const i18n = Object.fromEntries(PUBLIC_LOCALES.map((locale) => [locale, { lead: `Stabileo. ${longDate(locale === except ? LEGAL_VERSION : date, locale)}.` }]));
  return { path: page.path, updated: date, i18n };
}

beforeAll(async () => {
  await Promise.all(PUBLIC_LOCALES.map(ensureBlogLocale));
});

describe('the date the legal texts take effect', () => {
  it('is one date in the versions, the pages and the sentence of every published language', () => {
    expect([...PUBLIC_LOCALES].sort()).toEqual([...BASE_LOCALES, ...readdirSync(TRANSLATIONS)].filter((l) => l !== 'hu' || PUBLIC_LOCALES.includes('hu')).sort());
    expect(PRIVACY_VERSION).toBe(LEGAL_VERSION);
    expect(staleEffectiveDates(LEGAL_VERSION, DATED, STATED, PUBLIC_LOCALES)).toEqual([]);
  });

  it('moving only the versions leaves every page and every language named as stale', () => {
    const stale = staleEffectiveDates(LATER, DATED, STATED, PUBLIC_LOCALES);
    expect(stale).toEqual([
      ...DATED.map((page) => `${page.path} updated: ${LEGAL_VERSION}`),
      ...STATED.flatMap((page) => PUBLIC_LOCALES.map((locale) => `${page.path} ${locale}: ${LEGAL_VERSION}`)),
    ]);
  });

  it('one language left behind is the only one named, whichever it is', () => {
    expect(staleEffectiveDates(LATER, [], STATED.map((page) => movedTo(LATER, page)), PUBLIC_LOCALES)).toEqual([]);
    for (const locale of PUBLIC_LOCALES) {
      const pages = [movedTo(LATER, termsPage), movedTo(LATER, privacyPage, locale)];
      expect(staleEffectiveDates(LATER, pages, pages, PUBLIC_LOCALES)).toEqual([`/privacy ${locale}: ${LEGAL_VERSION}`]);
    }
  });

  it('a missing sentence or a missing language is stale too', () => {
    const page = { ...movedTo(LATER, termsPage), i18n: { ...movedTo(LATER, termsPage).i18n, en: { lead: 'These terms apply.' }, ja: undefined } };
    expect(staleEffectiveDates(LATER, [], [page], PUBLIC_LOCALES).sort()).toEqual(['/terms en: no date', '/terms ja: no date']);
  });

  it('a historical date is accepted beside the one in force, and never in its place', () => {
    const previous = '2025-03-01';
    const withHistory = { ...movedTo(LATER, termsPage), blocks: [{ k: 'p', t: `Previous version: ${longDate(previous, 'en')}.` }] };
    withHistory.i18n.en!.lead += ` They replace those of ${longDate(previous, 'en')}.`;
    expect(staleEffectiveDates(LATER, [withHistory], [withHistory], PUBLIC_LOCALES)).toEqual([]);
    withHistory.i18n.en!.lead = `They replace those of ${longDate(previous, 'en')}.`;
    expect(staleEffectiveDates(LATER, [], [withHistory], PUBLIC_LOCALES)).toEqual([`/terms en: ${previous}`]);
  });
});

describe('reading a date in a sentence', () => {
  it('reads back every month and a one-digit day in every language', () => {
    for (const locale of PUBLIC_LOCALES) {
      for (let month = 1; month <= 12; month += 1) {
        for (const day of ['01', '08', '28']) {
          const iso = `2027-${String(month).padStart(2, '0')}-${day}`;
          expect(datesIn(`x ${longDate(iso, locale)} x`, locale), `${locale} ${iso}`).toEqual([iso]);
        }
      }
    }
  });

  it('does not take the 28th for the 8th or the 2nd, and reads the first of the month as people write it', () => {
    expect(datesIn('Rige desde el 28 de diciembre de 2026.', 'es')).toEqual(['2026-12-28']);
    expect(datesIn('2026. december 28-tól hatályos.', 'hu')).toEqual(['2026-12-28']);
    expect(datesIn('à compter du 1er janvier 2027', 'fr')).toEqual(['2027-01-01']);
    expect(datesIn('a partir de 1º de janeiro de 2027', 'pt')).toEqual(['2027-01-01']);
  });
});
