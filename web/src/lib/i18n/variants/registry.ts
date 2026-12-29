import type { Locale } from '../offered';

/** A country's way of naming things in one of the offered languages. The first variant of each language is the one its dictionary is written in. */
export interface LanguageVariant {
  id: string;
  locale: Locale;
  region: string;
}

const variants = (locale: Locale, regions: string[]): LanguageVariant[] =>
  regions.map((region) => ({ id: `${locale}-${region}`, locale, region }));

export const LANGUAGE_VARIANTS: Partial<Record<Locale, readonly LanguageVariant[]>> = {
  es: variants('es', ['AR', 'UY', 'CL', 'BO', 'PE', 'EC', 'CO', 'MX', 'ES']),
  en: variants('en', ['US', 'GB', 'CA', 'IN', 'AU']),
  pt: variants('pt', ['BR', 'PT']),
};

export function variantsFor(locale: string): readonly LanguageVariant[] {
  return LANGUAGE_VARIANTS[locale as Locale] ?? [];
}

export function baseVariant(locale: string): LanguageVariant | undefined {
  return variantsFor(locale)[0];
}

export function findVariant(id: string | null | undefined): LanguageVariant | undefined {
  if (!id) return undefined;
  const locale = id.split('-')[0];
  return variantsFor(locale).find((v) => v.id === id);
}

/** Regions without a variant of their own that write as another one does: Nigeria designs to the BS codes. */
const WRITES_AS: Readonly<Record<string, string>> = { UK: 'GB', NG: 'GB' };

/** The variant a browser asks for in `locale`, from the first of its languages that names a region we offer. */
export function detectVariant(locale: string, languages: readonly string[]): LanguageVariant | undefined {
  for (const tag of languages) {
    const [lang, ...rest] = tag.split(/[-_]/);
    if (lang?.toLowerCase() !== locale) continue;
    const region = rest.find((part) => /^[a-z]{2}$/i.test(part))?.toUpperCase();
    const match = region ? variantsFor(locale).find((v) => v.region === region || v.region === WRITES_AS[region]) : undefined;
    if (match) return match;
  }
  return baseVariant(locale);
}

export function flagEmoji(region: string): string {
  return String.fromCodePoint(...[...region.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const showsFlags = typeof navigator === 'undefined' || !/Windows/.test(navigator.userAgent);

/** Flag and country name; Windows draws no flag emoji, so there the region code stands in for it. */
export function variantLabel(variant: LanguageVariant, displayLocale: string): string {
  return regionLabel(variant.region, displayLocale);
}

/** The flag, or the region code where flags are not drawn, and the country's name. */
export function regionLabel(region: string, displayLocale: string): string {
  return `${regionMark(region)} ${regionName(region, displayLocale)}`;
}

export function regionMark(region: string): string {
  return showsFlags ? flagEmoji(region) : region;
}

/** The country's name in `displayLocale`, falling back to the region code where Intl has no names. */
export function regionName(region: string, displayLocale: string): string {
  try {
    return new Intl.DisplayNames([displayLocale], { type: 'region' }).of(region) ?? region;
  } catch {
    return region;
  }
}
