import { i18n } from '../i18n';
import { countryOf } from '../i18n/user-country';

const KEY = 'stabileo-country';
let fixed: string | null = null;

const stored = (): string | null => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' ? localStorage.getItem(KEY) : null;
  } catch { return null; }
};

/** The country new projects take their codes from: one fixed here or stored as `stabileo-country`, else the reader's (`countryOf`). */
export function workingCountry(): string {
  const languages = typeof navigator === 'undefined' ? [] : navigator.languages ?? [];
  return (fixed ?? stored() ?? countryOf(i18n.locale, i18n.chosenVariant, languages)).toUpperCase();
}

/** Fix the country for this session, or clear it with null. */
export function setWorkingCountry(country: string | null): void {
  fixed = country;
}
