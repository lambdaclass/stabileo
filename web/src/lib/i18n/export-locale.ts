import { ensureLocale } from './store.svelte';

export function ensureExportLocale(locale: string): Promise<void> {
  return ensureLocale(locale);
}
