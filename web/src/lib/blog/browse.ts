import { inLocale, type Post } from './types';
import type { PublicLocale } from '../i18n/store.svelte';

export type BlogQuery = { text: string; tag: string; month: string; order: 'newest' | 'oldest' };

export const NO_QUERY: BlogQuery = { text: '', tag: '', month: '', order: 'newest' };

export function isDefaultQuery(q: BlogQuery): boolean {
  return q.text.trim() === '' && q.tag === '' && q.month === '' && q.order === 'newest';
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Posts matching every part of the query, newest or oldest first; each search word must appear in the title, excerpt or a topic. */
export function browse(posts: Post[], locale: PublicLocale, q: BlogQuery, topicLabel: (key: string) => string): Post[] {
  const words = fold(q.text).split(/\s+/).filter(Boolean);
  const hits = posts.filter((p) => {
    if (q.tag && !p.tagKeys.includes(q.tag)) return false;
    if (q.month && !p.date.startsWith(q.month)) return false;
    if (!words.length) return true;
    const b = inLocale(p.i18n, locale);
    const hay = fold([b.title, b.excerpt, ...p.tagKeys.map(topicLabel)].join(' '));
    return words.every((w) => hay.includes(w));
  });
  return hits.sort((a, b) => (q.order === 'newest' ? -1 : 1) * (a.date.localeCompare(b.date) || a.order - b.order));
}

/** The topics posts carry, the most used first, with how many posts carry each. */
export function topics(posts: Post[]): [string, number][] {
  const n = new Map<string, number>();
  for (const p of posts) for (const k of p.tagKeys) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The months posts were published in, as YYYY-MM, newest first. */
export function months(posts: Post[]): string[] {
  return [...new Set(posts.map((p) => p.date.slice(0, 7)))].sort().reverse();
}

export function monthLabel(month: string, locale: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { year: 'numeric', month: 'long' });
}
