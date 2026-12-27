import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '../../i18n/full-dictionaries';
import { dictFor } from '../../i18n/store.svelte';
import { stepsEn, stepsEs, stepsPt } from '../../i18n/locales/steps';
import { findStandingPage } from '../../blog/pages';
import { LESSON_ORDER } from '../../blog/pages/learn-parts';
import type { Block } from '../../blog/types';
import { LESSONS } from '../../../../e2e/learn/lessons';
import { LEARN_MODELS } from '..';
import { guideUrl, workbookHref } from '../links';

const LANGS = ['en', 'es', 'pt'] as const;
type Lang = (typeof LANGS)[number];
const page = (slug: string) => findStandingPage(slug ? `/learn/${slug}` : '/learn')!;
const blocks = (slug: string, lang: Lang) => page(slug).i18n[lang].blocks;

const texts = (list: Block[]) => list.flatMap((b) => (b.k === 'ul' || b.k === 'ol' ? b.items : b.k === 'p' || b.k === 'note' ? [b.t] : []));
const quoted = (text: string) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);

const keys = {} as Record<Lang, Map<string, Set<string>>>;
beforeAll(() => {
  const steps = { en: stepsEn, es: stepsEs, pt: stepsPt };
  for (const lang of LANGS) {
    const byText = (keys[lang] = new Map());
    for (const [key, text] of Object.entries({ ...steps[lang], ...dictFor(lang) })) {
      for (const form of [text, text.replace(/ ?\(\{n\}\)$/, ''), text.replace(/:$/, '')]) (byText.get(form) ?? byText.set(form, new Set()).get(form)!).add(key);
    }
  }
});

describe('the workbook', () => {
  it('has the same exercises in the index, the pages, the models and the recorded steps', () => {
    const linked = blocks('', 'en').flatMap((b) => (b.k === 'link' && b.slug.startsWith('/learn/') ? [b.slug.slice('/learn/'.length)] : []));
    expect(linked).toEqual([...LESSON_ORDER]);
    expect(Object.keys(LESSONS)).toEqual([...LESSON_ORDER]);
    expect(Object.keys(LEARN_MODELS).filter((id) => !id.startsWith('learn-start-'))).toEqual(LESSON_ORDER.map((slug) => `learn-${slug}`));
    for (const slug of LESSON_ORDER) expect(page(slug)?.kind, slug).toBe('lesson');
  });

  it('opens the empty project and the finished model in the workspace the exercise is for', () => {
    for (const slug of LESSON_ORDER) {
      const { workspace } = LESSONS[slug];
      const mode = workspace === 'pro' ? 'pro' : 'basic';
      expect(LEARN_MODELS[`learn-${slug}`].workspace, slug).toBe(workspace);
      for (const lang of LANGS) {
        expect(blocks(slug, lang).flatMap((b) => (b.k === 'app' ? [[b.mode, b.query]] : [])), `${slug} ${lang}`)
          .toEqual([[mode, `example=learn-start-${workspace}`], [mode, `example=learn-${slug}`]]);
      }
    }
  });

  it('gives every result a value and a hand check, and shows pictures that are published', () => {
    for (const slug of LESSON_ORDER) for (const lang of LANGS) {
      const list = blocks(slug, lang);
      for (const b of list) {
        if (b.k === 'table') for (const row of b.rows) expect(row.every((cell) => cell && !/undefined|NaN/.test(cell)), `${slug} ${lang}: ${row}`).toBe(true);
        if (b.k === 'img') for (const file of ['800.avif', '800.webp', '1600.avif', '1600.webp']) {
          expect(existsSync(join(__dirname, '../../../../public/screenshots', `${b.base}-${file}`)), `${b.base}-${file}`).toBe(true);
        }
      }
      expect(list.filter((b) => b.k === 'img').length, slug).toBeGreaterThan(0);
    }
  });
});

describe('the labels the pages name', () => {
  for (const slug of ['', ...LESSON_ORDER]) {
    it(`/learn/${slug}: each one is on a button or a heading of the app, the same one in every language`, () => {
      const items = LANGS.map((lang) => texts(blocks(slug, lang)).map(quoted));
      const wrong: string[] = [];
      items[0]!.forEach((_, i) => {
        const [en, es, pt] = items.map((of) => of[i]!);
        if (en!.length !== es!.length || en!.length !== pt!.length) return void wrong.push(`${i}: ${en} | ${es} | ${pt}`);
        en!.forEach((label, k) => {
          const of = [keys.en.get(label), keys.es.get(es![k]!), keys.pt.get(pt![k]!)];
          const shared = [...(of[0] ?? [])].some((key) => of[1]?.has(key) && of[2]?.has(key));
          if (!shared) wrong.push(`${i}: ${label}${of[0] ? '' : ' (?)'} | ${es![k]}${of[1] ? '' : ' (?)'} | ${pt![k]}${of[2] ? '' : ' (?)'}`);
        });
      });
      expect(wrong).toEqual([]);
    });
  }
});

describe('the links from the app', () => {
  it('open the workbook in a language it is published in', () => {
    expect(workbookHref('es')).toBe('/es/learn/');
    expect(workbookHref('pt')).toBe('/pt/learn/');
    expect(workbookHref('ja')).toBe('/en/learn/');
  });

  it('open the guide in Spanish for a Spanish reader and in English for the rest', () => {
    expect(guideUrl('es')).toMatch(/\/docs\/guide\/es\/README\.md$/);
    expect(guideUrl('pt')).toMatch(/\/docs\/guide\/en\/README\.md$/);
    for (const lang of ['es', 'en']) expect(existsSync(join(__dirname, '../../../../../docs/guide', lang, 'README.md'))).toBe(true);
  });
});
