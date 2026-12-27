import { publicHref } from '../i18n/public-routes';
import { publishedLocale } from '../i18n/published';
import type { Locale } from '../i18n/offered';

const GUIDE = 'https://github.com/lambdaclass/stabileo/blob/main/docs/guide';

/** The user guide is written in Spanish and English. */
export const guideUrl = (locale: string): string => `${GUIDE}/${locale === 'es' ? 'es' : 'en'}/README.md`;

export const workbookHref = (locale: Locale): string => publicHref('/learn', publishedLocale('/learn', locale));
