import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyVariantRules } from '../apply';
import { FORCE_SYMBOLS, VARIANT_KEY_RULES } from '../rules';
import { variantOverlays } from '../build';
import en from '../../locales/en';
import steelEn from '../../locales/steel/en';
import { setLocale, setVariant, t } from '../../store.svelte';
import { forceSymbol, planeForceSymbol } from '../../force-symbols';
import { COLUMNS } from '../../../engine/result-tables';
import { RESULT_CHOICES } from '../../../pro/result-choices';

vi.hoisted(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, String(v)),
    removeItem: (k: string) => void memory.delete(k),
  });
});

const base = { ...en, ...steelEn } as Record<string, string>;
const use = async (locale: string, variant: string) => {
  setLocale(locale);
  setVariant(variant);
  await vi.waitFor(() => { if (variant === 'en-IN') expect(t('ribbon.shearZ')).toBe('Fz'); });
};

afterEach(() => { setLocale('en'); setVariant('en-US'); });

describe('member forces in Indian English', () => {
  it('are Fx, Fy, Fz, Mx, My and Mz in every table column and results button', async () => {
    await use('en', 'en-IN');
    expect(COLUMNS.forces.map((c) => forceSymbol(c.label))).toEqual(['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']);
    expect(RESULT_CHOICES.flatMap((c) => (c.label ? [forceSymbol(c.label)] : []))).toEqual(['Fx', 'My', 'Fz', 'Mz', 'Fy', 'Mx']);
    expect(['N', 'V', 'M'].map(planeForceSymbol)).toEqual(['Fx', 'Fz', 'My']);
  });

  it('stay N, Vy, Vz and T everywhere else', async () => {
    for (const [locale, variant] of [['en', 'en-US'], ['en', 'en-GB'], ['es', 'es-AR'], ['pt', 'pt-BR']] as const) {
      await use(locale, variant);
      expect(['N', 'Vy', 'Vz', 'T', 'My', 'Mz'].map(forceSymbol), variant).toEqual(['N', 'Vy', 'Vz', 'T', 'My', 'Mz']);
      expect(['N', 'V', 'M'].map(planeForceSymbol), variant).toEqual(['N', 'V', 'M']);
    }
  });

  it('keep each component apart from the others', () => {
    for (const [id, map] of Object.entries(FORCE_SYMBOLS)) {
      const shown = ['N', 'Vy', 'Vz', 'T', 'My', 'Mz'].map((s) => map[s] ?? s);
      expect(new Set(shown).size, id).toBe(6);
    }
  });

  it('are written the same in the texts as on the buttons', () => {
    const overlay = variantOverlays()['en-IN'];
    for (const { keys } of VARIANT_KEY_RULES['en-IN']) {
      for (const key of keys) {
        expect(base[key], key).toBeDefined();
        expect(overlay[key], key).not.toBe(base[key]);
        expect(overlay[key], key).not.toMatch(/\b(N|Vy|Vz|T)\b(?!·)/);
      }
    }
  });

  it('leave no other English entry naming Vy or Vz in Indian English', () => {
    const overlay = variantOverlays()['en-IN'];
    const otherMeaning = /^fm\.|^shell\.comp\.|^loads\.is\.wind\.hint$/;
    const left = Object.keys(base).filter((k) => !otherMeaning.test(k) && /\bV[yz]\b/.test(overlay[k] ?? base[k]));
    expect(left).toEqual([]);
  });

  it('do not touch the design codes\' own symbols', () => {
    expect(applyVariantRules('Pu, Vu, Tu, Mux', Object.entries(FORCE_SYMBOLS['en-IN']))).toBe('Pu, Vu, Tu, Mux');
  });
});
