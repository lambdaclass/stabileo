/**
 * Write real HTML for every public route, so the site can be indexed.
 *
 * ── The problem this exists for ──
 *
 * GitHub Pages serves files. `dist/` held exactly two — index.html and
 * 404.html — so every address except the homepage answered **404** to anyone
 * who asked, and 404.html bounced browsers to `/?route=…` where JavaScript
 * drew the page. A person never noticed. A crawler got a 404 and dropped the
 * URL, which is why `/demo` has been live for months and indexed never. And
 * the homepage, which does answer 200, answered it with zero characters of
 * text: an empty shell that only becomes a page once a script runs.
 *
 * After this, `dist/es/blog/x/index.html` exists, Pages answers 200, and the
 * text is in the file.
 *
 * ── Why a browser and not a template ──
 *
 * The obvious alternative is to render the markup from the post data with a
 * small template. It would be faster and it would be a second implementation
 * of every page — one that drifts from the Svelte components the moment
 * anyone edits them, silently, because nothing compares the two. Driving the
 * real application means the captured HTML is by construction the page we
 * ship. Playwright is already a dev dependency, so this costs no new one.
 *
 * ── Why the markup is not hydrated ──
 *
 * It is captured from a running browser, so it carries none of the anchors
 * Svelte's hydration needs. It goes into `<div id="prerender">`, outside
 * `#app`, and main.ts removes it before mounting. A crawler reads it; a
 * browser sees it for one paint and then the application takes over with its
 * own render. The prerender is a photograph for machines, never a second
 * implementation.
 *
 * Usage (runs as part of `npm run build`):
 *   npx tsx scripts/prerender.ts
 *   PRERENDER_CONCURRENCY=4 npx tsx scripts/prerender.ts
 * Defaults to min(6, CPU count); set 1 for serial diagnostics.
 */
import { chromium, type Browser, type Page, type Request } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureProblem, newPrerenderPage, PRERENDER_NAVIGATION_TIMEOUT_MS, prerenderConcurrency, routePool, waitForRenderedApp } from './prerender-pool';
import { rootHandoffScript } from './root-handoff';
import { notFoundPage } from './not-found-page';
import { buildStarCount, serveStarCount } from './build-stars';
import { paperStructuredData } from './paper-structured-data';
import { withResearchCard } from './research-card';
import { POST_DATE, POST_LASTMOD, publicPaths, writtenIn, buildPublicFeatures, UNLISTED_PATHS } from './public-paths';
import { redirectPage } from './redirect-page';
import { movedPages } from '../src/lib/legacy-routes';
import { findTool } from '../src/components/tools/registry';
import type { Locale } from '../src/lib/i18n/offered';
import { buildPublicLocales } from '../src/lib/i18n/offered-research';
import { isResearchRoute } from '../src/lib/i18n/research-routes';
import { isStandingPagePath } from '../src/lib/blog/pages/paths';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/**
 * Where the prerendered site is written, and where the static server serves from.
 *
 * `dist/` for a real build. `PRERENDER_OUT` overrides it so a test can point this
 * at a throwaway directory and check the published URLs against a build it made
 * itself. The alternative — reading a checked-out `dist/` — proves less and costs
 * more: it is gitignored, is rewritten by `build`, `build:only` and Playwright's
 * `VITE_E2E=1` webServer alike, and is absent on a fresh clone. A gate that reads
 * it either asserts against whichever build ran last, or skips itself.
 */
const DIST = process.env.PRERENDER_OUT
  ? resolve(process.env.PRERENDER_OUT)
  : join(ROOT, 'dist');
const ORIGIN = 'https://stabileo.com';
const LOCALES = buildPublicLocales(buildPublicFeatures().research);
/**
 * The language a browser we do not speak is sent to, and the one the root
 * serves. Kept beside LOCALES because `ROOT_REDIRECT` is built from both.
 */
const DEFAULT_LOCALE = 'en';
/** Build day, for the sitemap's lastmod. */
const TODAY = process.env.PRERENDER_BUILD_DATE ?? new Date().toISOString().slice(0, 10);

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

/**
 * A static server with SPA fallback, for the capture only.
 *
 * Note the irony worth naming: this server behaves exactly the way GitHub
 * Pages does NOT — unknown path falls back to index.html — which is precisely
 * why the bug it fixes was invisible in local testing for so long. Here the
 * fallback is wanted: we are asking the app to render each route.
 */
function serveDist(port: number) {
  return new Promise<{ server: import('node:http').Server; port: number }>((resolve) => {
    const server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let file = join(DIST, decodeURIComponent(url.pathname));
      if (!extname(file) || !existsSync(file)) file = join(DIST, 'index.html');
      try {
        const body = await readFile(file);
        const type = MIME[extname(file)] ?? 'application/octet-stream';
        // Chromium probes MP4 metadata with an open-ended range from byte zero.
        // A 200 keeps that request in flight until Chromium's media timeout.
        if (type === 'video/mp4' && req.headers.range === 'bytes=0-' && body.length > 0) {
          res.writeHead(206, {
            'content-type': type,
            'content-length': body.length,
            'content-range': `bytes 0-${body.length - 1}/${body.length}`,
          });
        } else {
          res.writeHead(200, { 'content-type': type });
        }
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : port });
    });
  });
}

/** The blog index's description in each language, for its feed. */
const BLOG_LEAD = new Map<string, string>();

/** What a captured post says about itself, read back from its own <head>: the feed and the card use it. */
type PostHead = { path: string; locale: Locale; title: string; description: string };

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function headMeta(head: string, attr: string, name: string): string | undefined {
  const re = new RegExp(`<meta[^>]*${attr}="${name}"[^>]*content="([^"]*)"`);
  return head.match(re)?.[1];
}

/**
 * One RSS 2.0 feed per language, newest first, at /<locale>/blog/feed.xml. Pages on the blog
 * advertise it with <link rel="alternate" type="application/rss+xml"> (src/lib/page-meta.ts).
 */
function feedXml(locale: Locale, posts: PostHead[]): string {
  const items = posts
    .filter((p) => p.locale === locale && writtenIn(p.path).includes(locale))
    .sort((a, b) => (POST_DATE.get(b.path) ?? '').localeCompare(POST_DATE.get(a.path) ?? ''))
    .map((p) => {
      const url = `${ORIGIN}/${locale}${p.path}/`;
      const date = new Date(`${POST_DATE.get(p.path) ?? TODAY}T12:00:00Z`).toUTCString();
      return `    <item>\n      <title>${xmlEscape(p.title)}</title>\n      <link>${url}</link>\n      <guid isPermaLink="true">${url}</guid>\n      <pubDate>${date}</pubDate>\n      <description>${xmlEscape(p.description)}</description>\n    </item>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>Stabileo — Blog</title>\n    <link>${ORIGIN}/${locale}/blog/</link>\n    <atom:link href="${ORIGIN}/${locale}/blog/feed.xml" rel="self" type="application/rss+xml"/>\n    <description>${xmlEscape(BLOG_LEAD.get(locale) ?? 'Stabileo')}</description>\n    <language>${locale}</language>\n    <lastBuildDate>${new Date(`${TODAY}T12:00:00Z`).toUTCString()}</lastBuildDate>\n${items.join('\n')}\n  </channel>\n</rss>\n`;
}

/**
 * A post's own social card, 1200×630, in the site's palette and type: the post's title, the
 * blog's eyebrow and the date. One per language (dist/og/blog/<slug>.<locale>.png); the post's
 * og:image and twitter:image point at it (postImageUrl in src/lib/page-meta.ts).
 */
async function renderPostCard(page: Page, base: string, post: PostHead, out: string) {
  const day = POST_DATE.get(post.path) ?? TODAY;
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString(post.locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family:'Space Grotesk'; src:url('${base}/fonts/space-grotesk.woff2') format('woff2'); font-weight:700; }
    @font-face { font-family:'IBM Plex Sans'; src:url('${base}/fonts/ibm-plex-sans.woff2') format('woff2'); font-weight:400; }
    @font-face { font-family:'IBM Plex Mono'; src:url('${base}/fonts/ibm-plex-mono-500.woff2') format('woff2'); font-weight:500; }
    * { margin:0; padding:0; box-sizing:border-box; }
    body { width:1200px; height:630px; background:#0c1620; color:#f4f7fa; font-family:'IBM Plex Sans',sans-serif; overflow:hidden; }
    .card { width:1200px; height:630px; padding:72px 80px; display:flex; flex-direction:column; }
    .eyebrow { display:flex; align-items:center; gap:16px; font-family:'IBM Plex Mono',monospace; font-size:20px; letter-spacing:.17em; text-transform:uppercase; color:#e5482a; }
    .rule { width:52px; height:3px; background:#e5482a; }
    h1 { font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:60px; line-height:1.08; letter-spacing:-.03em; margin-top:30px; max-width:1000px;
         display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; }
    .foot { margin-top:auto; display:flex; align-items:center; gap:22px; font-family:'IBM Plex Mono',monospace; font-size:20px; letter-spacing:.11em; color:#8fa3b3; text-transform:uppercase; }
    .logo { width:38px; height:38px; border-radius:5px; background:#e5482a; color:#fff; font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:24px; display:grid; place-items:center; }
    .name { font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:29px; color:#f4f7fa; letter-spacing:-.015em; text-transform:none; }
    .dot { color:#e5482a; }
  </style><div class="card">
    <p class="eyebrow"><span class="rule"></span>Blog</p>
    <h1>${esc(post.title)}</h1>
    <div class="foot"><span class="logo">S</span><span class="name">Stabileo</span><span class="dot">&middot;</span><span>${esc(date)}</span><span class="dot">&middot;</span><span>stabileo.com</span></div>
  </div>`;
  // Establish the font origin once per worker. setContent keeps the document URL.
  if (page.url() === 'about:blank') await page.goto(`${base}/en/`, { waitUntil: 'domcontentloaded' });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await mkdir(dirname(out), { recursive: true });
  await page.screenshot({ path: out });
}

/**
 * The script the bare root carries, to hand a reader on to their language.
 *
 * Built by `scripts/root-handoff.ts`, which is where the reasoning and the
 * tests for it live. The LIST comes from `LOCALES` above, which is the application's own.
 */
const ROOT_REDIRECT = rootHandoffScript(LOCALES, DEFAULT_LOCALE);

async function newCapturePage(browser: Browser, stars: number | null) {
  // The static HTML is the site's dark default; a light capture would bake the light theme-color into every page.
  const page = await newPrerenderPage(() => browser.newPage({ reducedMotion: 'reduce', colorScheme: 'dark' }));
  await serveStarCount(page, stars);
  // Read the current route on every navigation: reused pages must not accumulate
  // locale-specific init scripts or inherit the previous route's preferences.
  await page.addInitScript(() => {
    // Capture only the visited route's dependencies, never idle/hover prefetches.
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    (window as { __prerenderCapture?: boolean }).__prerenderCapture = true;
    try {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('stabileo-lang', location.pathname.split('/')[1]);
      localStorage.setItem('stabileo-lang-manual', '1');
    } catch {
      /* private mode */
    }
  });
  return page;
}

const liveBenchmarkReady = new Map<string, { selector: string; hasText?: RegExp }>([
  ['/research/benchmarks/mattiasson-elastica', {
    selector: '[data-testid="mattiasson-summary"]', hasText: /\d+\/\d+$/,
  }],
  ['/research/benchmarks/shell-obstacle-course', {
    selector: '[data-testid="shell-summary"]', hasText: /: \d+\/\d+$/,
  }],
  ['/research/benchmarks/macneal-harder-1985', {
    selector: '.benchmark-pane :is([data-testid="summary-frame"], p[role="alert"])',
  }],
  ['/research/benchmarks/plastic-collapse', {
    selector: '#portal:has(.controls > button:first-child:enabled) [data-testid="source"]',
  }],
]);

// Blog articles and standing pages render with the route chunk. Wait for
// tracked script/fetch/xhr requests to drain and the resulting paint to flush,
// without waiting on embedded media.
async function openArticle(page: Page, url: string) {
  const pending = new Set<Request>();
  let wake: (() => void) | undefined;
  function start(request: Request) {
    if (['script', 'fetch', 'xhr'].includes(request.resourceType())) pending.add(request);
  }
  function finish(request: Request) {
    if (!pending.delete(request)) return;
    if (pending.size === 0 && wake) {
      const resolve = wake;
      wake = undefined;
      resolve();
    }
  }
  function waitForTrackedDrain(deadline: number): Promise<void> {
    if (pending.size === 0) return Promise.resolve();
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return Promise.reject(new Error(`Timed out waiting for ${pending.size} article requests on ${url}`));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        wake = undefined;
        reject(new Error(`Timed out waiting for ${pending.size} article requests on ${url}`));
      }, remaining);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
  page.on('request', start);
  page.on('requestfinished', finish);
  page.on('requestfailed', finish);
  try {
    const deadline = Date.now() + PRERENDER_NAVIGATION_TIMEOUT_MS;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await waitForRenderedApp(page);
    while (true) {
      await waitForTrackedDrain(deadline);
      await page.evaluate(() => new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }));
      if (pending.size === 0) break;
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for ${pending.size} article requests on ${url}`);
      }
    }
  } finally {
    page.off('request', start);
    page.off('requestfinished', finish);
    page.off('requestfailed', finish);
  }
}

async function capture(page: Page, base: string, locale: Locale, path: string) {
  // Visited in the same slashed form the site publishes, so the capture
  // happens on the address a reader actually lands on.
  const href = path === '/' ? `/${locale}/` : `/${locale}${path}/`;
  if (path === '/blog' || path.startsWith('/blog/') || (isStandingPagePath(path) && path !== '/changelog')) {
    await openArticle(page, base + href);
  } else {
    await page.goto(base + href, { waitUntil: 'networkidle' });
  }
  const benchmark = liveBenchmarkReady.get(path);
  if (benchmark) {
    await page.locator(`#app ${benchmark.selector}`).filter({ hasText: benchmark.hasText })
      .waitFor({ state: 'attached', timeout: PRERENDER_NAVIGATION_TIMEOUT_MS });
  }
  const tool = findTool(path);
  if (tool?.kind === 'calculator' || tool?.kind === 'batch') await page.waitForSelector('head script[data-prerendered-result]', { state: 'attached', timeout: 60_000 });
  // Network idle is not rendered: a page whose next chunk is requested only after a long main-thread task looks idle in between.
  await waitForRenderedApp(page);
  const { head, body } = await page.evaluate(() => {
    const listed = new Set([...document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>('link[rel=modulepreload], script[src]')]
      .map((e) => new URL(e instanceof HTMLLinkElement ? e.href : e.src).pathname));
    const loaded = new Set<string>();
    for (const entry of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
      const path = new URL(entry.name).pathname;
      if (entry.initiatorType === 'script' && /^\/assets\/[^/]+\.js$/.test(path) && !listed.has(path)) loaded.add(path);
    }
    for (const path of [...loaded].sort()) {
      const link = document.createElement('link');
      link.rel = 'modulepreload';
      link.setAttribute('as', 'script');
      link.crossOrigin = '';
      link.href = path;
      document.head.appendChild(link);
    }
    for (const canvas of document.querySelectorAll('#app canvas[data-engine]')) {
      for (const name of canvas.getAttributeNames()) {
        if (name.startsWith('data-') && name !== 'data-engine') canvas.removeAttribute(name);
      }
    }
    // A control's current value is a property, which innerHTML drops: without these the copy shows every slider at its midpoint.
    for (const input of document.querySelectorAll<HTMLInputElement>('#app input')) {
      if (input.type === 'checkbox' || input.type === 'radio') input.toggleAttribute('checked', input.checked);
      else if (input.type !== 'password' && input.type !== 'file') input.setAttribute('value', input.value);
    }
    for (const select of document.querySelectorAll<HTMLSelectElement>('#app select')) for (const option of select.options) option.toggleAttribute('selected', option.selected);
    for (const area of document.querySelectorAll<HTMLTextAreaElement>('#app textarea')) area.textContent = area.value;
    for (const control of document.querySelectorAll('#app form, #app input, #app select, #app textarea')) control.setAttribute('inert', '');
    return { head: document.head.innerHTML, body: document.querySelector('#app')?.innerHTML ?? '' };
  });
  const lang = await page.evaluate(() => document.documentElement.lang);
  return { head, body, lang, href };
}

/**
 * Assemble the file. `#app` stays empty for the application to mount into;
 * the captured markup sits beside it, to be removed on mount.
 */
function page(head: string, body: string, lang: string, extraScript = '') {
  /*
   * No script tag is added here. Vite puts its module script in the <head>,
   * so the captured head already carries it — an earlier version emitted a
   * second one in the body and every prerendered page declared the same
   * 7 MB bundle twice. Modules are fetched once regardless, so nothing was
   * slower; the HTML was simply lying, and a reader of it would have
   * concluded the site downloads its application twice.
   */
  if (!/<script type="module"[^>]*src=/.test(head)) {
    throw new Error('prerender: the captured head has no module script — the page would never boot');
  }
  return `<!doctype html>
<html lang="${lang}">
<head>
${head.trim()}
${extraScript ? `<script>${extraScript}</script>` : ''}
</head>
<body>
<div id="prerender">${body}</div>
<div id="app"></div>
</body>
</html>
`;
}

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    // Names the directory it actually looked in: with PRERENDER_OUT set that is
    // not `dist/`, and a message that says otherwise sends the reader hunting
    // through a tree this run never touched.
    throw new Error(`prerender: ${join(DIST, 'index.html')} is missing — run the build first`);
  }
  /*
   * Port 0 asks the OS for a free one. A fixed port made the build fail with
   * `EADDRINUSE` whenever anything else happened to be listening — including
   * the throwaway server used to check this very output — which is a confusing
   * way for a build to break and has nothing to do with the build.
   */
  const concurrency = prerenderConcurrency();
  const { server, port } = await serveDist(0);
  const stop = () => new Promise<void>((done) => server.close(() => done()));
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  const stars = await buildStarCount();
  const only = process.env.PRERENDER_ONLY?.split(',');
  const paths = (await publicPaths()).filter((path) => !only || only.includes(path));
  if (only && paths.length !== only.length) throw new Error(`PRERENDER_ONLY names a path the site does not publish: ${only.filter((path) => !paths.includes(path)).join(', ')}`);
  const written: string[] = [];
  const posts: PostHead[] = [];

  try {
    const routes = LOCALES.flatMap(locale => paths.filter(path => writtenIn(path).includes(locale)).map(path => ({
      locale, path, href: path === '/' ? `/${locale}/` : `/${locale}${path}/`,
    })));
    const captures = await routePool(routes, concurrency,
      () => newCapturePage(browser, stars), p => p.close(),
      async (p, { locale, path }) => {
        const result = await capture(p, base, locale, path);
        const { head, body, lang, href } = result;
        const problem = captureProblem(result, locale);
        if (problem) throw new Error(`prerender: ${href} ${problem}`);
        const out = join(DIST, href.slice(1), 'index.html');
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, page(path === '/paper' ? head + paperStructuredData(ORIGIN, locale) : withResearchCard(head, path, DIST), body, lang));
        return { head, href };
      });
    // Pool results retain the original route order, including feed date ties.
    // The sitemap below likewise uses paths/locales, never completion order.
    for (const [index, { head, href }] of captures.entries()) {
      const { locale, path } = routes[index];
      written.push(href);
      if (path === '/blog') {
        const lead = headMeta(head, 'name', 'description');
        if (lead) BLOG_LEAD.set(locale, decodeEntities(lead));
      }
      if (path.startsWith('/blog/')) {
        const title = headMeta(head, 'property', 'og:title')?.replace(/ — Stabileo$/, '');
        const description = headMeta(head, 'name', 'description');
        if (!title || !description) throw new Error(`prerender: ${href} has no og:title or description to put in its feed entry`);
        posts.push({ path, locale, title: decodeEntities(title), description: decodeEntities(description) });
      }
    }

    // The root: the default language's content — the x-default — plus the
    // handoff script that sends everyone else on.
    const [{ head, body, lang }] = await routePool(
      [{ href: '/', locale: DEFAULT_LOCALE, path: '/' }], 1,
      () => newCapturePage(browser, stars), p => p.close(),
      async (p) => {
        const result = await capture(p, base, DEFAULT_LOCALE, '/');
        const problem = captureProblem(result, DEFAULT_LOCALE);
        if (problem) throw new Error(`prerender: / ${problem}`);
        return result;
      },
    );
    await writeFile(join(DIST, 'index.html'), page(head, body, lang, ROOT_REDIRECT));
    written.push('/');

    await writeFile(
      join(DIST, 'sitemap.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
        LOCALES.flatMap((locale) =>
          paths.filter((path) => writtenIn(path).includes(locale) && !UNLISTED_PATHS.has(path)).map((path) => {
            // Trailing slash, matching the canonical the page declares — see
            // publicHref in src/lib/i18n/public-routes.ts. Without it every
            // entry in this file was a URL that answers 301.
            const loc = `${ORIGIN}/${locale}${path === '/' ? '' : path}/`;
            const alts = writtenIn(path).map(
              (l) =>
                `    <xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}/${l}${path === '/' ? '' : path}/"/>`,
            ).join('\n');
            // x-default follows the page, exactly as it does in the pages'
            // own <head> — see alternateUrls() in src/lib/i18n/public-routes.ts.
            // This was `${ORIGIN}/${DEFAULT_LOCALE}` for every entry, which
            // pointed the default of every URL in the file at the English home
            // page instead of at the page declaring it.
            const xDefault = `${ORIGIN}/${DEFAULT_LOCALE}${path === '/' ? '' : path}/`;
            const lastmod = POST_LASTMOD.get(path) ?? (isResearchRoute(path) ? undefined : TODAY);
            return `  <url>\n    <loc>${loc}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ''}${alts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${xDefault}"/>\n  </url>`;
          }),
        ).join('\n') +
        `\n</urlset>\n`,
    );

    for (const locale of LOCALES) {
      await mkdir(join(DIST, locale, 'blog'), { recursive: true });
      await writeFile(join(DIST, locale, 'blog', 'feed.xml'), feedXml(locale, posts));
    }
    const cards = posts.map(post => ({ post, href: `og/${post.path.slice(1)}.${post.locale}.png` }));
    await routePool(cards, concurrency,
      () => newPrerenderPage(() => browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })),
      p => p.close(),
      (p, { post, href }) => renderPostCard(p, base, post, join(DIST, href)),
    );

    /*
     * The editor is not content and must not be indexed: its routes 404 for a
     * crawler anyway, and a rule saying so is cheaper than explaining later.
     *
     * `/demo` is deliberately NOT disallowed. It is being retired by the
     * tutorials workstream and is expected back as the entry point someone can
     * use without an account — which is a page we would want indexed. A stale
     * Disallow is the kind of line nobody remembers to delete, and it would
     * quietly keep that page out of search for as long as it survived.
     */
    await writeFile(
      join(DIST, 'robots.txt'),
      `User-agent: *\nAllow: /\nDisallow: /app/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    );

    for (const locale of LOCALES) {
      for (const from of movedPages(buildPublicFeatures())) {
        const out = join(DIST, locale, from.slice(1), 'index.html');
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, redirectPage(ORIGIN, locale, from, buildPublicFeatures()));
      }
    }

    await writeFile(join(DIST, '404.html'), notFoundPage(DEFAULT_LOCALE, LOCALES));
    for (const locale of LOCALES) {
      await writeFile(join(DIST, locale, '404.html'), notFoundPage(locale, LOCALES));
    }

    console.log(`✅ prerendered ${written.length} pages`);
    for (const href of written) console.log(`   · ${href}`);
    console.log(`   · /sitemap.xml, /robots.txt, ${LOCALES.length} feeds, ${posts.length} post cards, ${LOCALES.length + 1} 404 pages, ${LOCALES.length * movedPages(buildPublicFeatures()).length} moved-page redirects`);
  } finally {
    await browser.close();
    await stop();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
