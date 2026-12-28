import { describe, expect, it } from 'vitest';
import { PUBLIC_LOCALES } from '../../../../lib/i18n/offered';
import en from '../locales/en';
import { STUDIO_IDS, studioTitles } from '../titles';
import { tBatch } from '../../batch-i18n';
import { setPublicLocale } from '../../../../lib/i18n/store.svelte';
import { loadStrings } from '../kit/strings';
import { fill, tk, ts } from '../kit/i18n';

const files = import.meta.glob<{ default: Record<string, Record<string, string>> }>('../locales/*.ts', { eager: true });
const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const flat = (strings: Record<string, Record<string, string>>) => Object.entries(strings).flatMap(([group, words]) => Object.entries(words).map(([key, text]) => [`${group}.${key}`, text] as const));

describe('studio strings', () => {
  it('has a file for every public language and no other', () => {
    expect(Object.keys(files).map(f => /(\w+)\.ts$/.exec(f)![1]).sort()).toEqual([...PUBLIC_LOCALES].sort());
  });

  it.each(PUBLIC_LOCALES)('%s says every string, with the same values in it', (locale) => {
    const own = new Map(flat(files[`../locales/${locale}.ts`].default));
    const source = flat(en);
    expect([...own.keys()]).toEqual(source.map(([key]) => key));
    for (const [key, text] of source) {
      expect(own.get(key)!.trim(), key).not.toBe('');
      expect(holes(own.get(key)!), key).toEqual(holes(text));
    }
  });

  it.each(PUBLIC_LOCALES.filter(l => l !== 'en'))('%s is translated: long sentences differ from English and from every other language', (locale) => {
    const long = flat(en).filter(([, text]) => text.length > 40);
    for (const other of PUBLIC_LOCALES.filter(l => l !== locale)) {
      const theirs = new Map(flat(files[`../locales/${other}.ts`].default)), ours = new Map(flat(files[`../locales/${locale}.ts`].default));
      expect(long.filter(([key]) => ours.get(key) === theirs.get(key)).map(([key]) => key), other).toEqual([]);
    }
  });

  it('Spanish addresses the reader as vos, without dashes as asides', () => {
    const texts = [...flat(files['../locales/es.ts'].default).map(([, text]) => text), ...STUDIO_IDS.flatMap(id => studioTitles.es[`tools.${id}.subtitle`])];
    for (const text of texts) expect(text).not.toMatch(/—|(^|[\s(¿¡])(Arrastra|Toca|Mueve|Usa|Prueba|Agrega|Elige|Pega|Revisa|Mira|Acerca|Reparte|Dale tú|tú|puedes|quieres|tienes)[\s,.:]/);
  });

  it('shows English until a language arrives and the language from then on', async () => {
    setPublicLocale('es');
    await loadStrings('es');
    expect(tk('studio.undo')).toBe(files['../locales/es.ts'].default.common.undo);
    expect(ts('height')).toBe(files['../locales/es.ts'].default.truss.height);
    await expect(loadStrings('xx')).resolves.toBeUndefined();
    setPublicLocale('en');
    expect(tk('studio.undo')).toBe(en.common.undo);
  });

  it('fills the values it is given and leaves the others in sight', () => {
    expect(fill('{a} of {b}', { a: 0 })).toBe('0 of {b}');
  });
});

describe('studio titles', () => {
  it.each(PUBLIC_LOCALES)('%s names, describes and files every studio', (locale) => {
    setPublicLocale(locale);
    for (const id of STUDIO_IDS) for (const key of [`tools.${id}`, `tools.${id}.subtitle`]) {
      expect(tBatch(key), `${locale} ${key}`).toBe(studioTitles[locale][key]);
      expect(studioTitles[locale][key], `${locale} ${key}`).toBeTruthy();
      if (locale !== 'en') expect(studioTitles[locale][key], `${locale} ${key}`).not.toBe(studioTitles.en[key]);
    }
    setPublicLocale('en');
  });
});
