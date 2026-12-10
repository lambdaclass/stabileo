import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blogLocaleModule, blogTranslationLocales, blogTranslationsIndex } from '../../../../scripts/blog-translations';
import { POSTS, writtenIn, inLocale } from '../index';
import { STANDING_PAGES } from '../pages';
import { unmatchedTranslations, blogLocaleArrived } from '../translations.svelte';

const WEB = join(__dirname, '../../../..');
const DIR = join(WEB, 'src/lib/blog/translations');

describe('blog translations arrive one language at a time', () => {
  it('the module a page loads first names every translation and holds none of them', () => {
    const locales = blogTranslationLocales(WEB, true);
    expect(locales).toEqual(readdirSync(DIR).sort());
    const index = blogTranslationsIndex(WEB, locales, false);
    expect(index).not.toMatch(/^import /m);
    expect(index).toContain('export const bodies = {};');
    for (const locale of locales) {
      expect(index).toContain(`${JSON.stringify(locale)}: () => import("virtual:blog-translations/${locale}")`);
      for (const file of readdirSync(join(DIR, locale))) expect(index, `${locale}/${file}`).toContain(JSON.stringify(file.slice(0, -3)));
    }
  });

  it('a language is one module holding each of its files under the file name', () => {
    const files = readdirSync(join(DIR, 'de')).filter((f) => f.endsWith('.ts')).sort();
    const module = blogLocaleModule(WEB, 'de');
    expect(module.match(/^import /gm)).toHaveLength(files.length);
    files.forEach((file, i) => {
      expect(module).toContain(`import m${i} from ${JSON.stringify(join(DIR, 'de', file))};`);
      expect(module).toContain(`${JSON.stringify(file.slice(0, -3))}: m${i}`);
    });
  });

  it('Hungarian is left out of a build without research', () => {
    expect(blogTranslationLocales(WEB, false)).toEqual(readdirSync(DIR).filter((l) => l !== 'hu').sort());
  });

  it('the bundled variant imports every language and offers no loader', () => {
    const index = blogTranslationsIndex(WEB, ['de', 'fr'], true);
    expect(index).toContain('import l0 from "virtual:blog-translations/de";');
    expect(index).toContain('export const bodies = {"de": l0, "fr": l1};');
    expect(index).toContain('export const loaders = {};');
  });

  it('every translation file belongs to a post or a standing page', () => {
    expect(POSTS.length + STANDING_PAGES.length).toBeGreaterThan(0);
    expect(unmatchedTranslations()).toEqual([]);
  });

  it('a post is written in each language that has its file, and read from it', () => {
    for (const locale of readdirSync(DIR)) {
      expect(blogLocaleArrived(locale)).toBe(true);
      for (const file of readdirSync(join(DIR, locale)).filter((f) => !f.startsWith('page-'))) {
        const post = POSTS.find((p) => p.slug === file.slice(0, -3))!;
        expect(writtenIn(post.i18n), `${locale}/${file}`).toContain(locale);
        expect(inLocale(post.i18n, locale as 'de')).toBe((post.i18n as Record<string, unknown>)[locale]);
        expect(inLocale(post.i18n, locale as 'de')).not.toBe(post.i18n.en);
      }
    }
  });
});

describe('a language that is downloaded', () => {
  afterEach(() => { vi.doUnmock('virtual:blog-translations'); vi.resetModules(); });

  const texts = () => ({ en: { title: 'en' }, es: { title: 'es' }, pt: { title: 'pt' } }) as Record<string, { title: string }>;

  async function lazily(load: () => Promise<{ default: Record<string, unknown> }>) {
    vi.resetModules();
    vi.doMock('virtual:blog-translations', () => ({ names: { de: ['a-post'] }, bodies: {}, loaders: { de: load } }));
    const translations = await import('../translations.svelte');
    const types = await import('../types');
    const post = { slug: 'a-post', i18n: texts() };
    translations.addTranslations([post], (p) => p.slug);
    return { translations, types, post };
  }

  it('is offered before it arrives, reads English meanwhile, and its own text once it is in', async () => {
    const { translations, types, post } = await lazily(async () => ({ default: { 'a-post': { title: 'de' } } }));
    expect(types.writtenIn(post.i18n as never)).toContain('de');
    expect(translations.blogLocaleArrived('de')).toBe(false);
    expect(translations.blogLocaleSettled('de')).toBe(false);
    expect(types.inLocale(post.i18n as never, 'de')).toEqual({ title: 'en' });
    await translations.ensureBlogLocale('de');
    expect(translations.blogLocaleArrived('de')).toBe(true);
    expect(types.inLocale(post.i18n as never, 'de')).toEqual({ title: 'de' });
  });

  it('settles in English when its download fails, and is asked for again the next time', async () => {
    let calls = 0;
    const { translations, types, post } = await lazily(async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return { default: { 'a-post': { title: 'de' } } };
    });
    await expect(translations.ensureBlogLocale('de')).rejects.toThrow('offline');
    expect(translations.blogLocaleArrived('de')).toBe(false);
    expect(translations.blogLocaleSettled('de')).toBe(true);
    expect(types.inLocale(post.i18n as never, 'de')).toEqual({ title: 'en' });
    await translations.ensureBlogLocale('de');
    expect(calls).toBe(2);
    expect(types.inLocale(post.i18n as never, 'de')).toEqual({ title: 'de' });
  });

  it('does not hide a text that was never one of its files', async () => {
    const { types } = await lazily(async () => ({ default: {} }));
    const loose = { ...texts(), de: { title: 'inline' } };
    expect(types.inLocale(loose as never, 'de')).toEqual({ title: 'inline' });
  });
});

it('a stray file beside the language folders is not taken for a language', () => {
  const root = mkdtempSync(join(tmpdir(), 'blog-translations-'));
  try {
    mkdirSync(join(root, 'src/lib/blog/translations/de'), { recursive: true });
    writeFileSync(join(root, 'src/lib/blog/translations/de/a.ts'), 'export default {};');
    writeFileSync(join(root, 'src/lib/blog/translations/.DS_Store'), '');
    expect(blogTranslationLocales(root, true)).toEqual(['de']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
