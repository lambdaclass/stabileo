import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import catalog from '../../../../../research/papers.json';
import Gallery from '../Gallery.svelte';
import { EXPERIMENTS } from '../experiments';
import { STABILEO_PAPERS, TRACKS, archiveUrl, inTrack, paperNumber, partitionCatalogue, preprintBadge } from '../stabileo-research';
import { stabileoPaperPathOf } from '../../../lib/research/stabileo-paper-pages';
import { publishedLocale } from '../../../lib/i18n/published';
import { stabileoResearchIn, stabileoResearchStrings, type StabileoResearchStrings } from '../stabileo-research-i18n';
import { summaryEntryIn } from '../catalogue-summaries';
import { STATUS_NAMES } from '../i18n';
import { numbers } from './localized-numbers';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';

const MATH = [1, 2, 8, 9, 12, 13, 14, 15, 16, 17];
const ENGINEERING = [3, 4, 5, 6, 7, 10, 11, 18, 19];
const ALL_LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru'];
const live = new Set(EXPERIMENTS.map((e) => e.paperId));
const catalogue = catalog.papers.filter((p) => !live.has(p.id));
const numbersOf = (papers: { id: string }[]) => papers.map((p) => STABILEO_PAPERS[p.id].n);
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const original = publicI18n.locale;
afterEach(() => setLocale(original));

it('splits the catalogue into the 19 Stabileo papers, numbered 01 to 19, and the external papers', () => {
  const { stabileoPapers, externalCatalogue } = partitionCatalogue(catalogue);
  expect(stabileoPapers.map((p) => p.id)).toEqual(Object.keys(STABILEO_PAPERS));
  expect(numbersOf(stabileoPapers)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
  expect(stabileoPapers.map((p) => paperNumber(p.id))).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1).padStart(2, '0')));
  expect(catalog.papers.filter((p) => p.id.startsWith('carrone-2026-')).map((p) => p.id).sort()).toEqual(Object.keys(STABILEO_PAPERS).sort());
  const own = new Set(stabileoPapers.map((p) => p.id));
  expect(externalCatalogue.filter((p) => own.has(p.id))).toEqual([]);
  expect(externalCatalogue.some((p) => p.id.startsWith('carrone-'))).toBe(false);
  expect(stabileoPapers.length + externalCatalogue.length + live.size).toBe(catalog.papers.length);
  expect(stabileoPapers.every((p) => !live.has(p.id) && p.status === 'proposed')).toBe(true);
});

it('badges each paper as the preprint it is: a working preprint for 18, Lean 4 only where the paper has its own library', () => {
  const { stabileoPapers } = partitionCatalogue(catalogue);
  const badges = Object.fromEntries(stabileoPapers.map((p) => [STABILEO_PAPERS[p.id].n, preprintBadge(p)]));
  expect(badges[18]).toBe('workingPreprint');
  for (const n of [2, 3, 4, 5]) expect(badges[n], String(n)).toBe('preprint');
  for (const n of [1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19]) expect(badges[n], String(n)).toBe('preprintLean');
  expect(stabileoPapers.every((p) => p.status === 'proposed')).toBe(true);
});

it('filters the Stabileo papers by track: 19, then 10, then 9, then 19 again', () => {
  const { stabileoPapers } = partitionCatalogue(catalogue);
  expect(TRACKS).toEqual(['math', 'engineering']);
  expect(inTrack(stabileoPapers, null)).toHaveLength(19);
  expect(numbersOf(inTrack(stabileoPapers, 'math'))).toEqual(MATH);
  expect(numbersOf(inTrack(stabileoPapers, 'engineering'))).toEqual(ENGINEERING);
  expect(inTrack(stabileoPapers, null)).toEqual(stabileoPapers);
});

it('writes every new string in all 11 languages, keeping placeholders and numbers', () => {
  expect(Object.keys(stabileoResearchStrings).sort()).toEqual([...ALL_LOCALES].sort());
  const flat = ({ tracks, ...rest }: StabileoResearchStrings): Record<string, string> => ({ ...rest, ...Object.fromEntries(TRACKS.map((t) => [`tracks.${t}`, tracks[t]])) });
  const en = flat(stabileoResearchStrings.en);
  for (const locale of ALL_LOCALES) {
    const strings = flat(stabileoResearchIn(locale));
    expect(Object.keys(strings).sort(), locale).toEqual(Object.keys(en).sort());
    for (const [key, source] of Object.entries(en)) {
      const value = strings[key];
      expect(value.trim(), `${locale}.${key}`).not.toBe('');
      expect(value.match(/\{\w+\}/g) ?? [], `${locale}.${key}`).toEqual(source.match(/\{\w+\}/g) ?? []);
      expect(numbers(value, locale).sort(), `${locale}.${key}`).toEqual(numbers(source, 'en').sort());
      if (locale !== 'en') expect(value, `${locale}.${key}`).not.toBe(source);
    }
    expect(strings.lead).toContain('Stabileo');
    expect(strings.lead).toContain('CC BY 4.0');
  }
  expect(stabileoResearchIn('xx')).toBe(stabileoResearchStrings.en);
});

it('renders the Stabileo section between Run it and the catalogue, with honest statuses, DOIs and summaries in every locale', () => {
  const { stabileoPapers, externalCatalogue } = partitionCatalogue(catalogue);
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const o = stabileoResearchIn(locale);
    const body = render(Gallery).body.replace(/ svelte-[a-z0-9]+/g, '');
    const section = body.match(/<section id="stabileo-research"[\s\S]*?<\/section>/)![0];
    const run = body.indexOf('class="rs-g-run"');
    const start = body.indexOf('<section id="stabileo-research"');
    const list = body.indexOf('class="rs-g-list"');
    expect(run).toBeGreaterThan(-1);
    expect(start).toBeGreaterThan(run);
    expect(list).toBeGreaterThan(start + section.length - 1);
    expect(section).toContain(escape(o.title));
    expect(section).toContain('href="https://doi.org/10.5281/zenodo.24876554"');
    expect(section).toContain('href="https://github.com/lambdaclass/stabileo/tree/main/research/papers"');
    expect(section).toContain('role="group"');
    const overview = '/blog/nineteen-papers-verified-structural-engineering';
    expect(section).toContain(`href="/${publishedLocale(overview, locale)}${overview}/"`);
    expect(section).toContain(`${escape(o.overview)} →`);
    expect(section).toMatch(/\(19\)<\/button>/);
    for (const t of TRACKS) expect(section).toContain(`${escape(o.tracks[t])} (${t === 'math' ? 10 : 9})</button>`);

    const cards = [...section.matchAll(/<li class="rs-g-card rs-g-own-card[^"]*" data-track="(\w+)">([\s\S]*?)<\/li>/g)];
    expect(cards).toHaveLength(19);
    expect(cards.filter(([, t]) => t === 'math')).toHaveLength(10);
    cards.forEach(([, track, card], i) => {
      const paper = stabileoPapers[i];
      expect(track).toBe(STABILEO_PAPERS[paper.id].track);
      expect(card).toContain(`<span class="rs-g-own-no">${paperNumber(paper.id)}</span>`);
      const badge = preprintBadge(paper);
      expect(card).toContain(`<span class="rs-g-status rs-g-${badge}">${escape(o[badge])}</span>`);
      expect(card).not.toContain(`>${escape(STATUS_NAMES[locale]?.proposed ?? STATUS_NAMES.en.proposed)}<`);
      const page = stabileoPaperPathOf(paper.id);
      const bare = card.replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '');
      if (page) {
        const href = `href="/${publishedLocale(page, locale)}${page}/"`;
        expect(bare).toContain(`<h3 lang="en"><a ${href}`);
        expect(bare).toContain(`>${escape(paper.crossref.title)}</a></h3>`);
        expect(card).toContain(`${escape(o.plainSummary)} →`);
        expect(card.split(href)).toHaveLength(3);
      } else {
        expect(card).not.toContain('/research/papers/');
        expect(bare).toContain(`<h3 lang="en">${escape(paper.crossref.title)}</h3>`);
      }
      expect(card).toContain(`href="https://doi.org/${paper.doi}"`);
      expect(archiveUrl(paper)).toBe(`https://zenodo.org/records/${paper.doi.split('zenodo.')[1]}`);
      expect(card).toContain(`href="${archiveUrl(paper)}"`);
      expect(card).toContain(escape(o.files));
      expect(card).toContain(escape(paper.crossref.title));
      const sum = summaryEntryIn(paper, locale);
      expect(sum.lang).toBe(['de', 'fr', 'tr'].includes(locale) ? 'en' : locale);
      expect(card).toContain(`<p class="rs-g-sum" lang="${sum.lang}">${escape(sum.text)}</p>`);
      expect(card).toMatch(new RegExp(`<div class="rs-g-actions rs-g-own-links">\\s*<a href="https://doi.org/${paper.doi.replace(/\./g, '\\.')}"`));
    });

    const external = body.slice(list).match(/<li class="rs-g-card[\s"]/g) ?? [];
    expect(external).toHaveLength(externalCatalogue.length);
    for (const paper of stabileoPapers) expect(body.slice(list)).not.toContain(paper.doi);
    const sums = [...body.matchAll(/<p class="rs-g-sum"( lang="([a-z]+)")?>/g)];
    expect(sums.length).toBe(catalogue.filter((p) => p.summary && p.summary_source).length);
    expect(sums.every(([, , lang]) => lang === (['de', 'fr', 'tr'].includes(locale) ? 'en' : locale))).toBe(true);
    expect(body.match(/<li class="rs-g-card[\s"]/g)).toHaveLength(catalogue.length);
  }
});
