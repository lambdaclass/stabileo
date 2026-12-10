import { en } from 'virtual:app-i18n/en';
import steelEn from './locales/steel/en';
import { registerDictionaries } from './store.svelte';

registerDictionaries({ en: { ...en, ...steelEn } });
