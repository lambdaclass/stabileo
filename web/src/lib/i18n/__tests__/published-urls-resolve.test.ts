/**
 * PROOF that every URL the site publishes is a URL the host actually serves.
 *
 * ── The defect ──
 *
 * The pages are directories on disk, and GitHub Pages answers a directory
 * request with a 301 to the slashed form. That cannot be disabled. The URL
 * builders emitted the UNSLASHED form, so the site published eighteen
 * addresses it does not serve:
 *
 *   sitemap says      https://stabileo.com/en/blog
 *   the host answers  301 -> https://stabileo.com/en/blog/
 *   and that page declared  <link rel="canonical" href=".../en/blog">
 *
 * — a canonical pointing at a URL that redirects back to the page declaring
 * it, and an hreflang set built the same way. Google resolves the chain in
 * practice, but it is explicit that the canonical and the hreflang have to
 * agree or it may ignore the hreflang, which is the three-language linkage
 * the whole prefix scheme exists to express.
 *
 * ── Why this checks the artifact, and on disk ──
 *
 * Because the thing being asserted IS the disk layout. GitHub Pages serves
 * `/a/b/` from `a/b/index.html` with no redirect, and `/a/b` with one. A local
 * preview server does not reproduce that — `vite preview` happily serves both
 * — so a test over HTTP would pass on exactly the bug that reached production.
 * The file must exist at the path the URL names.
 *
 * ── Why it builds its own, rather than reading dist/ ──
 *
 * It used to read a checked-out `dist/` and `describe.skip` itself when that
 * was absent. Measured on this branch: with `dist/sitemap.xml` moved aside the
 * whole file reported `4 skipped` and the run went green. A gate that skips
 * itself when the artifact is missing reports success on precisely the machine
 * where nobody has checked — and reading whatever build ran last is barely
 * better, since a stale `dist/` can satisfy it while the current tree is
 * broken.
 *
 * So it spawns its own build into a throwaway directory, like
 * `no-dev-assets-in-build.test.ts` and `e2e-hook-gating.test.ts` do, unless
 * `make test.web.build` hands it a build stamped from this exact tree
 * (`shared-build.ts` fails on any other), and is declared in
 * PRODUCTION_BUILD_TESTS for the same reason. It cannot go inert.
 *
 * Living under `src/` is part of that: `harness-architecture.test.ts` only
 * walks `src/`, so in `scripts/__tests__/` this file was invisible to the rule
 * that a process-spawning test must be declared. Now the harness polices this
 * declaration itself.
 *
 * Cost: one `vite build` plus one prerender pass, and the prerender drives a
 * headless Chromium over nineteen pages. That is the price of an assertion
 * about the artifact rather than about the intention; the build pass is serial
 * for exactly this kind of thing.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, existsSync, statSync, rmSync, readdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchMetadataSuite } from './search-metadata';
import { sharedBuild, SHARED_PRERENDERED_BUILD, viteBuild } from '../../utils/__tests__/shared-build';
import catalog from '../../../../../research/papers.json';
import { EXPERIMENTS } from '../../../components/research/experiments';
import { RESEARCH_GALLERY, RESEARCH_PAPER_PATHS, RESEARCH_SECTION_PATHS, researchLastReview } from '../../../components/research/locales';
import { PAPER_LOCALES } from '../../../components/paper/locales';
import { STABILEO_PAPER_PAGES, STABILEO_PAPER_ROOT, stabileoPaperPathOf } from '../../research/stabileo-paper-pages';
import { PUBLIC_LOCALES } from '../offered';
import { publishedLocales } from '../published';
import { MOVED_PAGES, movedRoute } from '../../legacy-routes';

const flags = await vi.hoisted(async () => {
  const { featuresForMode } = await import('../../../../config/public-features.mjs');
  const production = featuresForMode('production');
  vi.stubGlobal('__PUBLIC_FEATURES__', production);
  vi.resetModules();
  return production;
});

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(__dirname, '../../../..');
const OUT = '.dist-publishedurls';
const SHARED = sharedBuild(SHARED_PRERENDERED_BUILD);
const DIST = SHARED ?? resolve(WEB_ROOT, OUT);
const SITEMAP = join(DIST, 'sitemap.xml');
const ORIGIN = 'https://stabileo.com';

const execFileAsync = promisify(execFile);

/**
 * A real file, not a directory.
 *
 * `existsSync` answers true for a directory, and a directory is precisely what
 * GitHub Pages redirects. The first version of this gate used it and passed
 * against the very defect it was written for: `en/blog` exists — as a folder —
 * so `/en/blog` looked served.
 */
function isFile(p: string): boolean {
  return existsSync(p) && statSync(p).isFile();
}

function attributes(tag: string): Record<string, string> {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
}

/** The hreflang set a page head or a sitemap entry declares, as sorted `<lang> <href>` lines, whatever order each tag puts its attributes in. */
function hreflangSet(markup: string): string[] {
  return [...markup.matchAll(/<(?:xhtml:)?link\b[^>]*>/g)]
    .map(([tag]) => attributes(tag))
    .filter((a) => a.rel === 'alternate' && a.hreflang !== undefined)
    .map((a) => `${a.hreflang} ${a.href}`)
    .sort();
}

/** Why a sitemap entry and the file it names disagree on hreflang, or null when they agree on a non-empty set. */
function hreflangDisagreement(entry: string, page: string | null): string | null {
  if (page === null) return 'no built file';
  const listed = hreflangSet(entry);
  const declared = hreflangSet(page);
  if (listed.length === 0) return 'the sitemap lists no hreflang';
  if (declared.length === 0) return 'the page declares no hreflang';
  if (listed.join('\n') !== declared.join('\n')) return `sitemap: ${listed.join(', ')}\n    page:    ${declared.join(', ')}`;
  return null;
}

/** Every <loc> in the sitemap, as an absolute URL. */
function publishedUrls(): string[] {
  const xml = readFileSync(SITEMAP, 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

/** The file GitHub Pages would serve for a path, or null if it would redirect. */
function fileServedWithoutRedirect(pathname: string): string | null {
  // A path ending in '/' is served from <dir>/index.html, directly.
  if (pathname.endsWith('/')) {
    const file = join(DIST, pathname, 'index.html');
    return isFile(file) ? file : null;
  }
  // Otherwise only an exact file (or its .html form) avoids the redirect.
  for (const candidate of [join(DIST, pathname), `${join(DIST, pathname)}.html`]) {
    if (isFile(candidate)) return candidate;
  }
  return null;
}

describe('every published URL is served, not redirected', () => {
  beforeAll(async () => {
    if (SHARED) return;
    await viteBuild(OUT, { timeout: 300_000 });
    // The sitemap and the prerendered pages both come from this step, and
    // PRERENDER_OUT keeps it off the developer's own dist/.
    await execFileAsync('npx', ['tsx', 'scripts/prerender.ts'], {
      cwd: WEB_ROOT,
      timeout: 300_000,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, PRERENDER_OUT: DIST },
    });
  }, 660_000);

  afterAll(() => {
    vi.unstubAllGlobals();
    if (!SHARED) rmSync(DIST, { recursive: true, force: true });
  });

  searchMetadataSuite(DIST);

  it('publishes configured routes and strips disabled account and game UI', () => {
    const routes = [
      ['/en/research/', true],
      ['/hu/research/', flags.research],
      ['/en/tools/', true],
      ['/en/tools/mohr-2d/', flags.tools],
      // An ad links straight to it: it must be a file the server serves, not only a client route.
      ['/en/register/', flags.accounts],
      ['/es/register/', flags.accounts],
      ['/en/terms/', flags.accounts],
      ['/en/privacy/', flags.accounts],
      ['/en/usage-data/', flags.accounts],
      ['/en/games/', flags.diagramGame],
      ['/es/games/diagram-game/', flags.diagramGame],
      ['/zh/games/diagram-game/', flags.diagramGame],
    ] as const;
    for (const [path, published] of routes) {
      expect(fileServedWithoutRedirect(path) !== null, path).toBe(published);
    }
    const assets = join(DIST, 'assets');
    const chunks = readdirSync(assets).filter(file => file.endsWith('.js'));
    const contains = (pattern: RegExp) => chunks.some(file => pattern.test(readFileSync(join(assets, file), 'utf8')));
    expect(contains(/account\.signInTitle|Sign in to Stabileo|landing\.footAdCookies/)).toBe(flags.accounts);
    expect(contains(/landing\.navGame/)).toBe(flags.diagramGame);
  });

  it('the build produced a sitemap with URLs in it', () => {
    // Without this the three assertions below would pass vacuously on an empty
    // list — the way a gate of this shape usually rots.
    expect(isFile(SITEMAP), `no sitemap at ${SITEMAP}`).toBe(true);
    expect(publishedUrls().length).toBeGreaterThan(0);
  });

  it('leaves the noindexed /register out of the sitemap', () => {
    expect(publishedUrls().filter((url) => /\/register\/?$/.test(url))).toEqual([]);
  });

  it('every sitemap URL resolves to a file with no redirect', () => {
    const unserved = publishedUrls().filter((url) => {
      const { pathname } = new URL(url);
      return fileServedWithoutRedirect(pathname) === null;
    });
    expect(unserved, `these URLs answer 301 before they answer 200:\n${unserved.join('\n')}`).toEqual([]);
  });

  it('each page declares itself as canonical, at the address it is served from', () => {
    const mismatched: string[] = [];
    for (const url of publishedUrls()) {
      const file = fileServedWithoutRedirect(new URL(url).pathname);
      if (!file) continue; // reported by the test above
      const html = readFileSync(file, 'utf8');
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      if (canonical !== url) mismatched.push(`${url}\n    declares ${canonical ?? '(none)'}`);
    }
    expect(mismatched, `canonical disagrees with the served URL:\n${mismatched.join('\n')}`).toEqual([]);
  });

  it('every hreflang target is itself a served URL', () => {
    // The rule Google states plainly: if the canonical and the hreflang do not
    // agree, it may ignore the hreflang. Both must name served addresses.
    const broken: string[] = [];
    for (const url of publishedUrls()) {
      const file = fileServedWithoutRedirect(new URL(url).pathname);
      if (!file) continue;
      const html = readFileSync(file, 'utf8');
      for (const href of hreflangSet(html).map((line) => line.split(' ')[1])) {
        if (!href.startsWith(ORIGIN)) { broken.push(`${url} -> ${href} (foreign origin)`); continue; }
        if (fileServedWithoutRedirect(new URL(href).pathname) === null) {
          broken.push(`${url} -> ${href} (redirects)`);
        }
      }
    }
    expect(broken, `hreflang points at URLs that redirect:\n${broken.join('\n')}`).toEqual([]);
  });
  it('compares hreflang sets whatever the attribute order, and never passes an empty or missing side', () => {
    const entry = '<loc>x</loc><xhtml:link rel="alternate" hreflang="en" href="https://stabileo.com/en/a/"/><xhtml:link href="https://stabileo.com/es/a/" hreflang="es" rel="alternate"/>';
    const page = '<link hreflang="es" rel="alternate" href="https://stabileo.com/es/a/"><link rel="alternate" href="https://stabileo.com/en/a/" hreflang="en"><link rel="alternate" type="application/rss+xml" href="/feed.xml">';
    expect(hreflangSet(entry)).toEqual(['en https://stabileo.com/en/a/', 'es https://stabileo.com/es/a/']);
    expect(hreflangDisagreement(entry, page)).toBeNull();
    expect(hreflangDisagreement(entry, null)).toBe('no built file');
    expect(hreflangDisagreement('<loc>x</loc>', '<head></head>')).toBe('the sitemap lists no hreflang');
    expect(hreflangDisagreement(entry, '<head></head>')).toBe('the page declares no hreflang');
    expect(hreflangDisagreement(entry, '<link rel="alternate" hreflang="en" href="https://stabileo.com/en/a/">')).toMatch(/^sitemap: /);
  });

  it('the sitemap and each page declare the same, non-empty hreflang set', () => {
    const xml = readFileSync(SITEMAP, 'utf8');
    const differ: string[] = [];
    for (const [, block] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const url = block.match(/<loc>([^<]+)<\/loc>/)![1];
      const file = fileServedWithoutRedirect(new URL(url).pathname);
      const why = hreflangDisagreement(block, file && readFileSync(file, 'utf8'));
      if (why) differ.push(`${url}\n    ${why}`);
    }
    expect(differ, `hreflang in the sitemap disagrees with the page:\n${differ.join('\n')}`).toEqual([]);
  });

  it('serves each legacy address according to its feature switch', () => {
    const urls = publishedUrls();
    for (const locale of PUBLIC_LOCALES) {
      for (const from of MOVED_PAGES) {
        const file = fileServedWithoutRedirect(`/${locale}${from}/`);
        if (from === '/diagram-game' && !flags.diagramGame) {
          expect(file, `/${locale}${from}/`).toBeNull();
          continue;
        }
        expect(file, `${locale}${from}`).not.toBeNull();
        const moved = movedRoute(from, flags);
        const to = `/${locale}${moved ?? from}/`;
        const html = readFileSync(file!, 'utf8');
        expect(html, `${locale}${from} canonical target ${to}`).toContain(`<link rel="canonical" href="${ORIGIN}${to}">`);
        if (moved !== null) {
          expect(html).toContain('location.search + location.hash');
          expect(urls).not.toContain(`${ORIGIN}/${locale}${from}/`);
        } else {
          expect(html).not.toContain('http-equiv="refresh"');
          expect(urls).toContain(`${ORIGIN}/${locale}${from}/`);
        }
        expect(fileServedWithoutRedirect(to), to).not.toBeNull();
      }
    }
  });

  it('publishes /paper only in the languages it is written in', () => {
    const paper = publishedUrls().filter((u) => /^https:\/\/stabileo\.com\/[a-z]{2}\/paper\/$/.test(u));
    expect(paper.sort()).toEqual(PAPER_LOCALES.map((l) => `${ORIGIN}/${l}/paper/`).sort());
    const declared = hreflangSet(readFileSync(join(DIST, 'en/paper/index.html'), 'utf8')).filter((l) => !l.startsWith('x-default '));
    expect(declared).toEqual(PAPER_LOCALES.map((l) => `${l} ${ORIGIN}/${l}/paper/`).sort());
    const built = PUBLIC_LOCALES.filter((l) => existsSync(join(DIST, l, 'paper/index.html')));
    expect(built).toEqual(PUBLIC_LOCALES.filter((l) => PAPER_LOCALES.includes(l)));
  });

  describe('research', () => {
    const publishedIn = (path: string): readonly string[] => publishedLocales(path);
    const published = [RESEARCH_GALLERY, ...RESEARCH_PAPER_PATHS, ...RESEARCH_SECTION_PATHS].flatMap((path) => publishedIn(path).map((locale) => ({ path, locale, url: `${ORIGIN}/${locale}${path}/` })));
    const html = (url: string) => readFileSync(join(DIST, new URL(url).pathname, 'index.html'), 'utf8');
    const prerendered = (page: string) => page.match(/<div id="prerender">([\s\S]*)<div id="app">/)?.[1] ?? '';
    const text = (s: string) => s.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n').replace(/&[a-z#0-9]+;/g, ' ');
    // A Chinese character fills the width of two Latin letters, so a Chinese line counts it twice.
    const lines = (s: string) => text(s).split('\n').map((l) => l.trim()).filter((l) => l.length + (l.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0) >= 30 && /\p{Ll}{3}|\p{Script=Han}{3}|\p{Script=Hiragana}{3}|\p{Script=Katakana}{3}|\p{Script=Hangul}{3}/u.test(l));
    const title = (page: string) => page.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    const paperIdOf = (path: string) => EXPERIMENTS.find((e) => e.path === path)?.paperId ?? catalog.papers.find((p) => stabileoPaperPathOf(p.id) === path)?.id;

    it.each(STABILEO_PAPER_PAGES)('publishes Stabileo paper %s at /research/papers/%s, citing its catalogue entry', (_, slug) => {
      expect(paperIdOf(`${STABILEO_PAPER_ROOT}/${slug}`)).toBe(`carrone-2026-${slug}`);
      expect(RESEARCH_PAPER_PATHS).toContain(`${STABILEO_PAPER_ROOT}/${slug}`);
    });

    it('lists every published research page in the sitemap, dated by its latest review', () => {
      const xml = readFileSync(SITEMAP, 'utf8');
      const missing = published.filter(({ url }) => !xml.includes(`<loc>${url}</loc>`)).map(({ url }) => url);
      expect(missing, `research pages missing from the sitemap:\n${missing.join('\n')}`).toEqual([]);
      for (const { path, url } of published) {
        const lastmod = xml.match(new RegExp(`<loc>${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>\\s*<lastmod>([^<]+)</lastmod>`))?.[1];
        expect(lastmod, url).toBe(researchLastReview(path));
      }
    });

    it('declares exactly the languages each research page is published in as its hreflang set', () => {
      for (const { path, url } of published) {
        const declared = hreflangSet(html(url)).filter((l) => !l.startsWith('x-default '));
        expect(declared, url).toEqual(publishedIn(path).map((l) => `${l} ${ORIGIN}/${l}${path}/`).sort());
      }
    });

    it('writes no research page in a language it is not published in', () => {
      const stray = [RESEARCH_GALLERY, ...RESEARCH_PAPER_PATHS, ...RESEARCH_SECTION_PATHS].flatMap((path) =>
        ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu'].filter((l) => !publishedIn(path).includes(l) && existsSync(join(DIST, l, path, 'index.html'))).map((l) => `/${l}${path}/`),
      );
      expect(stray).toEqual([]);
      const unlisted = publishedUrls().filter((u) => /\/(de|fr|tr|hu)\/research(\/|$)/.test(u)).filter((u) => {
        const [, locale, path] = new URL(u).pathname.match(/^\/(\w+)(\/research.*?)\/?$/)!;
        return !publishedIn(path).includes(locale);
      });
      expect(unlisted).toEqual([]);
    });

    it.each(RESEARCH_PAPER_PATHS)('%s ships its content, a self canonical, no noindex and a citation of the paper', (path) => {
      const paperId = paperIdOf(path);
      expect(paperId, `${path} cites no catalogue entry`).toBeTruthy();
      const doi = catalog.papers.find((p) => p.id === paperId)!.doi;
      for (const locale of publishedIn(path)) {
        const url = `${ORIGIN}/${locale}${path}/`;
        const page = html(url);
        const body = prerendered(page);
        const h1 = body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '').trim();
        expect(h1, `${url} has no h1 in its prerendered HTML`).toBeTruthy();
        expect(lines(body).length, `${url} prerendered almost no text`).toBeGreaterThan(10);
        expect(page.match(/<link rel="canonical" href="([^"]+)"/)?.[1]).toBe(url);
        expect(page).not.toMatch(/<meta[^>]*name="robots"[^>]*noindex/i);
        expect(title(page)).toMatch(/— Stabileo Research$/);
        const ld = [...page.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([, j]) => JSON.parse(j)['@graph'] ?? []);
        const article = ld.find((n: { '@id'?: string }) => n['@id'] === `${url}#article`);
        expect(article, `${url} has no ScholarlyArticle`).toBeTruthy();
        expect(article.citation.identifier.value).toBe(doi);
        expect(body).toContain(`https://doi.org/${doi}`);
      }
    });

    it.each(RESEARCH_PAPER_PATHS.filter((path) => publishedIn(path).length > 1))('%s is translated wherever it is published', (path) => {
      const en = html(`${ORIGIN}/en${path}/`);
      const english = lines(prerendered(en));
      for (const locale of publishedIn(path).filter((l) => l !== 'en')) {
        const page = html(`${ORIGIN}/${locale}${path}/`);
        expect(title(page), `${locale}${path} keeps the English <title>`).not.toBe(title(en));
        const ownLines = new Set(lines(prerendered(page)));
        const same = english.filter((l) => ownLines.has(l)).reduce((n, l) => n + l.length, 0);
        const total = english.reduce((n, l) => n + l.length, 0);
        expect(same / total, `${locale}${path} repeats ${Math.round((100 * same) / total)}% of the English text`).toBeLessThan(0.35);
      }
    });

    it.each(RESEARCH_SECTION_PATHS)('%s ships its content, a self canonical, no noindex, and is translated wherever it is published', (path) => {
      const english = lines(prerendered(html(`${ORIGIN}/en${path}/`)));
      for (const locale of publishedIn(path)) {
        const url = `${ORIGIN}/${locale}${path}/`;
        const page = html(url);
        const body = prerendered(page);
        expect(body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '').trim(), `${url} has no h1`).toBeTruthy();
        expect(lines(body).length, `${url} prerendered almost no text`).toBeGreaterThan(10);
        expect(page.match(/<link rel="canonical" href="([^"]+)"/)?.[1]).toBe(url);
        expect(page).not.toMatch(/<meta[^>]*name="robots"[^>]*noindex/i);
        expect(title(page)).toMatch(/— Stabileo Research$/);
        if (locale === 'en') continue;
        const own = new Set(lines(body));
        const same = english.filter((l) => own.has(l)).reduce((n, l) => n + l.length, 0);
        const total = english.reduce((n, l) => n + l.length, 0);
        expect(same / total, `${locale}${path} repeats ${Math.round((100 * same) / total)}% of the English text`).toBeLessThan(0.35);
      }
    });

    it('links every paper from the gallery with a crawlable href to a URL it is published under', () => {
      for (const locale of publishedIn(RESEARCH_GALLERY)) {
        const body = prerendered(html(`${ORIGIN}/${locale}${RESEARCH_GALLERY}/`));
        for (const path of RESEARCH_PAPER_PATHS) {
          const target = publishedIn(path).includes(locale) ? locale : 'en';
          expect(body, `/${locale}/research/ does not link ${path}`).toContain(`href="/${target}${path}/"`);
        }
      }
    });
  });
});
