import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiTranslations } from '../ai-translations';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';
import { publicI18n, registerFeatureDictionaries, setPublicLocale, tPublic } from '../../../lib/i18n/store.svelte';

const source = readFileSync(join(import.meta.dirname, '../LandingAi.svelte'), 'utf8');
const english = Object.keys(aiTranslations.en).sort();

describe('the landing AI section copy', () => {
  it('holds every key the section reads, and the steps it builds at runtime', () => {
    const literal = [...source.matchAll(/t\('(landingAi\.[A-Za-z0-9]+)'\)/g)].map((m) => m[1]);
    const count = [...source.matchAll(/\{ n: (\d), base: '/g)].length;
    expect(count).toBe(4);
    const parts = [...source.matchAll(/landingAi\.step\$\{s\.n\}([A-Za-z]+)`/g)].map((m) => m[1]);
    expect(new Set(parts)).toEqual(new Set(['H', 'P', 'Alt']));
    const steps = Array.from({ length: count }, (_, i) => parts.map((p) => `landingAi.step${i + 1}${p}`)).flat();
    for (const key of [...literal, ...steps]) expect(english, key).toContain(key);
    expect(new Set([...literal, ...steps])).toEqual(new Set(english));
  });

  for (const locale of PUBLIC_LOCALES) {
    it(`is complete in ${locale}`, () => {
      const dict = aiTranslations[locale];
      expect(dict, locale).toBeDefined();
      expect(Object.keys(dict).sort()).toEqual(english);
      for (const [key, value] of Object.entries(dict)) expect(value.trim(), `${locale} ${key}`).not.toBe('');
    });
  }

  it('is read in the visitor’s language once the section registers it', () => {
    registerFeatureDictionaries({ es: aiTranslations.es, en: aiTranslations.en });
    const before = publicI18n.locale;
    setPublicLocale('es');
    expect(tPublic('landingAi.step1H')).toBe(aiTranslations.es['landingAi.step1H']);
    setPublicLocale('en');
    expect(tPublic('landingAi.step1H')).toBe(aiTranslations.en['landingAi.step1H']);
    setPublicLocale(before);
  });
});
