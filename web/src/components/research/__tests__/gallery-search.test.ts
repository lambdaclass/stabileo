import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import Gallery from '../Gallery.svelte';
import { NO_RESEARCH_QUERY, decades, isDefaultResearchQuery, searchResearch, type Searchable } from '../gallery-search';
import { SEARCH_STRINGS } from '../search-i18n';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';
import { FIELD_NAMES } from '../i18n';
import catalog from '../../../../../research/papers.json';

const ITEMS: Searchable[] = [
  { id: 'turner', title: 'Turner 1956: triangles', year: 1956, field: 'numerical-methods', statuses: ['numerically-validated', 'interactive'], text: ['M. J. Turner', 'Journal of the Aeronautical Sciences', '10.2514/8.3664'] },
  { id: 'bathe', title: 'Bathe and Dvorkin 1985: a plate that does not lock', year: 1985, field: 'shells', statuses: ['numerically-validated', 'interactive'], text: ['Klaus-Jürgen Bathe', 'Eduardo N. Dvorkin', 'International Journal for Numerical Methods in Engineering'] },
  { id: 'chapelle', title: 'Chapelle and Bathe 1998: bending or membrane', year: 1998, field: 'shells', statuses: ['numerically-validated'], text: ['Dominique Chapelle', 'Klaus-Jürgen Bathe', 'Computers & Structures'] },
  { id: 'maxwell', title: 'Maxwell 1864: counting bars', year: 1864, field: 'limit-analysis', statuses: ['proposed'], text: ['James Clerk Maxwell', 'Philosophical Magazine'] },
];
const ids = (q: Partial<typeof NO_RESEARCH_QUERY>) => searchResearch(ITEMS, (i) => i, { ...NO_RESEARCH_QUERY, ...q }).map((i) => i.id);

describe('searchResearch', () => {
  it('keeps the curated order when nothing is asked', () => {
    expect(ids({})).toEqual(['turner', 'bathe', 'chapelle', 'maxwell']);
    expect(isDefaultResearchQuery(NO_RESEARCH_QUERY)).toBe(true);
    expect(isDefaultResearchQuery({ ...NO_RESEARCH_QUERY, text: '  ' })).toBe(true);
    expect(isDefaultResearchQuery({ ...NO_RESEARCH_QUERY, order: 'newest' })).toBe(false);
  });

  it('matches every word against title, authors, venue, DOI and year, ignoring case and accents', () => {
    expect(ids({ text: 'bathe' })).toEqual(['bathe', 'chapelle']);
    expect(ids({ text: 'JURGEN dvorkin' })).toEqual(['bathe']);
    expect(ids({ text: '10.2514' })).toEqual(['turner']);
    expect(ids({ text: '1864' })).toEqual(['maxwell']);
    expect(ids({ text: 'magazine maxwell' })).toEqual(['maxwell']);
    expect(ids({ text: 'nothing like this' })).toEqual([]);
  });

  it('filters by field, status and decade together', () => {
    expect(ids({ field: 'shells' })).toEqual(['bathe', 'chapelle']);
    expect(ids({ status: 'interactive' })).toEqual(['turner', 'bathe']);
    expect(ids({ field: 'shells', status: 'interactive' })).toEqual(['bathe']);
    expect(ids({ decade: '1990' })).toEqual(['chapelle']);
    expect(ids({ decade: '1950', text: 'bathe' })).toEqual([]);
  });

  it('sorts by year either way and by title', () => {
    expect(ids({ order: 'newest' })).toEqual(['chapelle', 'bathe', 'turner', 'maxwell']);
    expect(ids({ order: 'oldest' })).toEqual(['maxwell', 'turner', 'bathe', 'chapelle']);
    expect(ids({ order: 'title' })).toEqual(['bathe', 'chapelle', 'maxwell', 'turner']);
  });

  it('lists decades newest first with their counts', () => {
    expect(decades([1956, 1985, 1998, 1864, 1987])).toEqual([['1990', 1], ['1980', 2], ['1950', 1], ['1860', 1]]);
  });
});

describe('the gallery search bar', () => {
  const original = publicI18n.locale;
  afterEach(() => setLocale(original));

  it('is translated in every public language', () => {
    for (const locale of PUBLIC_LOCALES) {
      const strings = SEARCH_STRINGS[locale];
      expect(strings, locale).toBeDefined();
      for (const [key, value] of Object.entries(strings)) expect(value.trim(), `${locale}.${key}`).not.toBe('');
      expect(strings.decade, locale).toContain('{decade}');
      expect(strings.resultsMany, locale).toContain('{n}');
    }
  });

  it('renders the search field and the four filters above the tabs', () => {
    for (const locale of PUBLIC_LOCALES) {
      setLocale(locale);
      const { body } = render(Gallery);
      const tools = body.indexOf('data-testid="research-tools"');
      expect(tools, locale).toBeGreaterThan(0);
      expect(tools, locale).toBeLessThan(body.indexOf('role="tablist"'));
      for (const id of ['research-search', 'research-field', 'research-status', 'research-decade', 'research-order']) expect(body, `${locale} ${id}`).toContain(`data-testid="${id}"`);
      expect(body).toContain(`placeholder="${SEARCH_STRINGS[locale].placeholder.replace(/&/g, '&amp;')}"`);
    }
  });
});

describe('the failure case studies area', () => {
  const original = publicI18n.locale;
  afterEach(() => setLocale(original));

  it('is named in every public language and offered by the field filter, which keeps only its papers', () => {
    const cases = catalog.papers.filter((p) => p.area === 'case-studies').map((p) => p.id);
    expect(cases).toContain('marshall-1982');
    for (const locale of PUBLIC_LOCALES) {
      const name = FIELD_NAMES[locale]?.['case-studies'];
      expect(name, locale).toBeTruthy();
      setLocale(locale);
      const { body } = render(Gallery);
      expect(body, locale).toContain(`<option value="case-studies">${name!.replace(/&/g, '&amp;')} (${cases.length})</option>`);
    }
    const view = (p: (typeof catalog.papers)[number]): Searchable => ({ id: p.id, title: p.crossref.title, year: p.crossref.year, field: p.area, statuses: [p.status], text: [] });
    expect(searchResearch(catalog.papers, view, { ...NO_RESEARCH_QUERY, field: 'case-studies' }).map((p) => p.id)).toEqual(cases);
  });
});
