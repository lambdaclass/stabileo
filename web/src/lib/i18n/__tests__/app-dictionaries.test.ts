import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '../../..');
const KEY = 'engine.unavailable';
const ENGLISH = 'The calculation engine is not available';

type Store = typeof import('../store.svelte');

async function application(): Promise<Store> {
  vi.resetModules();
  const store: Store = await import('../store.svelte');
  await import('../app-dictionaries');
  return store;
}

describe('the application registers English and loads the language being read', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { vi.resetModules(); });

  it('App.svelte registers the English dictionary alone', () => {
    const app = readFileSync(join(SRC, 'App.svelte'), 'utf8');
    expect(app).toContain("import './lib/i18n/app-dictionaries';");
    expect(app).not.toContain('full-dictionaries');
    const registered = readFileSync(join(SRC, 'lib/i18n/app-dictionaries.ts'), 'utf8');
    expect([...registered.matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort()).toEqual(['./locales/steel/en', './store.svelte', 'virtual:app-i18n/en']);
  });

  it.each([
    ['es', 'El motor de cálculo no está disponible', 'El elemento no tiene material asignado.'],
    ['pt', 'O motor de cálculo não está disponível', 'O elemento não tem material atribuído.'],
  ])('%s reads English until its dictionary arrives, then its own text', async (locale, own, steel) => {
    const store = await application();
    expect(store.tAt(KEY, 'en')).toContain(ENGLISH);
    expect(store.dictFor(locale)[KEY]).toBeUndefined();
    expect(store.tAt(KEY, locale)).toContain(ENGLISH);
    await store.ensureLocale(locale);
    expect(store.dictFor(locale)[KEY]).toContain(own);
    expect(store.tAt(KEY, locale)).toContain(own);
    expect(store.dictFor(locale)['steel.family.noMaterial']).toContain(steel);
  });

  it('English needs no load', async () => {
    const store = await application();
    await store.ensureLocale('en');
    expect(store.dictFor('en')[KEY]).toContain(ENGLISH);
  });
});
