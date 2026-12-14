import { publicI18n } from '../../../lib/i18n/store.svelte';
import { en, type Strings } from './strings-en';

export const translations: Record<string, Strings> = { en };
export const westergaardStrings = (): Strings => translations[publicI18n.locale] ?? en;
