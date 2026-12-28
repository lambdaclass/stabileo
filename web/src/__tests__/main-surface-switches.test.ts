import { PUBLIC_LOCALES } from '../lib/i18n/offered';
import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import main from './fixtures/origin-main-public-surface.json';
import { routeKind } from '../lib/public-route';
import { publicPaths, writtenIn } from '../../scripts/public-paths';
import { publicFeatureEnabled } from '../lib/features';
import { publishedLocales } from '../lib/i18n/published';
import { setPublicLocale } from '../lib/i18n/store.svelte';
import ShapePage from '../components/research/feher2026/ShapePage.svelte';

const SPECTRA_PAGE = /kiureghian(?!-2000b)/;
const off = () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.stubGlobal('__PUBLIC_FEATURES__', { accounts: false, research: false, tools: false, diagramGame: false });
};
afterEach(() => { setPublicLocale('en'); vi.unstubAllGlobals(); vi.resetModules(); });

it('known wrong result: #1950 — switches off preserve main public routes, nav and prerender pages exactly', async () => {
  off();
  const prerender = (await publicPaths()).sort();
  expect(prerender).toEqual(main.routes);
  const candidates = [...main.routes, '/tools/mohr-2d', '/tools/mohr-3d', '/tools/beam-frame', '/tools/tower', '/tools/earthquake-frame', '/tools/rc-column', '/tools/slab-on-columns', '/tools/outrigger', '/tools/arch', '/tools/three-support-beam', '/tools/rc-beam', '/diagram-game', '/games', '/games/diagram-game', '/register', '/terms', '/privacy', '/usage-data'];
  const routes = candidates.filter(path => path === '/' || routeKind(new URL(`https://stabileo.test/en${path === '/' ? '' : path}/`)).kind !== 'landing').sort();
  expect(routes).toEqual(main.routes);
  const { SITE_NAV } = await import('../components/site/site-nav');
  expect(SITE_NAV).toEqual(main.nav);
  for (const path of main.routes) {
    expect(publicFeatureEnabled(path), path).toBe(true);
    expect(writtenIn(path), path).toContain('en');
  }
  expect(routeKind(new URL('https://stabileo.test/en/examples/beam-frame/'))).toEqual({ kind: 'examples', path: '/examples/beam-frame' });
});

it('known wrong result: #1916 — keeps Fehér main controls and hides only added sliders, explanations and Hungarian research', () => {
  off();
  for (const path of main.research.filter((p) => !SPECTRA_PAGE.test(p))) {
    const expected = [...main.researchLocales[path as keyof typeof main.researchLocales]];
    expect(expected.indexOf('it'), path).toBe(expected.indexOf('zh') - 1);
    expected.push('nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl');
    expect(publishedLocales(path), path).toEqual(expected);
  }
  // The response-spectrum pages of #2697 are written only in the languages main offered when they landed.
  for (const path of main.research.filter((p) => SPECTRA_PAGE.test(p))) {
    expect(publishedLocales(path), path).toEqual([...main.researchLocales[path as keyof typeof main.researchLocales], 'nl', 'ru']);
  }
  const body = render(ShapePage).body;
  for (const id of ['shape-theta', 'shape-delta']) expect(body).toContain(`id="${id}"`);
  for (const id of ['shape-q', 'shape-members', 'why']) expect(body).not.toContain(`id="${id}"`);
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: true });
  expect(publishedLocales('/research').includes('hu')).toBe(PUBLIC_LOCALES.includes('hu'));
  const enabled = render(ShapePage).body;
  for (const id of ['shape-q', 'shape-members', 'why']) expect(enabled).toContain(`id="${id}"`);
});

it('known wrong result: #1950 — switches on publish added routes and consolidation without changing calculator corrections', async () => {
  off();
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, tools: true });
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: true });
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, diagramGame: true });
  const paths = await publicPaths();
  for (const path of ['/tools/mohr-2d', '/tools/mohr-3d', '/tools/beam-frame', '/games', '/games/diagram-game']) {
    expect(paths).toContain(path);
    expect(routeKind(new URL(`https://stabileo.test/en${path}/`)).kind).not.toBe('landing');
  }
  expect(paths).toContain('/examples');
  const { SITE_NAV } = await import('../components/site/site-nav');
  expect(SITE_NAV.map(item => item.id)).toEqual(['basic', 'tools', 'game', 'research', 'autoresearch', 'pricing', 'blog']);
  const loader = readFileSync(new URL('../components/tools/load-page.ts', import.meta.url), 'utf8');
  expect(loader).toContain('loadToolDetail');
});

it.each(Array.from({ length: 8 }, (_, mask) => mask))('known wrong result: #1950 — publication uses build flags consistently for combination %i', async mask => {
  off();
  const flags = { research: !!(mask & 1), tools: !!(mask & 2), diagramGame: !!(mask & 4), accounts: false };
  vi.stubGlobal('__PUBLIC_FEATURES__', flags);
  const paths = await publicPaths();
  const models = ['beam-frame', 'slab-on-columns', 'earthquake-frame', 'rc-column', 'outrigger', 'tower'].map(id => `/tools/${id}`);
  const expected = [...main.routes.filter(path => !flags.tools || !path.startsWith('/examples/')), ...(flags.tools ? [...models, '/tools/arch', '/tools/three-support-beam', '/tools/rc-beam', '/tools/mohr-2d', '/tools/mohr-3d'] : []), ...(flags.diagramGame ? ['/games', '/games/diagram-game'] : [])].sort();
  expect(paths.sort()).toEqual(expected);
  for (const path of main.research) {
    expect(writtenIn(path).includes('hu'), path).toBe(flags.research && PUBLIC_LOCALES.includes('hu'));
    expect(publishedLocales(path, flags)).toEqual(writtenIn(path));
  }
  const { movedPages, RETIRED_RELEASE_POSTS } = await import('../lib/legacy-routes');
  expect([...movedPages(flags)].sort()).toEqual([...(flags.diagramGame ? ['/diagram-game'] : []), ...(flags.tools ? main.routes.filter(path => path.startsWith('/examples/')) : []), ...RETIRED_RELEASE_POSTS].sort());
});

it('known wrong result: #1916 — unpublished Hungarian research addresses fall back to English while retaining query and fragment', async () => {
  off();
  const { unpublishedResearchAddress } = await import('../lib/research-fallback');
  for (const path of main.research) {
    const location = { pathname: `/hu${path}/`, search: '?round=2', hash: '#checks' };
    expect(unpublishedResearchAddress(location)).toBe(`/en${path}/?round=2#checks`);
    vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: true });
    expect(unpublishedResearchAddress(location)).toBeNull();
    vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: false });
  }
  for (const path of ['/hu/', '/hu/tools/', '/en/research/', '/hu/researching/']) expect(unpublishedResearchAddress({ pathname: path, search: '', hash: '' })).toBeNull();
});

it('keeps the original calculator and example headings translated with integration switches off', async () => {
  off();
  const { render: renderPage } = await import('svelte/server');
  const { setPublicLocale: setViewLocale } = await import('../lib/i18n/store.svelte');
  const { loadToolsPage } = await import('../components/tools/load-page');
  const { loadExamplesPage } = await import('../components/examples/load-page');
  const { PUBLIC_LOCALES } = await import('../lib/i18n/offered');
  const examples = (await import('../components/examples/main-copy.json')).default;
  const { exampleStrings } = await import('../components/examples/strings');
  const calculators = (await import('../components/tools/main-copy.json')).default;
  const { toolTranslations } = await import('../components/tools/translations');
  const ToolsPage = await loadToolsPage('/tools');
  const ExamplesPage = await loadExamplesPage();
  for (const locale of PUBLIC_LOCALES) {
    setViewLocale(locale);
    const toolCopy = calculators[locale as keyof typeof calculators] ?? toolTranslations[locale];
    expect(renderPage(ToolsPage, { props: { path: '/tools' } }).body).toContain(toolCopy['tools.index']);
    const exampleCopy: Record<string, string> = { ...examples[locale as keyof typeof examples], ...exampleStrings[locale] };
    expect(renderPage(ExamplesPage, { props: { path: '/examples' } }).body).toContain(exampleCopy['beam-frame.title']);
    for (const id of ['beam-frame', 'slab-on-columns', 'earthquake-frame', 'rc-column', 'outrigger', 'tower']) {
      const title = exampleCopy[`${id}.title`];
      expect(title).toBeTruthy();
      expect(renderPage(ExamplesPage, { props: { path: `/examples/${id}` } }).body, `${locale} ${id}`).toContain(title);
    }
  }
  setViewLocale('en');
});
