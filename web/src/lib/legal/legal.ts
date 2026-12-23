import { publicHref } from '../i18n/public-routes';
import type { PublicLocale } from '../i18n/store.svelte';

export const LEGAL_VERSION = '2026-12-22';
// The terms' version, which every account accepts again when it changes; the privacy pages carry their own date.
export const PRIVACY_VERSION = '2026-12-23';

export const TERMS_PATH = '/terms';
export const PRIVACY_PATH = '/privacy';
export const USAGE_DATA_PATH = '/usage-data';

const PUBLIC: readonly PublicLocale[] = ['es', 'en', 'pt'];

export function legalHref(path: string, locale: string): string {
  return publicHref(path, (PUBLIC as readonly string[]).includes(locale) ? (locale as PublicLocale) : 'en');
}
