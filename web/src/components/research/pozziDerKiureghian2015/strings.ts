import { publicI18n } from '../../../lib/i18n/store.svelte';
import { en, type Strings } from './strings-en';
import { es } from './strings-es';
import { pt } from './strings-pt';
import { de } from './strings-de';
import { fr } from './strings-fr';
import { tr } from './strings-tr';
import { hu } from './strings-hu';
import { it } from './strings-it';
import { zh } from './strings-zh';
import { nl } from './strings-nl';
import { ru } from './strings-ru';

export const translations: Record<'en' | 'es' | 'pt' | 'de' | 'fr' | 'tr' | 'hu' | 'it' | 'zh' | 'nl' | 'ru', Strings> = { en, es, pt, de, fr, tr, hu, it, zh, nl, ru };
export const floorLocale = (): keyof typeof translations => (publicI18n.locale in translations ? publicI18n.locale as keyof typeof translations : 'en');
export const floorStrings = (): Strings => translations[floorLocale()];
