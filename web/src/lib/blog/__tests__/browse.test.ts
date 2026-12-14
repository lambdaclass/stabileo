import { describe, expect, it } from 'vitest';
import { POSTS_NEWEST_FIRST } from '..';
import { browse, isDefaultQuery, months, monthLabel, topics, NO_QUERY } from '../browse';
import type { Post, PostBody } from '../types';

const body = (title: string, excerpt = ''): PostBody => ({ title, excerpt, blocks: [] });
const post = (slug: string, date: string, title: string, tagKeys: string[], order = 1): Post => ({
  slug, date, order, authors: ['A'], tagKeys, i18n: { es: body(title, 'resumen'), en: body(title), pt: body(title) },
});
const POSTS = [
  post('a', '2026-12-03', 'Vigas de hormigón', ['blog.tag.concrete']),
  post('b', '2026-11-15', 'Cargas de nieve', ['blog.tag.safety', 'blog.tag.concrete']),
  post('c', '2026-11-02', 'Torsión de Bredt', ['blog.tag.theory']),
];
const label = (k: string) => ({ 'blog.tag.concrete': 'Hormigón', 'blog.tag.safety': 'Seguridad', 'blog.tag.theory': 'Teoría' })[k] ?? k;
const slugs = (q: Partial<typeof NO_QUERY>) => browse(POSTS, 'es', { ...NO_QUERY, ...q }, label).map((p) => p.slug);

describe('browse', () => {
  it('finds every word in a title, an excerpt or a topic, ignoring accents and case', () => {
    expect(slugs({ text: 'HORMIGON' })).toEqual(['a', 'b']);
    expect(slugs({ text: 'torsion bredt' })).toEqual(['c']);
    expect(slugs({ text: 'nieve teoría' })).toEqual([]);
  });

  it('filters by topic and by month, and sorts either way', () => {
    expect(slugs({ tag: 'blog.tag.concrete' })).toEqual(['a', 'b']);
    expect(slugs({ month: '2026-11' })).toEqual(['b', 'c']);
    expect(slugs({ order: 'oldest' })).toEqual(['c', 'b', 'a']);
    expect(slugs({ tag: 'blog.tag.concrete', month: '2026-11', order: 'oldest' })).toEqual(['b']);
  });

  it('knows the default query', () => {
    expect(isDefaultQuery(NO_QUERY)).toBe(true);
    expect(isDefaultQuery({ ...NO_QUERY, text: '   ' })).toBe(true);
    expect(isDefaultQuery({ ...NO_QUERY, order: 'oldest' })).toBe(false);
  });

  it('lists topics by use and months newest first, for the published posts too', () => {
    expect(topics(POSTS)[0]).toEqual(['blog.tag.concrete', 2]);
    expect(months(POSTS)).toEqual(['2026-12', '2026-11']);
    expect(monthLabel('2026-11', 'es')).toBe('noviembre de 2026');
    const published = months(POSTS_NEWEST_FIRST);
    expect(published).toEqual([...published].sort().reverse());
    expect(topics(POSTS_NEWEST_FIRST).reduce((n, [, c]) => n + c, 0)).toBe(POSTS_NEWEST_FIRST.reduce((n, p) => n + p.tagKeys.length, 0));
  });
});
