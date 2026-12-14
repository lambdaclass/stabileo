import { afterEach, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import catalog from '../../../../../research/papers.json';
import Gallery from '../Gallery.svelte';
import { EXPERIMENTS } from '../experiments';
import { STABILEO_PAPERS, TRACKS, archiveUrl, displayTitle, hasExplorer, inTrack, paperNumber, partitionCatalogue, preprintBadge, thumbOf } from '../stabileo-research';
import { STABILEO_PAPER_PAGES, stabileoPaperPathOf } from '../../../lib/research/stabileo-paper-pages';
import { publishedLocale } from '../../../lib/i18n/published';
import { stabileoResearchIn, stabileoResearchStrings, type StabileoResearchStrings } from '../stabileo-research-i18n';
import { summaryEntryIn } from '../catalogue-summaries';
import { STATUS_NAMES, rs, statusName } from '../i18n';
import { numbers } from './localized-numbers';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';
import { PAPER, PDF_HREF, ORIGINAL_PDF_HREF } from '../../../lib/paper/jaie-2026';
import { GALLERY_TABS, hashOfTab, tabAfterKey, tabOfHash } from '../gallery-tabs';

const MATH = [1, 2, 8, 9, 12, 13, 14, 15, 16, 17];
const ENGINEERING = [3, 4, 5, 6, 7, 10, 11, 18, 19];
const ALL_LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'];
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

it('writes every new string in every language, keeping placeholders and numbers', () => {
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

it('renders Run it and the catalogue before the Stabileo section, with honest statuses, DOIs and summaries in every locale', () => {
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
    expect(list).toBeGreaterThan(run);
    expect(start).toBeGreaterThan(list);
    expect(section).toContain(`<h2 class="rs-g-h2 sr-only" id="stabileo-research-title">${escape(o.title)}</h2>`);
    expect(section).toContain(`<p class="rs-g-portfolio-title">${escape(o.papersHeading.replace('{n}', '19'))}</p>`);
    expect(section).toContain('href="https://doi.org/10.5281/zenodo.24876554"');
    expect(section).toContain('href="https://github.com/lambdaclass/stabileo/tree/main/lean"');
    expect(section).toContain('role="group"');
    const overview = '/blog/nineteen-papers-verified-structural-engineering';
    expect(section).toContain(`href="/${publishedLocale(overview, locale)}${overview}/"`);
    expect(section).toContain(`${escape(o.overview)} →`);
    const codes = '/autoresearch';
    expect(section).toContain(`href="/${publishedLocale(codes, locale)}${codes}/"`);
    expect(section).toContain('Autoresearch →');
    expect(section).toContain(escape(o.codesAuditLead));
    expect(section.indexOf('id="autoresearch-title"')).toBeGreaterThan(section.indexOf('id="jaie-2026-title"'));
    expect(section.indexOf('id="autoresearch-title"')).toBeLessThan(section.indexOf('class="rs-g-portfolio-title"'));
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
      const title = displayTitle(paper.crossref.title);
      expect(bare).toContain(`<img src="/screenshots/stabileo-papers/${thumbOf(paper.id)}-800.webp" width="800" height="360" loading="lazy" decoding="async" alt=""/>`);
      if (page) {
        const href = `href="/${publishedLocale(page, locale)}${page}/"`;
        expect(bare).toMatch(new RegExp(`<a ${href}[^>]*class="rs-g-own-thumb" tabindex="-1" aria-hidden="true"><img `));
        expect(bare).toContain(`<h3 lang="en"><a ${href}`);
        expect(bare).toContain(`>${escape(title)}</a></h3>`);
        expect(card).toContain(`${escape(o.plainSummary)} →`);
        expect(card.split(href)).toHaveLength(4);
      } else {
        expect(card).not.toContain('/research/papers/');
        expect(bare).toContain(`<h3 lang="en">${escape(title)}</h3>`);
      }
      expect(card).not.toMatch(/\(v\d+(\.\d+)*\)/);
      expect(card).not.toContain('btn');
      expect(card).not.toContain(escape(rs().summaryIntro));
      expect(card).toContain(`href="https://doi.org/${paper.doi}"`);
      expect(archiveUrl(paper)).toBe(`https://zenodo.org/records/${paper.doi.split('zenodo.')[1]}`);
      expect(card).toContain(`href="${archiveUrl(paper)}"`);
      expect(card).toContain(escape(o.files));
      expect(card).toContain(escape(title));
      const sum = summaryEntryIn(paper, locale);
      expect(sum.lang).toBe(['de', 'fr', 'tr'].includes(locale) ? 'en' : locale);
      expect(card).toContain(`<p class="rs-g-sum" lang="${sum.lang}">${escape(sum.text)}</p>`);
      const links = card.slice(card.indexOf('<div class="rs-g-actions rs-g-quiet rs-g-own-links">'));
      expect([links.indexOf('rs-g-own-page'), links.indexOf(`href="https://doi.org/${paper.doi}"`), links.indexOf(`href="${archiveUrl(paper)}"`)].every((at, i, all) => at > (i ? all[i - 1] : -1))).toBe(true);
    });

    const external = body.slice(list, start).match(/<li class="rs-g-card[\s"]/g) ?? [];
    expect(external).toHaveLength(externalCatalogue.length);
    for (const paper of stabileoPapers) expect(body.slice(list, start)).not.toContain(paper.doi);
    const sums = [...body.matchAll(/<p class="rs-g-sum"( lang="([a-z]+)")?>/g)];
    expect(sums.length).toBe(catalogue.filter((p) => p.summary && p.summary_source).length);
    expect(sums.every(([, , lang]) => lang === (['de', 'fr', 'tr'].includes(locale) ? 'en' : locale))).toBe(true);
    expect(body.match(/<li class="rs-g-card[\s"]/g)).toHaveLength(catalogue.length);
  }
});

it('features the JAIE 2026 conference paper above the track filter, outside the 19 preprint cards, in every locale', () => {
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const o = stabileoResearchIn(locale);
    const body = render(Gallery).body.replace(/ svelte-[a-z0-9]+/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '');
    const section = body.match(/<section id="stabileo-research"[\s\S]*?<\/section>/)![0];
    const start = section.indexOf('<article class="rs-g-jaie" aria-labelledby="jaie-2026-title">');
    expect(start, locale).toBeGreaterThan(section.indexOf('id="stabileo-research-title"'));
    expect(start, locale).toBeLessThan(section.indexOf('class="rs-g-filters rs-g-segments"'));
    const card = section.slice(start, section.indexOf('</article>', start));
    const links = [...card.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(([a]) => a);
    const to = (path: string) => `href="/${publishedLocale(path, locale)}${path}/"`;
    expect(links.filter((a) => a.includes(to('/paper'))), locale).toHaveLength(2);
    expect(card, locale).toMatch(new RegExp(`<h3 id="jaie-2026-title" lang="en"><a [^>]*${to('/paper')}[^>]*>${PAPER.title}</a></h3>`));
    expect(links.find((a) => a.includes('btn-primary')), locale).toContain(`${escape(o.jaieRead)} →`);
    for (const [href, label] of [[PDF_HREF, o.jaiePdf], [ORIGINAL_PDF_HREF, o.jaieOriginal]]) {
      const pdf = links.filter((a) => a.includes(`href="${href}"`));
      expect(pdf, `${locale} ${href}`).toHaveLength(1);
      expect(pdf[0]).toMatch(/\sdownload(="")?[\s>]/);
      expect(pdf[0]).toContain(`${escape(label)} ↓`);
    }
    expect(links.filter((a) => a.includes(to('/blog/jaie-2026-talk')) && a.includes(`${escape(o.jaieTalk)} →`)), locale).toHaveLength(1);
    expect(links, locale).toHaveLength(5);
    expect(card, locale).toContain(`>${escape(o.jaieBadge)}</span>`);
    expect(card, locale).toContain(escape(`${PAPER.authors.map((a) => a.name).join(', ')} · FIUBA & Stabileo · 2026`));
    expect(card, locale).toContain(`<p class="rs-g-jaie-sum">${escape(o.jaieSummary)}</p>`);
    expect(card, locale).not.toContain('rs-g-card');
    expect(card, locale).not.toContain('btn-ghost');
    expect(section.match(/<li class="rs-g-card rs-g-own-card/g), locale).toHaveLength(19);
    expect(section.match(/<a\b[^>]*>/g)!.filter((a) => a.includes(PDF_HREF)), locale).toHaveLength(1);
  }
});

it('says what the JAIE 2026 paper is and claims in every locale', () => {
  for (const locale of ALL_LOCALES) {
    const o = stabileoResearchIn(locale);
    expect(o.jaieBadge, locale).toContain('JAIE 2026');
    expect(o.jaieBadge, locale).toContain('86N');
    expect(o.jaieSummary, locale).toContain('CIRSOC 201');
    expect(o.jaieSummary, locale).toContain('301');
  }
});

const INTERACTIVE = [1, 4, 5, 6, 7, 8, 10, 11, 12, 14, 15, 16, 17, 19];
const bareGallery = () => render(Gallery).body.replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '').replace(/ svelte-[a-z0-9]+/g, '');

it('opens on Reproduced literature, and keeps Original research, with the JAIE 2026 paper and the 19 papers, in the page behind the second tab, in every locale', () => {
  const { stabileoPapers, externalCatalogue } = partitionCatalogue(catalogue);
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const o = stabileoResearchIn(locale);
    const body = bareGallery();
    const tablist = body.match(/<div class="rs-g-tabs" role="tablist" aria-label="([^"]*)">([\s\S]*?)<\/div>/)!;
    expect(tablist[1], locale).toBe(escape(o.tabsLabel));
    expect(body.indexOf('class="rs-g-tabs"'), locale).toBeGreaterThan(body.indexOf('</header>'));
    const tabs = [...tablist[2].matchAll(/<button ([^>]*)>([\s\S]*?)<\/button>/g)];
    expect(tabs.map(([, attrs]) => attrs.match(/id="research-tab-(\w+)"/)![1]), locale).toEqual([...GALLERY_TABS]);
    const [literature, own] = tabs;
    expect(literature[1], locale).toContain('role="tab"');
    expect(literature[1], locale).toContain('aria-selected="true"');
    expect(literature[1], locale).toContain('aria-controls="literature"');
    expect(literature[1], locale).toContain('tabindex="0"');
    expect(own[1], locale).toContain('role="tab"');
    expect(own[1], locale).toContain('aria-selected="false"');
    expect(own[1], locale).toContain('aria-controls="original-research"');
    expect(own[1], locale).toContain('tabindex="-1"');
    expect(own[2], locale).toContain(`<span class="rs-g-tab-name">${escape(o.tabOwn)} (20)</span>`);
    expect(own[2], locale).toContain(`<span class="rs-g-tab-note">${escape(o.tabOwnNote.replace('{n}', '19'))}</span>`);
    expect(literature[2], locale).toContain(`<span class="rs-g-tab-name">${escape(o.tabLiterature)} (${escape(o.tabLiteratureCount.replace('{n}', String(EXPERIMENTS.length)))})</span>`);
    expect(literature[2], locale).toContain(`<span class="rs-g-tab-note">${escape(o.tabCatalogueNote.replace('{n}', String(externalCatalogue.length)))}</span>`);

    const ownPanel = body.match(/<div role="tabpanel" id="original-research"[^>]*>/)![0];
    const literaturePanel = body.match(/<div role="tabpanel" id="literature"[^>]*>/)![0];
    expect(literaturePanel, locale).toContain('aria-labelledby="research-tab-literature"');
    expect(literaturePanel, locale).not.toMatch(/\shidden/);
    expect(ownPanel, locale).toContain('aria-labelledby="research-tab-own"');
    expect(ownPanel, locale).toMatch(/\shidden(="")?[\s>]/);

    const first = body.slice(body.indexOf(literaturePanel), body.indexOf(ownPanel));
    expect(first.indexOf('<h2 class="rs-g-h2" id="benchmarks">'), locale).toBeGreaterThan(-1);
    expect(first.indexOf('<h2 class="rs-g-h2"'), locale).toBe(first.indexOf('<h2 class="rs-g-h2" id="benchmarks">'));
    expect(first.match(/<li class="rs-g-runcard/g), locale).toHaveLength(EXPERIMENTS.length);
    expect(first.indexOf('<h2 class="rs-g-h2" id="catalogue">'), locale).toBeGreaterThan(first.indexOf('class="rs-g-run"'));
    expect(first.match(/<li class="rs-g-card">/g), locale).toHaveLength(externalCatalogue.length);
    expect(body.indexOf('data-testid="research-field"'), locale).toBeGreaterThan(-1);
    expect(body.indexOf('data-testid="research-field"'), locale).toBeLessThan(body.indexOf('class="rs-g-tabs"'));
    expect(first, locale).not.toContain('rs-g-own-card');
    expect(first, locale).not.toContain('rs-g-jaie');

    const second = body.slice(body.indexOf(ownPanel));
    expect(second.indexOf('<section id="stabileo-research"'), locale).toBeGreaterThan(-1);
    expect(second, locale).toContain('<article class="rs-g-jaie"');
    expect(second.match(/<li class="rs-g-card rs-g-own-card/g), locale).toHaveLength(stabileoPapers.length);
    expect(second, locale).not.toContain('rs-g-runcard');
    expect(second, locale).not.toContain('class="rs-g-list"');
  }
});

it('marks the 14 Stabileo papers whose pages carry a live explorer as Interactive, and only those', () => {
  const { stabileoPapers } = partitionCatalogue(catalogue);
  expect(stabileoPapers.filter((p) => hasExplorer(p.id)).map((p) => STABILEO_PAPERS[p.id].n)).toEqual(INTERACTIVE);
  for (const [number, slug] of STABILEO_PAPER_PAGES) {
    const component = slug.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join('');
    const source = readFileSync(new URL(`../stabileo-papers/${component}.svelte`, import.meta.url), 'utf8');
    expect(source.includes('{#snippet explorer()}'), slug).toBe(INTERACTIVE.includes(Number(number)));
  }
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const cards = [...bareGallery().matchAll(/<li class="rs-g-card rs-g-own-card[^"]*" data-track="\w+">([\s\S]*?)<\/li>/g)].map(([, card]) => card);
    const pill = `<span class="rs-g-status rs-g-interactive">${escape(statusName('interactive'))}</span>`;
    expect(cards.filter((card) => card.includes(pill)).map((card) => Number(card.match(/<span class="rs-g-own-no">(\d+)<\/span>/)![1])), locale).toEqual(INTERACTIVE);
  }
});

it('opens Original research from its own anchors, and Reproduced literature from anything else', () => {
  for (const hash of ['#stabileo-research', '#original-research', '#jaie-2026', '#original']) expect(tabOfHash(hash), hash).toBe('own');
  for (const hash of ['', '#', '#literature', '#benchmarks', '#catalogue', '#jaie-2026-title', '#unknown']) expect(tabOfHash(hash), hash).toBe('literature');
});

it('writes #stabileo-research for Original research and clears the hash for Reproduced literature, so a reload reopens the same tab', () => {
  expect(hashOfTab('own')).toBe('#stabileo-research');
  expect(hashOfTab('literature')).toBe('');
  for (const tab of GALLERY_TABS) expect(tabOfHash(hashOfTab(tab)), tab).toBe(tab);
});

it('moves between the two tabs with the arrow keys, Home and End, and ignores other keys', () => {
  expect(GALLERY_TABS).toEqual(['literature', 'own']);
  expect(tabAfterKey('literature', 'ArrowRight')).toBe('own');
  expect(tabAfterKey('own', 'ArrowRight')).toBe('literature');
  expect(tabAfterKey('own', 'ArrowLeft')).toBe('literature');
  expect(tabAfterKey('literature', 'ArrowLeft')).toBe('own');
  expect(tabAfterKey('own', 'Home')).toBe('literature');
  expect(tabAfterKey('literature', 'Home')).toBe('literature');
  expect(tabAfterKey('literature', 'End')).toBe('own');
  expect(tabAfterKey('own', 'End')).toBe('own');
  for (const key of ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'Tab', 'a']) expect(tabAfterKey('own', key), key).toBeUndefined();
});

it('shows each Stabileo paper with its own figure, and its title without the release suffix', () => {
  const stems = Object.values(STABILEO_PAPERS).map((p) => p.thumb);
  expect(new Set(stems).size).toBe(19);
  for (const [id, { n }] of Object.entries(STABILEO_PAPERS)) {
    expect(thumbOf(id), id).toMatch(new RegExp(`^p${String(n).padStart(2, '0')}-[a-z-]+$`));
    expect(existsSync(new URL(`../../../../public/screenshots/stabileo-papers/${thumbOf(id)}-800.webp`, import.meta.url)), id).toBe(true);
  }
  expect(displayTitle('Rare-Gap Buckling in Intermittently Supported Members (v8.3.0)')).toBe('Rare-Gap Buckling in Intermittently Supported Members');
  expect(displayTitle('A (v2) Study')).toBe('A (v2) Study');
  expect(displayTitle('Bounds (Part 1)')).toBe('Bounds (Part 1)');
});
