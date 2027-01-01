import { registerFeatureDictionaries } from '../../../../lib/i18n/store.svelte';
import en from '../locales/en';

export type StudioStrings = { [G in keyof typeof en]: Record<keyof (typeof en)[G], string> };

const files = import.meta.glob<{ default: StudioStrings }>(['../locales/*.ts', '!../locales/en.ts']);
const loaded = new Map<string, Promise<void>>();

function register(locale: string, strings: StudioStrings) {
  const flat = Object.entries(strings).flatMap(([group, words]) => Object.entries(words).map(([key, text]) => [group === 'common' ? `studio.${key}` : `studio.${group}.${key}`, text]));
  registerFeatureDictionaries({ [locale]: Object.fromEntries(flat) });
}
register('en', en);

/** The studios' strings in one language; English, which comes with the page, stands in while they load or if they fail. */
export function loadStrings(locale: string): Promise<void> {
  const file = files[`../locales/${locale}.ts`];
  if (!file) return Promise.resolve();
  let request = loaded.get(locale);
  if (!request) {
    request = file().then(m => register(locale, m.default)).catch(error => { loaded.delete(locale); console.warn(`studio strings ${locale}: English fallback`, error); });
    loaded.set(locale, request);
  }
  return request;
}
