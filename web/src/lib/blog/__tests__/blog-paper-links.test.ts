import { afterEach, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import BlogBlocks from '../../../components/blog/BlogBlocks.svelte';
import { findPost } from '..';
import type { Block } from '../types';
import { publicI18n, setLocale, type PublicLocale } from '../../i18n/store.svelte';
import { STABILEO_PAPER_SLUGS } from '../../research/stabileo-paper-pages';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const html = (blocks: Block[]) => render(BlogBlocks, { props: { blocks } }).body.replace(/<!--[\s\S]*?-->/g, '');
const doiLink = (doi: string, text = doi) => `<a href="https://doi.org/${doi}" rel="noopener" target="_blank">${text}</a>`;

const table: Block = {
  k: 'table',
  caption: 'Records',
  head: ['Paper', 'Track', 'DOI'],
  rows: [
    ['Full archive', 'Both', '10.5281/zenodo.24876554'],
    ['01', 'Mathematics', '10.5281/zenodo.24876304'],
    ['02', 'Mathematics', '10.5281/zenodo.24876314'],
    ['04', 'Can a shear envelope stop upper-story collapse localization?', 'EESD'],
    ['Lean files', '88', '10.5281/zenodo.1 is not a DOI cell'],
  ],
};

it('links every Zenodo DOI cell to doi.org in a new tab', () => {
  const body = html([table]);
  for (const doi of ['10.5281/zenodo.24876554', '10.5281/zenodo.24876304', '10.5281/zenodo.24876314']) expect(body).toContain(doiLink(doi));
  expect(body).not.toContain('href="https://doi.org/10.5281/zenodo.1 ');
  expect(body).toContain('<th scope="row">Lean files</th>');
  expect(body).toContain('<th scope="row">Full archive</th>');
});

it('links a paper number to its Stabileo page when it has one, else to the DOI on its row, and leaves rows without a DOI alone', () => {
  const body = html([table]);
  expect(body).toContain('<th scope="row"><a href="/en/research/papers/first-yield-collapse/"');
  expect(body).toContain('>01</a></th>');
  expect(body).toContain(`<th scope="row">${doiLink('10.5281/zenodo.24876314', '02')}</th>`);
  expect(body).toContain('<th scope="row">04</th>');
});

it.each([['es', 'es'], ['pt', 'pt'], ['de', 'en'], ['zh', 'en']] as [PublicLocale, string][])('opens the paper page in %s readers’ language where it is published, else in %s', (locale, opens) => {
  setLocale(locale);
  expect(html([table])).toContain(`<a href="/${opens}/research/papers/first-yield-collapse/"`);
});

it('makes every paper number and DOI in the 19-papers post clickable, and the four papers with pages open them', () => {
  const post = findPost('nineteen-papers-verified-structural-engineering')!;
  const records = post.i18n.en!.blocks.filter((b): b is Extract<Block, { k: 'table' }> => b.k === 'table' && b.head.includes('DOI'));
  const body = html(records);
  const rows = records.flatMap((table) => table.rows.map((row) => [row[0], row[table.head.indexOf('DOI')]] as const));
  expect(records).toHaveLength(2);
  expect(rows).toHaveLength(20);
  expect(rows.filter(([number]) => /^\d\d$/.test(number)).map(([number]) => number).sort()).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1).padStart(2, '0')));
  expect(new Set(rows.map(([, doi]) => doi)).size).toBe(20);
  for (const [number, doi] of rows) {
    expect(doi).toMatch(/^10\.5281\/zenodo\.\d+$/);
    expect(body).toContain(doiLink(doi));
    const slug = STABILEO_PAPER_SLUGS[number];
    if (slug) expect(body).toContain(`<a href="/en/research/papers/${slug}/"`);
    else if (/^\d\d$/.test(number)) expect(body).toContain(`<th scope="row">${doiLink(doi, number)}</th>`);
    else expect(body).toContain(`<th scope="row">${number}</th>`);
  }
  expect(body.match(/<a href="\/en\/research\/papers\//g)).toHaveLength(4);
  expect(Object.keys(STABILEO_PAPER_SLUGS).every((n) => rows.some(([row]) => row === n))).toBe(true);
});

it('keeps the paper index free of imports, so the blog never pulls research code into its chunk', () => {
  const index = readFileSync(new URL('../../research/stabileo-paper-pages.ts', import.meta.url), 'utf8');
  expect(index).not.toMatch(/^\s*import\b/m);
  const blocks = readFileSync(new URL('../../../components/blog/BlogBlocks.svelte', import.meta.url), 'utf8');
  expect(blocks).not.toMatch(/components\/research\//);
});
