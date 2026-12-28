/** Build and measure each route's dependency footprint. Run from web/ with one of:
 * --baseline <file> --update   write the measurement as a baseline;
 * --baseline <file>            report growth against it (blocks only research isolation, RESEARCH_ISOLATION);
 * --ceiling <file> [--report <file>]  fail when a route is over its absolute ceiling.
 * Landing: entry's static closure plus the landing page's. /app/*: that closure plus App's static and lazy product
 * dependencies. Modes share an entry, so receive the same conservative byte budget.
 * /en/research/ and /en/tools/: the landing's closure plus the page loader's static closure and
 * its page chunk; per-page details (load-detail) are excluded, so every paper's code stays out.
 * Every route counts the largest per-language public dictionary chunk, which it loads lazily: a reader loads one.
 */
import { italianCopyBytes, publicLoaderBytes } from './italian-route-bytes.mjs';
import { build } from 'vite';
import { routeEngineStub, routeMeterDefines } from './build-route-artifact.mjs';
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { comparePartitions, growthTable, italianAppFiles, isBlogPostsChunk, largestPublicChunk, isLazyRouteBoundary, overCeilings, routeChunkFiles } from './research-route-budget.mjs';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const baselinePath = arg('--baseline');
const ceilingPath = arg('--ceiling');
if (!baselinePath === !ceilingPath) throw new Error('give exactly one of --baseline <file> or --ceiling <file>');
const outDir = mkdtempSync(join(tmpdir(), 'research-route-size-'));
process.env.GITHUB_SHA = '000000000000';
delete process.env.VITE_E2E;
delete process.env.VITE_APP_TYPE;
const featureSwitches = {};
const lazyPublicLocales = [];
const researchChunks = new Set();
const toolsChunks = new Set();
const blogPostsChunks = new Set();
const publicLocaleChunks = new Map();
const localeLoaders = new Map();
const appDictionaryChunks = new Set();
const italianByFile = new Map();
try {
  // A deterministic engine stub makes this gate independent of locally built WASM. It measures
  // web dependency isolation, not the engine binary, which has its own build/validation gates.
  await build({
    plugins: [{ ...routeEngineStub, configResolved(config) {
      const define = routeMeterDefines(config.define);
      for (const feature of ['research', 'tools']) {
        featureSwitches[feature] = JSON.parse(define[`__PUBLIC_FEATURES__.${feature}`]);
      }
      lazyPublicLocales.push(...JSON.parse(define['import.meta.env.STABILEO_OAUTH_LOCALES']).split(',').filter(locale => locale !== 'en'));
    }, generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && baselinePath) {
          italianByFile.set(output.fileName, italianCopyBytes(output.code, output.modules, code => this.parse(code)));
        }
        if (output.type === 'chunk' && isBlogPostsChunk(Object.keys(output.modules))) blogPostsChunks.add(output.fileName);
        if (output.type === 'chunk' && Object.keys(output.modules).some((id) => id.includes('/components/tools/') || id.includes('/components/examples/') || id.includes('/components/diagram-game/') || id.includes('/components/games/'))) toolsChunks.add(output.fileName);
        if (output.type === 'chunk') {
          const locales = Object.keys(output.modules).filter(id => id.startsWith('\0virtual:public-i18n/'));
          if (Object.keys(output.modules).some(id => id === '\0virtual:app-i18n/it' || id.endsWith('/lib/i18n/locales/browser/it.ts'))) {
            appDictionaryChunks.add(output.fileName);
          }
          if (locales.length === 1 && Object.keys(output.modules).length === 1) {
            localeLoaders.set(output.fileName, publicLoaderBytes(output.code, code => this.parse(code)));
          }
          if (locales.length) publicLocaleChunks.set(output.fileName, locales.map(id => id.split('/').at(-1)).sort().join('+'));
        }
        if (output.type === 'chunk' && Object.keys(output.modules).some((id) => id.includes('/components/research/') || /\/research\/.*\.json$/.test(id))) {
          researchChunks.add(output.fileName);
        }
      }
    } }],
    build: { outDir, emptyOutDir: true, manifest: true }, logLevel: 'error',
  });
  const manifest = JSON.parse(readFileSync(join(outDir, '.vite/manifest.json'), 'utf8'));
  const appEntry = Object.keys(manifest).find((key) => manifest[key].name === 'App');
  if (!appEntry) throw new Error('missing App entry');
  const lazyItalian = italianAppFiles(manifest, appDictionaryChunks);
  function footprint(app, feature = null, detail = null) {
    const loader = Object.keys(manifest).find(key => manifest[key].name === 'load-app');
    const roots = [['index.html', false]];
    if (!feature && manifest['src/components/LandingPage.svelte']) roots.push(['src/components/LandingPage.svelte', false]);
    if (app) roots.push([appEntry, true], ...(loader ? [[loader, true]] : []));
    const files = routeChunkFiles(manifest, roots, (key, chunk) => {
      if (toolsChunks.has(chunk.file)) throw new Error(`product statically imports tools, examples or the diagram game: ${key}`);
      if (researchChunks.has(chunk.file)) throw new Error(`product statically imports research: ${key}`);
    }, (key) => isLazyRouteBoundary(key) || blogPostsChunks.has(manifest[key]?.file));
    if (feature) {
      const pageLoader = `src/components/${feature}/load-page.ts`;
      if (!manifest[pageLoader]) throw new Error(`missing manifest entry ${pageLoader}`);
      const featureRoots = [pageLoader, ...(manifest[pageLoader].dynamicImports ?? []).filter((dep) => !/load-(?:main-)?detail\.ts$/.test(dep))];
      if (detail) {
        const name = detail.replace(/\.svelte$/, '');
        const key = manifest[`src/components/${feature}/${detail}`] ? `src/components/${feature}/${detail}` : Object.keys(manifest).find((k) => manifest[k].name === name && manifest[k].src === undefined);
        if (!key) throw new Error(`missing manifest entry for ${detail}`);
        featureRoots.push(key);
      }
      for (const file of routeChunkFiles(manifest, featureRoots.map((key) => [key, false]))) files.add(file);
    }
    // Public fonts/images and emitted workers referenced by the selected bundles also count.
    // Iterating a Set visits newly added assets, so CSS reached through HTML is covered too.
    for (const file of files) {
      if (!/\.(?:js|css|html)$/.test(file)) continue;
      for (const match of readFileSync(join(outDir, file), 'utf8').matchAll(/["'(](\/[^"'()\s]+)["')]/g)) {
        const relative = match[1].slice(1).split('?')[0];
        if (!relative.includes('..') && existsSync(join(outDir, relative)) && statSync(join(outDir, relative)).isFile()) files.add(relative);
      }
    }
    const size = (file) => statSync(join(outDir, file)).size;
    const rest = [...files].filter((file) => !publicLocaleChunks.has(file));
    const italianBytes = file => italianByFile.get(file) ?? 0;
    const largest = largestPublicChunk(publicLocaleChunks, lazyPublicLocales, size, italianBytes);
    return {
      total: rest.reduce((sum, file) => sum + size(file), largest.total),
      italian: rest.reduce((sum, file) => sum + (app && !lazyItalian.has(file) ? 0 : italianBytes(file)), largest.total - largest.other),
    };
  }
  const landing = footprint(false), app = footprint(true);
  const footprints = { '/en/': landing, '/es/': landing, '/pt/': landing,
    '/app/basic': app, '/app/education': app, '/app/pro': app };
  const featureRoutes = {
    research: { '/en/research/': { published: null, expanded: null } },
    tools: {
      '/en/tools/': { published: null, expanded: null },
      '/en/tools/simply-supported-beam/': { published: 'ToolViewer.svelte', expanded: 'studio/span/SpanStudio.svelte' },
      '/en/tools/continuous-beam/': { published: 'MainBatchTool.svelte', expanded: 'studio/beam/BeamStudio.svelte' },
      '/en/tools/beam-frame/': { expanded: 'ModelTool.svelte' },
      '/en/tools/mohr-2d/': { expanded: 'MohrTool.svelte' },
    },
  };
  for (const [feature, routes] of Object.entries(featureRoutes)) {
    const expanded = featureSwitches[feature];
    for (const [route, details] of Object.entries(routes)) {
      const detail = expanded ? details.expanded : details.published;
      if (detail === undefined) console.log(`${route}: skipped (${feature}=false)`);
      else footprints[route] = footprint(false, feature, detail);
    }
  }
  const measured = Object.fromEntries(Object.entries(footprints).map(([route, value]) => [route, value.total]));
  const italian = Object.fromEntries(Object.entries(footprints).map(([route, value]) => [route, value.italian]));
  const publicLocales = Object.fromEntries([...publicLocaleChunks].map(([file, locale]) =>
    [locale, { total: statSync(join(outDir, file)).size, italian: italianByFile.get(file) ?? 0, loaderBytes: locale.includes('it') ? (localeLoaders.get(file) ?? 0) : 0 }]));
  const snapshot = { routes: measured, italian, publicLocales };
  for (const [route, bytes] of Object.entries(measured)) console.log(`${route}: ${bytes} bytes`);
  if (ceilingPath) {
    const over = overCeilings(measured, JSON.parse(readFileSync(ceilingPath, 'utf8')).routes);
    const report = arg('--report');
    if (report) {
      writeFileSync(report, over.length
        ? ['| Route | bytes | ceiling |', '|---|---:|---:|', ...over.map((r) => `| ${r.route} | ${r.bytes} | ${r.ceiling} |`)].join('\n') + '\n'
        : '');
    }
    for (const r of over) console.log(`${r.route} is over its ceiling: ${r.bytes} > ${r.ceiling} bytes`);
    if (over.length) process.exitCode = 1;
  } else if (process.argv.includes('--update')) {
    writeFileSync(baselinePath, JSON.stringify(snapshot, null, 2) + '\n');
    console.log(`Updated ${baselinePath}.`);
  } else {
    const base = JSON.parse(readFileSync(baselinePath, 'utf8'));
    const rows = comparePartitions(base, snapshot);
    const table = growthTable(rows);
    console.log(table);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Route size against main\n\n${table}\n`);
    for (const r of rows) if (r.growth > 0) console.log(`::notice title=Route size::${r.route} grew by ${r.growth} bytes against main`);
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
