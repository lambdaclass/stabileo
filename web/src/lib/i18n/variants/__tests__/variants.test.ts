import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyVariantRules } from '../apply';
import { variantOverlays } from '../build';
import { LANGUAGE_VARIANTS, baseVariant, detectVariant, findVariant, flagEmoji } from '../registry';
import { VARIANT_RULES } from '../rules';
import es from '../../locales/es';
import en from '../../locales/en';
import pt from '../../locales/pt';
import steelEs from '../../locales/steel/es';
import steelEn from '../../locales/steel/en';
import steelPt from '../../locales/steel/pt';
import { i18n, setLocale, setVariant, t } from '../../store.svelte';

const committed = import.meta.glob<{ default: Record<string, string> }>('../overlays/*.ts', { eager: true });
const overlayOf = (id: string) => committed[`../overlays/${id}.ts`]?.default;
const BASE: Record<string, Record<string, string>> = {
  es: { ...es, ...steelEs } as Record<string, string>,
  en: { ...en, ...steelEn } as Record<string, string>,
  pt: { ...pt, ...steelPt } as Record<string, string>,
};

describe('variant registry', () => {
  it('starts each language with the variant its dictionary is written in', () => {
    expect(baseVariant('es')?.id).toBe('es-AR');
    expect(baseVariant('en')?.id).toBe('en-US');
    expect(baseVariant('pt')?.id).toBe('pt-BR');
    expect(baseVariant('de')).toBeUndefined();
  });

  it('gives every non-base variant rules and a committed overlay, and the base ones neither', () => {
    for (const [locale, list] of Object.entries(LANGUAGE_VARIANTS)) {
      for (const v of list!) {
        const isBase = v.id === baseVariant(locale)?.id;
        expect(VARIANT_RULES[v.id] === undefined, v.id).toBe(isBase);
        expect(overlayOf(v.id) === undefined, v.id).toBe(isBase);
      }
    }
  });

  it('detects the browser region, maps UK to GB and falls back to the base', () => {
    expect(detectVariant('es', ['es-MX', 'en-US'])?.id).toBe('es-MX');
    expect(detectVariant('en', ['en-UK'])?.id).toBe('en-GB');
    expect(detectVariant('en', ['en-NG'])?.id).toBe('en-GB');
    expect(detectVariant('en', ['en-PK'])?.id).toBe('en-US');
    expect(detectVariant('es', ['es-EC'])?.id).toBe('es-EC');
    expect(detectVariant('es', ['es-BO'])?.id).toBe('es-BO');
    expect(detectVariant('en', ['fr-FR', 'en_IN'])?.id).toBe('en-IN');
    expect(detectVariant('es', ['es-VE'])?.id).toBe('es-AR');
    expect(detectVariant('pt', ['en-US'])?.id).toBe('pt-BR');
    expect(detectVariant('es', [])?.id).toBe('es-AR');
  });

  it('finds only offered variants and draws regional-indicator flags', () => {
    expect(findVariant('es-CL')?.region).toBe('CL');
    expect(findVariant('es-VE')).toBeUndefined();
    expect(findVariant('')).toBeUndefined();
    expect(flagEmoji('AR')).toBe('🇦🇷');
  });
});

describe('applyVariantRules', () => {
  const rules = VARIANT_RULES['es-PE'];

  it('replaces whole words in every casing, longest phrase first', () => {
    expect(applyVariantRules('Hormigón armado y hormigón simple', rules)).toBe('Concreto armado y concreto simple');
    expect(applyVariantRules('HORMIGÓN', rules)).toBe('CONCRETO');
    expect(applyVariantRules('el hormigonado de la platea', rules)).toBe('el hormigonado de la losa de cimentación');
  });

  it('leaves placeholders, code, URLs and HTML tags alone', () => {
    expect(applyVariantRules('{hormigón} `hormigón` https://x.org/hormigón <b class="hormigón">hormigón</b>', rules))
      .toBe('{hormigón} `hormigón` https://x.org/hormigón <b class="hormigón">concreto</b>');
  });

  it('spells British English without touching words that merely contain the US form', () => {
    expect(applyVariantRules('Color the center line; analyze the meter', VARIANT_RULES['en-GB'])).toBe('Colour the centre line; analyse the metre');
    expect(applyVariantRules('Diameter, parameters, colorless', VARIANT_RULES['en-GB'])).toBe('Diameter, parameters, colorless');
    expect(applyVariantRules('analyze', VARIANT_RULES['en-CA'])).toBe('analyze');
  });
});

describe('committed overlays', () => {
  const generated = variantOverlays();

  it('match the generator, so a dictionary change without regenerating fails here', () => {
    for (const [id, overlay] of Object.entries(generated)) {
      expect(overlayOf(id), `${id}: run npx tsx scripts/build-language-variants.ts`).toEqual(overlay);
    }
  });

  it('only change existing keys and keep every placeholder', () => {
    const placeholders = (s: string) => (s.match(/\{[^}]*\}/g) ?? []).sort();
    for (const [id, overlay] of Object.entries(generated)) {
      const base = BASE[id.split('-')[0]];
      expect(Object.keys(overlay).length, id).toBeGreaterThan(0);
      for (const [key, text] of Object.entries(overlay)) {
        expect(base[key], `${id} ${key}`).toBeDefined();
        expect(text).not.toBe(base[key]);
        expect(placeholders(text), `${id} ${key}`).toEqual(placeholders(base[key]));
      }
    }
  });
});

describe('store', () => {
  const key = Object.keys(overlayOf('es-MX')!).find((k) => BASE.es[k].includes('hormigón'))!;
  const settle = () => new Promise((r) => setTimeout(r, 0));

  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, String(v)),
    removeItem: (k: string) => void memory.delete(k),
    clear: () => memory.clear(),
  });

  beforeEach(async () => {
    localStorage.clear();
    setLocale('es');
    setVariant('es-AR');
    await settle();
  });

  it('reads the variant overlay before the base dictionary and remembers the choice per language', async () => {
    expect(t(key)).toBe(BASE.es[key]);
    setVariant('es-MX');
    await settle();
    expect(i18n.variant).toBe('es-MX');
    expect(t(key)).toBe(overlayOf('es-MX')![key]);
    expect(JSON.parse(localStorage.getItem('stabileo-lang-variant')!)).toMatchObject({ es: 'es-MX' });
  });

  it('refuses a variant of another language', async () => {
    setVariant('en-GB');
    await settle();
    expect(i18n.variant).toBe('es-AR');
  });

  it('restores the remembered variant when the language comes back', async () => {
    setVariant('es-CL');
    setLocale('en');
    setVariant('en-GB');
    await settle();
    expect(t('config.view')).toBe((overlayOf('en-GB')!['config.view'] ?? BASE.en['config.view']));
    setLocale('es');
    await settle();
    expect(i18n.variant).toBe('es-CL');
    expect(JSON.parse(localStorage.getItem('stabileo-lang-variant')!)).toEqual({ es: 'es-CL', en: 'en-GB' });
  });
});
