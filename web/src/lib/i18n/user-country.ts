import { findVariant } from './variants/registry';

/** The country a language is most used in, for a language with no regional variants offered. */
const HOME: Readonly<Record<string, string>> = {
  es: 'AR', en: 'US', pt: 'BR', de: 'DE', fr: 'FR', it: 'IT', nl: 'NL', hu: 'HU', tr: 'TR', pl: 'PL',
  ru: 'RU', id: 'ID', vi: 'VN', ja: 'JP', ko: 'KR', zh: 'CN',
};

/**
 * The country a person works in, as the app knows it: the regional variant they chose for the language they
 * read; else a region their browser names for that language; else the language's own country.
 */
export function countryOf(locale: string, chosenVariant: string, languages: readonly string[]): string {
  const chosen = findVariant(chosenVariant);
  if (chosen && chosen.locale === locale) return chosen.region;
  for (const tag of languages) {
    const [lang, ...rest] = tag.split(/[-_]/);
    if (lang?.toLowerCase() !== locale) continue;
    const region = rest.find((part) => /^[a-z]{2}$/i.test(part))?.toUpperCase();
    if (region) return region === 'UK' ? 'GB' : region;
  }
  return HOME[locale] ?? 'US';
}
