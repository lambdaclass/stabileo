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
import { dictionaryLocale, localeBytes, measuredLocales, measureRouteFiles } from './route-locale-bytes.mjs';
import { artifactFile, exportRouteBuild, regularOutputFile, replayRouteBuild } from './route-build-artifact.mjs';
import { routeEngineStub } from './build-route-artifact.mjs';
import { checkAppLocaleStartup } from './app-locale-startup.mjs';
import { parseAst } from 'rollup/parseAst';
import { isLoaderSelector, moduleAccessor, selectorStartupSelections } from './public-locale-selection.mjs';
import { build as viteBuild } from 'vite';
import { pathToFileURL } from 'node:url';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exclusiveAppFiles, growthTable, isBlogPostsChunk, isLazyRouteBoundary, overCeilings, reviewRouteBaseline, routeChunkFiles, routeGrowth } from './research-route-budget.mjs';

function dictionaryAlternatives(code) {
  const module = parseAst(code);
  const declaration = module.body.find(statement => statement.type === 'ExportNamedDeclaration'
    && statement.declaration?.declarations?.some(binding => binding.id.name === 'loaders'));
  const table = declaration?.declaration.declarations.find(binding => binding.id.name === 'loaders')?.init;
  if (table?.type !== 'ObjectExpression' || publicLoaderUses(module, 'loaders') !== 1) return new Set();
  const imports = new Set();
  for (const field of table.properties) {
    const locale = field.key?.name ?? field.key?.value;
    const loader = field.value;
    const call = loader?.body;
    const dynamic = call?.callee?.object;
    if (field.type !== 'Property' || field.computed || loader?.type !== 'ArrowFunctionExpression' || loader.params.length
      || call?.type !== 'CallExpression' || call.callee.computed || call.callee.property?.name !== 'then' || call.arguments.length !== 1
      || call.arguments[0].name !== 'unpackPublicDictionary' || dynamic?.type !== 'ImportExpression'
      || dynamic.source.value !== 'virtual:public-i18n/' + locale) return new Set();
    imports.add(dynamic.source.value);
  }
  const outsideTable = code.slice(0, table.start) + code.slice(table.end);
  if (outsideTable.includes('virtual:public-i18n/')) return new Set();
  return imports;
}

function publicLoaderUses(node, name) {
  if (!node?.type || node.type === 'ImportDeclaration') return 0;
  if (node.type === 'Identifier') return Number(node.name === name);
  let uses = 0;
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) uses += publicLoaderUses(item, name);
    } else if (child?.type) {
      uses += publicLoaderUses(child, name);
    }
  }
  return uses;
}

function selectsOnce(statement, table) {
  if (statement.type !== 'ExpressionStatement') return false;
  const call = statement.expression;
  return call.type === 'CallExpression' && call.callee.type === 'MemberExpression'
    && call.callee.computed && call.callee.object.name === table;
}

function publicLoaderSelectorCount(module, onSelector) {
  const imports = module.body.filter(statement => statement.source?.value === 'virtual:public-i18n');
  if (!imports.length || imports.some(statement => statement.type === 'ExportAllDeclaration' || (statement.type === 'ExportNamedDeclaration'
    && statement.specifiers.some(specifier => specifier.local.name === 'loaders')))) return Infinity;
  const bindings = imports.filter(statement => statement.type === 'ImportDeclaration')
    .flatMap(statement => statement.specifiers.filter(specifier => specifier.type === 'ImportNamespaceSpecifier' || specifier.imported?.name === 'loaders'));
  if (!bindings.length) return 0;
  if (bindings.length !== 1 || bindings[0].type !== 'ImportSpecifier') return Infinity;
  const name = bindings[0].local.name;
  if (publicLoaderUses(module, name) !== 1) return Infinity;
  if (module.body.some(statement => selectsOnce(statement, name))) return 1;
  const selector = module.body.map(statement => statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement)
    .find(declaration => declaration?.type === 'FunctionDeclaration' && isLoaderSelector(module, declaration.id.name, name));
  if (!selector) return Infinity;
  onSelector(selector.id.name);
  return 0;
}


export async function checkRouteSize({ build = viteBuild, files = fs, process = globalThis.process, log = console.log } = {}) {
  const { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, statSync, lstatSync } = files;
  const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const baselinePath = arg('--baseline');
  const ceilingPath = arg('--ceiling');
  const capture = arg('--export-artifact');
  const replay = arg('--from-artifact');
  if (!capture && !baselinePath === !ceilingPath) throw new Error('give exactly one of --baseline <file> or --ceiling <file>');
  const artifact = replay || capture;
  const outDir = artifact ? artifactFile(artifact, 'dist', true) : mkdtempSync(join(tmpdir(), 'research-route-size-'));
  const outputFile = file => replay ? artifactFile(replay, 'dist/' + file) : join(outDir, file);
  process.env.GITHUB_SHA = '000000000000';
  delete process.env.VITE_E2E;
  delete process.env.VITE_APP_TYPE;
  const featureSwitches = {};
  const researchChunks = new Set();
  const toolsChunks = new Set();
  const blogPostsChunks = new Set();
  const publicLocaleChunks = new Map();
  const dictionaryImporters = new Map();
  const dictionaryNames = new Map();
  const appDictionaryFiles = new Map();
  let publicSelectors = 0;
  const selectorFunctions = [];
  let alternatives = new Set();
  const chunkLocaleBytes = new Map();
  const localized = {};
  try {
    function generateBundle(_options, bundle) {
      const moduleChunks = new Map(Object.values(bundle).flatMap(output =>
        Object.keys(output.modules ?? {}).map(id => [id, output.fileName])));
      const staticImports = new Set(Object.values(bundle).flatMap(output => output.imports ?? []));
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && baselinePath) {
          const ids = Object.keys(output.modules);
          const rendered = Object.fromEntries(ids.filter(dictionaryLocale).map(id => [id, output.modules[id].code]));
          chunkLocaleBytes.set(output.fileName, localeBytes(output.code, ids, rendered));
          const owners = ids.filter(id => !id.includes('virtual:public-i18n/')).map(dictionaryLocale).filter(Boolean);
          if (owners.length) appDictionaryFiles.set(output.fileName, new Set(owners));
        }
        if (output.type === 'chunk' && isBlogPostsChunk(Object.keys(output.modules))) blogPostsChunks.add(output.fileName);
        if (output.type === 'chunk' && Object.keys(output.modules).some((id) => id.includes('/components/tools/') || id.includes('/components/examples/') || id.includes('/components/diagram-game/') || id.includes('/components/games/'))) toolsChunks.add(output.fileName);
        if (output.type === 'chunk') {
          const locales = Object.keys(output.modules).filter(id => id.startsWith('\0virtual:public-i18n/'));
          if (locales.length) {
            if (Object.keys(output.modules).length !== 1 || !output.isDynamicEntry || output.isEntry ||
                output.facadeModuleId !== locales[0] || staticImports.has(output.fileName) ||
                output.imports.length || output.dynamicImports.length) {
              throw new Error(`Expected a dedicated lazy public dictionary for ${locales.join(', ')}`);
            }
            const id = locales[0];
            dictionaryNames.set(output.fileName, id.split('/').at(-1));
            const importers = this.getModuleInfo(id).dynamicImporters;
            dictionaryImporters.set(output.fileName, new Set(importers.map(importer => {
              const file = moduleChunks.get(importer);
              if (!file) throw new Error('Missing public dictionary importer ' + importer);
              return file;
            })));
            if (publicSelectors === 1 && alternatives.has(id.slice(1)) && importers.length === 1 && importers[0] === '\0virtual:public-i18n') {
              publicLocaleChunks.set(output.fileName, id.split('/').at(-1));
            }
          }
        }
        if (output.type === 'chunk' && Object.keys(output.modules).some((id) => id.includes('/components/research/') || /\/research\/.*\.json$/.test(id))) {
          researchChunks.add(output.fileName);
        }
      }
    }
    // A deterministic engine stub makes this gate independent of locally built WASM. It measures
    // web dependency isolation, not the engine binary, which has its own build/validation gates.
    const config = {
      plugins: [{ ...routeEngineStub, configResolved(config) {
        for (const feature of ['research', 'tools']) {
          featureSwitches[feature] = JSON.parse(config.define[`__PUBLIC_FEATURES__.${feature}`]);
        }
      }, transform(code, id) {
        if (id === '\0virtual:public-i18n') alternatives = dictionaryAlternatives(code);
        return routeEngineStub.transform(code, id);
      }, moduleParsed(info) {
        if (info.dynamicallyImportedIds.includes('\0virtual:public-i18n')) publicSelectors = Infinity;
        if (info.importedIds.includes('\0virtual:public-i18n')) {
          publicSelectors += publicLoaderSelectorCount(info.ast, name => selectorFunctions.push([info.id, name]));
        }
      }, buildEnd(error, moduleInfo = moduleAccessor(id => this.getModuleInfo(id))) {
        if (error) return;
        const loaderLocales = new Set([...alternatives].map(id => id.split('/').at(-1)));
        for (const [id, name] of selectorFunctions) publicSelectors += Math.max(1, selectorStartupSelections(id, name, moduleInfo, loaderLocales,
          site => log(`public dictionaries charged as additive: cannot trace the locale selected by ${site}`)));
      }, generateBundle }],
      build: { outDir, emptyOutDir: true, manifest: true }, logLevel: 'error',
    };
    if (capture) {
      await exportRouteBuild(build, config, capture);
      return;
    }
    if (replay) replayRouteBuild(config, replay);
    else await build(config);
    const manifest = JSON.parse(readFileSync(outputFile('.vite/manifest.json'), 'utf8'));
    const appEntry = Object.keys(manifest).find((key) => manifest[key].name === 'App');
    if (!appEntry) throw new Error('missing App entry');
    if (baselinePath) await checkAppLocaleStartup(outDir, manifest);
    const appBytes = new Map(chunkLocaleBytes);
    for (const locale of measuredLocales) {
      const exclusive = exclusiveAppFiles(manifest, locale);
      for (const [file, owners] of appDictionaryFiles) {
        if (owners.has(locale) && !exclusive.has(file)) appBytes.set(file, { ...appBytes.get(file), [locale]: 0 });
      }
    }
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
      const explicitDependencies = new Set();
      for (const file of files) {
        if (!/\.(?:js|css|html)$/.test(file)) continue;
        const source = readFileSync(outputFile(file), 'utf8');
        if (file.endsWith('.html')) {
          for (const tag of source.matchAll(/<(?:link|script)\b[^>]*>/gi)) {
            const url = tag[0].match(/\s(?:href|src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
            if (url) explicitDependencies.add(new URL(url[1] ?? url[2] ?? url[3], 'https://route.invalid/' + file).pathname.slice(1));
          }
        }
        for (const match of source.matchAll(/["'(](\/[^"'()\s]+)["')]/g)) {
          const relative = match[1].slice(1).split('?')[0];
          if (!relative.includes('..') && regularOutputFile(outDir, relative, lstatSync)) {
            files.add(relative);
            explicitDependencies.add(relative);
          }
        }
      }
      const alternatives = new Map();
      const additive = [];
      for (const [file, importers] of dictionaryImporters) {
        if (!explicitDependencies.has(file) && !files.has(file) && ![...importers].some(importer => files.has(importer))) continue;
        if (publicLocaleChunks.has(file) && !explicitDependencies.has(file)) alternatives.set(file, publicLocaleChunks.get(file));
        else {
          files.add(file);
          additive.push(file);
        }
      }
      const size = (file) => statSync(outputFile(file)).size;
      const measured = measureRouteFiles(files, alternatives, size, app ? appBytes : chunkLocaleBytes);
      measured.localeSizes.additiveLocales = additive.map(file => dictionaryNames.get(file));
      for (const file of additive) {
        for (const [locale, bytes] of Object.entries(chunkLocaleBytes.get(file) ?? {})) {
          measured.localeSizes.publicPayload[locale] = Math.max(measured.localeSizes.publicPayload[locale], bytes);
        }
      }
      return measured;
    }
    const landing = footprint(false), app = footprint(true);
    const footprints = { '/en/': landing, '/es/': landing, '/pt/': landing,
      '/app/basic': app, '/app/education': app, '/app/pro': app };
    const featureRoutes = {
      research: { '/en/research/': { published: null, expanded: null } },
      tools: {
        '/en/tools/': { published: null, expanded: null },
        '/en/tools/simply-supported-beam/': { published: 'ToolViewer.svelte', expanded: 'CalculatorTool.svelte' },
        '/en/tools/continuous-beam/': { published: 'MainBatchTool.svelte', expanded: 'BatchTool.svelte' },
        '/en/tools/beam-frame/': { expanded: 'ModelTool.svelte' },
        '/en/tools/mohr-2d/': { expanded: 'MohrTool.svelte' },
      },
    };
    for (const [feature, routes] of Object.entries(featureRoutes)) {
      const expanded = featureSwitches[feature];
      for (const [route, details] of Object.entries(routes)) {
        const detail = expanded ? details.expanded : details.published;
        if (detail === undefined) log(`${route}: skipped (${feature}=false)`);
        else footprints[route] = footprint(false, feature, detail);
      }
    }
    const measured = Object.fromEntries(Object.entries(footprints).map(([route, data]) => [route, data.bytes]));
    for (const [route, data] of Object.entries(footprints)) localized[route] = data.localeSizes;
    for (const [route, bytes] of Object.entries(measured)) log(`${route}: ${bytes} bytes`);
    if (ceilingPath) {
      const over = overCeilings(measured, JSON.parse(readFileSync(ceilingPath, 'utf8')).routes);
      const report = arg('--report');
      if (report) {
        writeFileSync(report, over.length
          ? ['| Route | bytes | ceiling |', '|---|---:|---:|', ...over.map((r) => `| ${r.route} | ${r.bytes} | ${r.ceiling} |`)].join('\n') + '\n'
          : '');
      }
      for (const r of over) log(`${r.route} is over its ceiling: ${r.bytes} > ${r.ceiling} bytes`);
      if (over.length) process.exitCode = 1;
    } else if (process.argv.includes('--update')) {
      writeFileSync(baselinePath, JSON.stringify({ version: 3, routes: measured, localized }, null, 2) + '\n');
      log(`Updated ${baselinePath}.`);
    } else {
      const previous = JSON.parse(readFileSync(baselinePath, 'utf8'));
      const baseline = previous.routes;
      const table = growthTable(routeGrowth(baseline, measured));
      log(table);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Route size against main\n\n${table}\n`);
      for (const r of routeGrowth(baseline, measured)) if (r.growth > 0) log(`::notice title=Route size::${r.route} grew by ${r.growth} bytes against main`);
      reviewRouteBaseline(previous, measured, localized);
    }
  } finally {
    if (!artifact) rmSync(outDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await checkRouteSize();
