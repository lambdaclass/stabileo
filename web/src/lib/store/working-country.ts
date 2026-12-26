import { i18n } from '../i18n';
import { countryOf } from '../i18n/user-country';
import { browserLanguages, reportedLanguages } from '../i18n/browser-languages';

const KEY = 'stabileo-country';
let fixed: string | null = null;

const stored = (): string | null => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' ? localStorage.getItem(KEY) : null;
  } catch { return null; }
};

/** The country new projects take their codes from: one fixed here or stored as `stabileo-country`, else the reader's (`countryOf`). */
export function workingCountry(): string {
  return (fixed ?? stored() ?? countryOf(i18n.locale, i18n.chosenVariant, browserLanguages())).toUpperCase();
}

/** The country the browser's languages name on their own, where it is not the one worked in: projects were once born with its codes. */
export function misreportedCountry(): string | null {
  const reported = countryOf(i18n.locale, i18n.chosenVariant, reportedLanguages()).toUpperCase();
  return reported === workingCountry() ? null : reported;
}

const CHECKED = 'stabileo-country-checked';

/** Whether this browser's saved session is still to be read for projects born under a misreported country: true once, so codes chosen since are never taken for it. */
export function countryCheckDue(): boolean {
  try {
    if (localStorage.getItem(CHECKED)) return false;
    localStorage.setItem(CHECKED, '1');
  } catch { return false; }
  return true;
}

/** Fix the country for this session, or clear it with null. */
export function setWorkingCountry(country: string | null): void {
  fixed = country;
}
