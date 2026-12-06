import { PUBLIC_LOCALES, type Locale } from '../../i18n/offered';
import { describe, expect, it } from 'vitest';
import { POSTS } from '..';
import { completeLocales } from '../../i18n/locales/all';

const width = (s: string) => s.length + (s.match(/[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/gu)?.length ?? 0);

function checkMetadata(locale: Locale) {
  expect(PUBLIC_LOCALES).toContain(locale);
  const lengths = POSTS.map((post) => {
    const body = post.i18n[locale];
    expect(body, `${locale}/${post.slug}: missing translation`).toBeDefined();
    return { url: `/${locale}/blog/${post.slug}/`, title: width(`${body!.title} — Stabileo`), description: width(body!.excerpt) };
  });
  expect(lengths.length).toBeGreaterThan(0);
  expect(lengths.filter(({ title, description }) => title < 25 || title > 120 || description < 90 || description > 300)).toEqual([]);
}

describe('search metadata for every blog post in every complete language', () => {
  it.each(completeLocales() as Locale[])('%s fits the published URL title and description limits', checkMetadata);
});
