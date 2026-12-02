import type { ResultChange } from '../../src/lib/provenance/registry';

export const REGISTRY_LOCALES: readonly ['en', 'es', 'pt', 'de', 'fr', 'tr', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'];
export function resultChangeLocaleProblems(entry: Pick<ResultChange, 'id' | 'title' | 'explanation'>): string[];
