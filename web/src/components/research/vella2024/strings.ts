import { publicI18n } from '../../../lib/i18n/store.svelte';
import { en, type Strings } from './strings-en';
import { es } from './strings-es';
import { pt } from './strings-pt';
import { de } from './strings-de';
import { fr } from './strings-fr';
import { tr } from './strings-tr';
import { hu } from './strings-hu';
import { it } from './strings-it';
import { nl } from './strings-nl';
import { ru } from './strings-ru';
import { zh } from './strings-zh';
import { id } from './strings-id';
import { ja } from './strings-ja';
import { vi } from './strings-vi';
import { ko } from './strings-ko';
import { pl } from './strings-pl';

export const translations: Record<string, Strings> = { en, es, pt, de, fr, tr, hu, zh };
Object.assign(translations, { it, nl, ru, id, ja, vi, ko, pl });
export const snapStrings = (): Strings => translations[publicI18n.locale] ?? en;

export function paperClaims(copy: Strings, transitionPassed: boolean) {
  return {
    reproduced: transitionPassed ? [copy.transitionClaim, ...copy.reproduces] : copy.reproduces,
    missed: transitionPassed ? copy.doesnt : [copy.transitionClaim, ...copy.doesnt],
  };
}
