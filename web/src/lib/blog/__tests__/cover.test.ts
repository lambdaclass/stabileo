import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { POSTS } from '..';
import { postCover, postCovers, pictureStem } from '../cover';
import type { Block, Post, PostBody } from '../types';
import type { PublicLocale } from '../../i18n/store.svelte';

const PUBLIC = fileURLToPath(new URL('../../../../public/', import.meta.url));

const body = (blocks: Block[]): PostBody => ({ title: 't', excerpt: 'e', blocks });
const post = (blocks: Block[], extra: Partial<Post> = {}): Post => ({
  slug: 'a-post',
  date: '2026-12-05',
  order: 99,
  authors: ['A'],
  tagKeys: [],
  i18n: { es: body(blocks), en: body(blocks), pt: body(blocks) },
  ...extra,
});

const shot = (base: string): Block => ({ k: 'img', base, w: 1600, h: 1000, alt: base, caption: '' });

describe('postCover', () => {
  it('takes the first picture of the post in the reader’s language', () => {
    const p = post([{ k: 'p', t: 'x' }, shot('blog/first'), shot('blog/second')]);
    expect(postCover(p, 'es')).toEqual({ kind: 'image', dir: 'screenshots', base: 'blog/first', w: 1600, h: 1000, alt: 'blog/first' });
  });

  it('prefers the picture the post names as its cover', () => {
    const p = post([shot('blog/first'), { k: 'photo', src: 'room', w: 1200, h: 900, alt: 'room', caption: '' }], { cover: 'room' });
    expect(postCover(p, 'es')).toMatchObject({ kind: 'image', dir: 'photos', base: 'room' });
  });

  it('takes a cover of its own, with its dark twin', () => {
    expect(postCover(post([shot('blog/first')], { cover: { shot: 'blog/covers/a-post' } }), 'es')).toEqual({ kind: 'image', dir: 'screenshots', base: 'blog/covers/a-post', dark: 'blog/covers/a-post-dark', w: 1600, h: 1000, alt: 't' });
  });

  it('shows a clip by its poster', () => {
    const p = post([{ k: 'video', src: 'blog/clip', w: 1040, h: 782, alt: 'clip', caption: '' }]);
    expect(postCover(p, 'es')).toEqual({ kind: 'poster', src: 'blog/clip', w: 1040, h: 782, alt: 'clip' });
  });

  it('draws a structure from the post’s topics when it has no picture', () => {
    const blocks: Block[] = [{ k: 'p', t: 'x' }, { k: 'embed', query: 'example=x', label: 'x' }];
    expect(postCover(post(blocks, { tagKeys: ['blog.tag.concrete', 'blog.tag.verification'] }), 'es')).toMatchObject({ kind: 'drawing', motif: 'section' });
    expect(postCover(post(blocks, { tagKeys: ['blog.tag.education', 'blog.tag.ai'] }), 'es')).toMatchObject({ kind: 'drawing', motif: 'beam' });
    expect(postCover(post(blocks, { tagKeys: [] }), 'es')).toMatchObject({ kind: 'drawing', motif: 'frame' });
    expect(postCover(post(blocks, { tagKeys: ['blog.tag.ai'] }), 'es')).toMatchObject({ kind: 'drawing', motif: 'plan' });
    expect(postCover(post(blocks, { tagKeys: ['blog.tag.solver'] }), 'es')).toMatchObject({ kind: 'drawing', motif: 'frame' });
    const a = postCover(post(blocks, { slug: 'one' }), 'es');
    const b = postCover(post(blocks, { slug: 'one' }), 'es');
    expect(a).toEqual(b);
  });
});

describe('postCovers', () => {
  it('does not repeat a picture an earlier post in the list already shows', () => {
    const newer = post([shot('blog/recheck')], { slug: 'newer' });
    const withAnother = post([shot('blog/recheck'), shot('blog/refusal')], { slug: 'with-another' });
    const withNone = post([shot('blog/recheck')], { slug: 'with-none', tagKeys: ['blog.tag.research'] });
    const covers = postCovers([newer, withAnother, withNone], 'es');
    expect(covers.get('newer')).toMatchObject({ kind: 'image', base: 'blog/recheck' });
    expect(covers.get('with-another')).toMatchObject({ kind: 'image', base: 'blog/refusal' });
    expect(covers.get('with-none')).toMatchObject({ kind: 'drawing', motif: 'modes' });
  });

  it('does not reuse a picture a newer post shows as its own cover', () => {
    const release = post([shot('blog/covers/release')], { slug: 'release', cover: { shot: 'blog/covers/release' } });
    const older = post([shot('blog/covers/release'), shot('blog/other')], { slug: 'older' });
    const covers = postCovers([release, older], 'es');
    expect(covers.get('release')).toMatchObject({ kind: 'image', base: 'blog/covers/release' });
    expect(covers.get('older')).toMatchObject({ kind: 'image', base: 'blog/other' });
  });
});

describe('the published posts’ covers', () => {
  for (const p of POSTS) {
    const locales = Object.keys(p.i18n) as PublicLocale[];

    it(`${p.slug}: a named cover is one of its pictures in every language`, () => {
      if (typeof p.cover !== 'string') return;
      for (const l of locales) expect(p.i18n[l]!.blocks.map(pictureStem), `${p.slug} (${l})`).toContain(p.cover);
    });

    it(`${p.slug}: its cover file is committed`, () => {
      for (const l of locales) {
        const c = postCover(p, l);
        if (c.kind === 'image') for (const base of [c.base, ...(c.dark ? [c.dark] : [])]) for (const f of ['800.webp', '800.avif', '1600.webp', '1600.avif']) expect(existsSync(`${PUBLIC}${c.dir}/${base}-${f}`), `${base}-${f} (${l})`).toBe(true);
        if (c.kind === 'poster') expect(existsSync(`${PUBLIC}videos/${c.src}-poster.webp`), `${c.src} (${l})`).toBe(true);
      }
    });
  }
});
