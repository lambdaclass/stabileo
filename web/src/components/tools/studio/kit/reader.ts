import { i18n, publicI18n } from '../../../../lib/i18n/store.svelte';
import { browserLanguages } from '../../../../lib/i18n/browser-languages';
import { countryOf } from '../../../../lib/i18n/user-country';
import { codeOfCountry, type CodeId } from './catalog';

/** The steel code a reader starts with. */
export const readerCode = (): CodeId => codeOfCountry(countryOf(publicI18n.locale, i18n.chosenVariant, typeof navigator === 'undefined' ? [] : browserLanguages()));

export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
