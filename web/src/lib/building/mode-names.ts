import type { BuildingMode } from './mode.svelte';

const WORKS: Record<string, string> = {
  es: 'Obra', en: 'Site', pt: 'Obra', de: 'Baustelle', fr: 'Chantier', tr: 'Şantiye', hu: 'Építkezés', it: 'Cantiere',
  zh: '施工', nl: 'Bouwplaats', ru: 'Стройка', id: 'Proyek', ja: '現場', vi: 'Công trường', ko: '현장', pl: 'Budowa',
};
export const modeName = (mode: BuildingMode, locale: string): string => (mode === 'bim' ? 'BIM' : WORKS[locale] ?? WORKS.en!);
