/// <reference types="vite/client" />

// The ESM build has the same factory as the package's CommonJS entry.
declare module 'rhino3dm/rhino3dm.module.js' {
  export { default } from 'rhino3dm';
}

/** The public pages' share of the dictionaries (vite.config.ts, `publicI18nPlugin`). */
declare module 'virtual:public-i18n' {
  export const en: Record<string, string>;
  export const es: Record<string, string>;
  export const pt: Record<string, string>;
  export const de: Record<string, string>;
  export const fr: Record<string, string>;
  export const tr: Record<string, string>;
  export const hu: Record<string, string>;
  export const it: Record<string, string>;
  export const zh: Record<string, string>;
  export const nl: Record<string, string>;
  export const ru: Record<string, string>;
  export const id: Record<string, string>;
  export const ja: Record<string, string>;
  export const vi: Record<string, string>;
  export const ko: Record<string, string>;
  export const pl: Record<string, string>;
  export const loaders: Partial<Record<'es' | 'pt' | 'de' | 'fr' | 'tr' | 'hu' | 'it' | 'zh' | 'nl' | 'ru' | 'id' | 'ja' | 'vi' | 'ko' | 'pl', () => Promise<{ default: Record<string, string> }>>>;
}

declare module 'virtual:blog-translations' {
  export const names: Record<string, string[]>;
  export const bodies: Record<string, Record<string, unknown>>;
  export const loaders: Record<string, () => Promise<{ default: Record<string, unknown> }>>;
}

declare module 'virtual:app-i18n' {
  export const en: Record<string, string>;
  export const es: Record<string, string>;
  export const pt: Record<string, string>;
  export const de: Record<string, string>;
  export const fr: Record<string, string>;
  export const tr: Record<string, string>;
  export const hu: Record<string, string>;
  export const it: Record<string, string>;
  export const zh: Record<string, string>;
  export const nl: Record<string, string>;
  export const ru: Record<string, string>;
  export const id: Record<string, string>;
  export const ja: Record<string, string>;
  export const vi: Record<string, string>;
  export const ko: Record<string, string>;
  export const pl: Record<string, string>;
}

declare module 'virtual:app-i18n/en' {
  export const en: Record<string, string>;
}
declare module 'virtual:app-i18n/es' {
  export const es: Record<string, string>;
}
declare module 'virtual:app-i18n/pt' {
  export const pt: Record<string, string>;
}
declare module 'virtual:app-i18n/de' {
  export const de: Record<string, string>;
}
declare module 'virtual:app-i18n/fr' {
  export const fr: Record<string, string>;
}
declare module 'virtual:app-i18n/tr' {
  export const tr: Record<string, string>;
}
declare module 'virtual:app-i18n/hu' {
  export const hu: Record<string, string>;
}
declare module 'virtual:app-i18n/it' {
  export const it: Record<string, string>;
}
declare module 'virtual:app-i18n/zh' {
  export const zh: Record<string, string>;
}
declare module 'virtual:app-i18n/nl' {
  export const nl: Record<string, string>;
}
declare module 'virtual:app-i18n/ru' {
  export const ru: Record<string, string>;
}
declare module 'virtual:app-i18n/id' {
  export const id: Record<string, string>;
}
declare module 'virtual:app-i18n/ja' {
  export const ja: Record<string, string>;
}
declare module 'virtual:app-i18n/vi' {
  export const vi: Record<string, string>;
}
declare module 'virtual:app-i18n/ko' {
  export const ko: Record<string, string>;
}
declare module 'virtual:app-i18n/pl' {
  export const pl: Record<string, string>;
}

declare module 'virtual:mesher-i18n' {
  const dictionaries: Record<string, Record<string, string>>;
  export default dictionaries;
}

declare module 'virtual:result-change-metadata' {
  const registry: { currentResultsVersion: number };
  export default registry;
}

declare module 'virtual:result-change-metadata?*' {
  const registry: { currentResultsVersion: number };
  export default registry;
}

declare module 'virtual:result-change-quantities' {
  const quantities: Record<string, NonNullable<import('./lib/provenance/registry').ResultChange['quantities']>>;
  export default quantities;
}

declare module 'virtual:coverage-census' {
  const census: import('./lib/coverage/types').Census;
  export default census;
}

declare module 'virtual:result-change-packed' {
  const packed: string;
  export default packed;
}

interface ImportMetaEnv {
}

declare const __PUBLIC_FEATURES__: import('../config/public-features.mjs').BuildFeatures;
declare const __PUBLIC_FEATURES_COMPILED__: true;
