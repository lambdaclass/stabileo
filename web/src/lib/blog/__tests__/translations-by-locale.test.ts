import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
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
