import { inLocale, type Block, type Post } from './types';
import type { PublicLocale } from '../i18n/store.svelte';

export type CoverMotif = 'frame' | 'beam' | 'section' | 'plan' | 'modes';

export type PostCover =
  | { kind: 'image'; dir: 'screenshots' | 'photos'; base: string; w: number; h: number; alt: string }
  | { kind: 'poster'; src: string; w: number; h: number; alt: string }
  | { kind: 'drawing'; motif: CoverMotif; seed: number }
  | { kind: 'release'; version: string; seed: number };

const MOTIF_BY_TAG: Record<string, CoverMotif> = {
  'blog.tag.verification': 'frame',
  'blog.tag.solver': 'frame',
  'blog.tag.safety': 'frame',
  'blog.tag.ai': 'plan',
  'blog.tag.tools': 'plan',
  'blog.tag.concrete': 'section',
  'blog.tag.cirsoc': 'section',
  'blog.tag.sections': 'section',
  'blog.tag.theory': 'beam',
  'blog.tag.education': 'beam',
  'blog.tag.research': 'modes',
};

export function pictureStem(b: Block): string | undefined {
  if (b.k === 'img') return b.base;
  if (b.k === 'photo' || b.k === 'video') return b.src;
  return undefined;
}

function fromBlock(b: Block): PostCover | undefined {
  if (b.k === 'img') return { kind: 'image', dir: 'screenshots', base: b.base, w: b.w, h: b.h, alt: b.alt };
  if (b.k === 'photo') return { kind: 'image', dir: 'photos', base: b.src, w: b.w, h: b.h, alt: b.alt };
  if (b.k === 'video') return { kind: 'poster', src: b.src, w: b.w, h: b.h, alt: b.alt };
  return undefined;
}

function seedOf(slug: string): number {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function own(post: Post, locale: PublicLocale): PostCover | undefined {
  const c = post.cover;
  if (!c || typeof c === 'string') return undefined;
  if ('release' in c) return { kind: 'release', version: c.release, seed: seedOf(post.slug) };
  return { kind: 'image', dir: 'screenshots', base: c.shot, w: 1600, h: 1000, alt: inLocale(post.i18n, locale).title };
}

function pictures(post: Post, locale: PublicLocale): Block[] {
  const blocks = inLocale(post.i18n, locale).blocks.filter((b) => fromBlock(b));
  const named = blocks.find((b) => pictureStem(b) === post.cover);
  return named ? [named, ...blocks.filter((b) => b !== named)] : blocks;
}

function drawing(post: Post): PostCover {
  const motif = post.tagKeys.map((k) => MOTIF_BY_TAG[k]).find(Boolean) ?? 'frame';
  return { kind: 'drawing', motif, seed: seedOf(post.slug) };
}

export function postCover(post: Post, locale: PublicLocale): PostCover {
  const mine = own(post, locale);
  if (mine) return mine;
  const first = pictures(post, locale)[0];
  return (first && fromBlock(first)) ?? drawing(post);
}

/** Covers for a list read top to bottom: a picture an earlier post already shows is not repeated. */
export function postCovers(posts: Post[], locale: PublicLocale): Map<string, PostCover> {
  const used = new Set<string>();
  const covers = new Map<string, PostCover>();
  for (const post of posts) {
    const mine = own(post, locale);
    if (mine) {
      covers.set(post.slug, mine);
      continue;
    }
    const picture = pictures(post, locale).find((b) => !used.has(pictureStem(b)!));
    if (picture) used.add(pictureStem(picture)!);
    covers.set(post.slug, (picture && fromBlock(picture)) ?? drawing(post));
  }
  return covers;
}
