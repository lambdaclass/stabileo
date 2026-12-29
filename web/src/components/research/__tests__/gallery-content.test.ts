import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import Gallery from '../Gallery.svelte';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { EXPERIMENTS } from '../experiments';
import catalog from '../../../../../research/papers.json';
import { bibliography, citation } from '../catalogue';
import { finalReview, reviewCount } from '../reviews';
import { rs } from '../i18n';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';

const original = publicI18n.locale;
afterEach(() => setLocale(original));
it('renders citations without empty separators and descriptive leads for every live card', () => {
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const { body } = render(Gallery);
    const cards = [...body.matchAll(/<li class="rs-g-runcard[^>]*>([\s\S]*?)<\/li>/g)];
    expect(cards).toHaveLength(EXPERIMENTS.length);
    for (const [card] of cards) {
      const byline = card.match(/<p class="rs-g-by[^>]*>([\s\S]*?)<\/p>/)![1].replace(/<[^>]*>/g, '');
      expect(byline).not.toMatch(/(?:[,·]\s*[,·]|\.\s+[,·])/);
      const lead = card.match(/<p class="rs-g-hook[^>]*>([\s\S]*?)<\/p>/)![1].replace(/<[^>]*>/g, '');
      expect(lead.length).toBeGreaterThan(((locale === 'zh' || locale === 'ja') || locale === 'ko') ? 12 : 30);
      expect(lead).not.toMatch(/^(First version|Primera versión|Primeira versão).*\d+ (reviews|revisiones|revisões)/);
    }
  }
});
/** Papers whose second review round (Kimi, Codex, Claude; 2026-10-30) is fixed and recorded. */
const SECOND_ROUND = new Set(['mattiasson-elastica', 'ferrari-2025', 'shauer-2025', 'grossman-2026', 'fairclough-2026', 'zmyslony-2026', 'pastrana-2026', 'riks-1979', 'horne-1979', 'macneal-harder-1985', 'cqc-1981', 'newmark-1959', 'navier-plate', 'dadeppo-arch-1975', 'lee-frame-1968', 'andreassen-2011']);
const ROUNDS: Record<string, number> = { 'mattiasson-elastica': 3 };
const AWAITING_REVIEW = new Set(['bazant-zhou-2002', 'westergaard-1933', 'fajfar-2000', 'irvine-1974', 'ormondroyd-1928', 'mander-1988', 'cross-1932', 'seed-1988', 'billah-1991', 'jakobsen-1994', 'park-2019', 'burland-2003', 'marshall-1982', 'menun-der-kiureghian-2000b', 'strogatz-2005', 'gilbert-2003', 'michell-1904', 'schek-1974', 'zheng-2014', 'kane-2014', 'zienkiewicz-zhu-1987', 'bathe-2000', 'chapelle-1998', 'bathe-dvorkin-1986', 'bucalem-1993', 'bathe-dvorkin-1985', 'batoz-1980', 'courant-1943', 'calladine-1978', 'maxwell-1864', 'hrennikoff-1941', 'turner-1956', 'timoshenko-1921', 'der-kiureghian-1981', 'smeby-der-kiureghian-1985', 'wang-der-kiureghian-2014', 'igusa-der-kiureghian-1985', 'pozzi-der-kiureghian-2015', 'menun-der-kiureghian-2000', 'menun-der-kiureghian-1998', 'der-kiureghian-neuenhofer-1992', 'gay-neto-2014', 'feher-sipos-varkonyi-2026', 'heyman-1966', 'wang-2024', 'adiels-williams-2025']);
const REVIEWED = EXPERIMENTS.filter(e => !AWAITING_REVIEW.has(e.paperId));
const REVIEW_NOTE = /First version|Primera versión|Primeira versão|Erste Version|Première version|İlk sürüm|review rounds?\b|rondas? de revisión|rodadas? de revisão|Prüfrunden?|cycles? de revue|inceleme turu|Első változat|felülvizsgálati köre?\b/;
it.each(EXPERIMENTS)('$paperId has authors, publication, year and its completed review rounds', e => {
  const paper = catalog.papers.find(p => p.id === e.paperId)!;
  const b = bibliography(paper);
  expect(b.authors.length).toBeGreaterThan(0);
  expect(b.venue.trim()).not.toBe('');
  expect(b.year).toBeGreaterThan(1800);
  expect(citation(paper)).not.toMatch(/,\s*,/);
  if (AWAITING_REVIEW.has(e.paperId)) {
    expect(paper.reviews ?? []).toEqual([]);
    return;
  }
  expect(reviewCount(e.paperId)).toBe(ROUNDS[e.paperId] ?? (SECOND_ROUND.has(e.paperId) ? 2 : 1));
  expect(paper.reviews).toContainEqual({ round: 1, reviewers: ['codex', 'kimi'], date: '2026-10-30' });
  if (SECOND_ROUND.has(e.paperId)) {
    const second = (paper.reviews ?? []).filter(r => r.round === 2);
    expect(second.every(r => r.date === '2026-10-30')).toBe(true);
    expect(new Set(second.flatMap(r => r.reviewers ?? [r.reviewer]))).toEqual(new Set(['kimi', 'codex', 'claude']));
  }
});
it('omits absent bibliographic fields without dangling separators', () => {
  expect(citation({ crossref: { title: 'Book', authors: [], venue: '', year: 1979 } })).toBe('1979');
});
it('translates the gallery scope in every public locale', () => {
  const titles = new Set<string>();
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    titles.add(rs().researchTitle);
    expect(rs().galleryLead.length).toBeGreaterThan(((locale === 'zh' || locale === 'ja') || locale === 'ko') ? 30 : 80);
    expect(rs().galleryLead).toContain('Stabileo');
  }
  expect(titles.size).toBe(PUBLIC_LOCALES.length);
});
it('shows no first-version or review-round note on any card, while the catalogue keeps the records', () => {
  expect(finalReview('mattiasson-elastica')).toBe(true);
  for (const e of REVIEWED) expect(reviewCount(e.paperId)).toBeGreaterThan(0);
  expect(reviewCount('tools-batch-1')).toBe(2);
  expect(reviewCount('tools-batch-2')).toBe(2);
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const { body } = render(Gallery);
    expect(body).not.toContain('rs-g-first');
    expect(body.replace(/<[^>]*>/g, ' ')).not.toMatch(REVIEW_NOTE);
  }
});

it('titles the Riks card in the language its article is written in', async () => {
  const { cardTitle } = await import('../card-title');
  const { articleStrings } = await import('../riksCrisfield/article');
  const riks = EXPERIMENTS.find((e) => e.paperId === 'riks-1979')!;
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    expect(cardTitle(riks)).toBe(articleStrings(locale).arcLengthSnapThroughRiksAndCrisfield);
    const { body } = render(Gallery);
    expect(body).toContain(articleStrings(locale).arcLengthSnapThroughRiksAndCrisfield);
  }
});

it('names each thumbnail link by its localized card title and keeps the image decorative', async () => {
  const { cardTitle } = await import('../card-title');
  for (const locale of PUBLIC_LOCALES.filter(locale => ['en', 'es', 'pt', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'].includes(locale))) {
    setLocale(locale);
    expect(publicI18n.locale).toBe(locale);
    const { body } = render(Gallery);
    const thumbs = [...body.matchAll(/<a[^>]*class="rs-g-thumb[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(thumbs).toHaveLength(EXPERIMENTS.length);
    for (const [link, inner] of thumbs) {
      expect(EXPERIMENTS.some((e) => link.includes(`aria-label="${cardTitle(e).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`))).toBe(true);
      for (const [img] of inner.matchAll(/<img[^>]*>/g)) expect(img).toContain('alt=""');
    }
  }
});

it('the bent-strip card shows its own localized lead', async () => {
  const { translations } = await import('../feher2026/strings');
  for (const locale of PUBLIC_LOCALES.filter(locale => ['en', 'es', 'pt', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'].includes(locale))) {
    setLocale(locale);
    expect(publicI18n.locale).toBe(locale);
    const { body } = render(Gallery);
    const cards = [...body.matchAll(/<li class="rs-g-runcard[^>]*>([\s\S]*?)<\/li>/g)];
    const card = cards.find(([html]) => html.includes('/research/stability/feher-sipos-varkonyi-2026'))![0];
    const lead = card.match(/<p class="rs-g-hook[^>]*>([\s\S]*?)<\/p>/)![1].replace(/<[^>]*>/g, '');
    expect(lead).toBe(translations[locale].lead);
  }
});

it('gives every card its own paper’s lead in every language, never another paper’s', async () => {
  const { cardHook } = await import('../card-hook');
  const { riserHook } = await import('../gayNeto2014/card');
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const hooks = EXPERIMENTS.map((e) => [e.paperId, cardHook(e)] as const);
    for (const [paperId, hook] of hooks) {
      const sharing = hooks.filter(([, other]) => other === hook).map(([id]) => id);
      expect(sharing, `${locale}: ${paperId}`).toEqual([paperId]);
    }
    const riser = EXPERIMENTS.find((e) => e.paperId === 'gay-neto-2014')!;
    expect(cardHook(riser)).toBe(riserHook[locale as keyof typeof riserHook]);
    const { body } = render(Gallery);
    for (const [, hook] of hooks) expect(body).toContain(hook.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  }
});

it('known wrong result: #2613 — the Dutch gallery opens the shell obstacle course in Dutch without an English notice', () => {
  setLocale('nl');
  const cards = render(Gallery).body.match(/<li class="rs-g-runcard[^>]*>[\s\S]*?<\/li>/g) ?? [];
  const shell = cards.filter(card => card.includes('shell-obstacle-course'));
  expect(shell).toHaveLength(1);
  expect(shell[0]).not.toContain('in het Engels');
  expect(cards.filter(card => card.includes('Dit artikel opent in het Engels.'))).toHaveLength(0);
});

it('the Italian gallery opens the shell obstacle course in Italian without an English notice', () => {
  setLocale('it');
  const cards = render(Gallery).body.match(/<li class="rs-g-runcard[^>]*>[\s\S]*?<\/li>/g) ?? [];
  const shell = cards.filter(card => card.includes('shell-obstacle-course'));
  expect(shell).toHaveLength(1);
  expect(shell[0]).not.toContain('Questo articolo si apre in inglese.');
  expect(shell[0]).not.toContain('in inglese');
});
