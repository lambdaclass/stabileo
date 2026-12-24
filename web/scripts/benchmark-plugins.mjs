import { featureDefines, featuresForMode } from '../config/public-features.mjs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resultChangeMetadataPlugin } from './result-change-metadata.mjs';

const PUBLIC = 'virtual:public-i18n';
const APP = 'virtual:app-i18n';
const LAZY_LOCALES = ['de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'];

function localeExport(locale, path) {
  const file = fileURLToPath(new URL(`../src/lib/i18n/locales/${path}.ts`, import.meta.url));
  return `export { default as ${locale} } from ${JSON.stringify(file)};`;
}

// Benchmarks have no public landing page: load dictionaries directly
// instead of the application's public-page-only translation split.
export function benchmarkPlugins() {
  const ids = [PUBLIC, APP, ...['en', 'es', 'pt', ...LAZY_LOCALES].map(locale => `${APP}/${locale}`)];
  return [resultChangeMetadataPlugin(), {
    name: 'benchmark-i18n',
    config(_config, { mode }) { return { define: featureDefines(featuresForMode(mode)) }; },
    resolveId(source) { return ids.includes(source) ? '\0' + source : null; },
    load(resolved) {
      const id = resolved.slice(1);
      if (resolved[0] !== '\0' || !ids.includes(id)) return null;
      if (id === PUBLIC) {
        return ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl']
          .map(locale => localeExport(locale, LAZY_LOCALES.includes(locale) ? `full/${locale}` : locale)).join('\n') + '\nexport const loaders = {};';
      }
      if (id === APP) return ['en', 'es', 'pt'].map(locale => localeExport(locale, locale)).join('\n');
      const locale = id.slice(APP.length + 1);
      return localeExport(locale, locale);
    },
  }, svelte()];
}

// As vite.config.ts does for the app's workers: a worker shows no text, so the dictionaries its
// imports reach are empty there.
export function benchmarkWorkerPlugins() {
  const locales = ['en', 'es', 'pt', ...LAZY_LOCALES];
  const virtual = (s) => s === PUBLIC || s === APP || s.startsWith(`${APP}/`) || s === 'virtual:mesher-i18n';
  return [{
    name: 'benchmark-worker-i18n',
    resolveId(source) { return virtual(source) ? '\0worker:' + source : null; },
    load(resolved) {
      if (!resolved.startsWith('\0worker:')) return null;
      const id = resolved.slice('\0worker:'.length);
      if (id === 'virtual:mesher-i18n') return 'export default {};';
      const langs = id.startsWith(`${APP}/`) ? [id.slice(APP.length + 1)] : locales;
      return langs.map((l) => `export const ${l} = {};`).join('\n') + (id === PUBLIC ? '\nexport const loaders = {};' : '');
    },
  }];
}
