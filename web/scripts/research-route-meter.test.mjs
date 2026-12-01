import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

function routeFixture(t, configure = '') {
  const cli = fileURLToPath(new URL('./check-research-route-size.mjs', import.meta.url));
  const root = mkdtempSync(join(dirname(cli), '.route-meter-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (name, text) => {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  const baseline = join(root, 'baseline.json');
  const run = (...args) => spawnSync(process.execPath, [cli, '--baseline', baseline, ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, RESEARCH_ISOLATION: 'true', GITHUB_STEP_SUMMARY: '' },
  });
  write('index.html', '<script type="module" src="/src/index.js"></script>');
  write('src/index.js', 'globalThis.loadApp = () => import("./App.js")');
  write('src/App.js', 'globalThis.labels = () => import("./labels.js")');
  const dictionary = suffix => write('src/labels.js',
    'const en = { name: "bolt" }, nl = { name: "bout' + suffix + '" }; globalThis.tables = { en, nl };');
  const pages = ['src/components/tools/load-page.ts', 'src/components/research/load-page.ts',
    'src/components/tools/ToolViewer.svelte', 'src/components/tools/MainBatchTool.svelte'];
  for (const page of pages) write(page, 'globalThis.page = ' + JSON.stringify(page));
  write('vite.config.mjs', 'const config = ' + JSON.stringify({
    define: { '__PUBLIC_FEATURES__.research': 'false', '__PUBLIC_FEATURES__.tools': 'false' },
    build: { minify: false, rollupOptions: { input: ['index.html', ...pages] } },
  }) + ';\n' + configure + '\nexport default config;');
  return { write, run, dictionary, baseline };
}

test('The route CLI measures a loaded dictionary and rejects one byte past its isolated limit', t => {
  const { run, dictionary, baseline } = routeFixture(t);
  dictionary('');
  const update = run('--update');
  assert.equal(update.status, 0, update.stderr);
  const original = JSON.parse(readFileSync(baseline, 'utf8'));
  assert.equal(original.localized['/app/basic'].nl, Buffer.byteLength('"bout"'));
  assert.equal(original.localized['/en/'].nl, 0);
  writeFileSync(baseline, JSON.stringify({ routes: original.routes }));
  const legacy = run();
  assert.equal(legacy.status, 0, legacy.stderr);
  writeFileSync(baseline, JSON.stringify(original));
  dictionary('x'.repeat(128));
  assert.equal(run().status, 0);
  dictionary('x'.repeat(129));
  assert.match(run().stderr, /nl resource growth 129/);
  writeFileSync(baseline, JSON.stringify({ routes: original.routes }));
  const limit = 1321348;
  const loaded = original.localized['/app/basic'].nl;
  dictionary('x'.repeat(limit - loaded));
  const boundary = run();
  assert.equal(boundary.status, 0, boundary.stderr);
  dictionary('x'.repeat(limit - loaded + 1));
  const over = run();
  assert.equal(over.status, 1, over.stderr);
  assert.match(over.stderr, /nl resource size 1321349 exceeds 1321348/);
});

function publicDictionaryFixture(t, registryActions = '', configure = '') {
  return routeFixture(t, String.raw`
    config.plugins = [{
      name: 'public-locale-fixture',
      resolveId(id) { if (id === 'virtual:public-i18n' || id.startsWith('virtual:public-i18n/')) return '\0' + id; },
      load(id) {
        if (id === '\0virtual:public-i18n') return "const unpackPublicDictionary = m => m.default; export const loaders = { nl: () => import('virtual:public-i18n/nl').then(unpackPublicDictionary), it: () => import('virtual:public-i18n/it').then(unpackPublicDictionary) };" + ${JSON.stringify(registryActions)};
        if (id.startsWith('\0virtual:public-i18n/')) return 'export default {title:' + JSON.stringify(id.slice(-2)) + '}';
      }
    }];
    ${configure}`);
}

test('known wrong result: #2613 — only an individually lazy public dictionary is an alternative', t => {
  const { write, run, baseline } = publicDictionaryFixture(t);
  write('src/labels.js', 'export default {}');
  const imports = "globalThis.app = () => import('./App.js');";
  const cases = [
    ["globalThis.nl = () => import('virtual:public-i18n/nl'); globalThis.it = () => import('virtual:public-i18n/it');", true],
    ["import nl from 'virtual:public-i18n/nl'; globalThis.nl = nl;", false],
    ["globalThis.pair = () => import('./pair.js');", false],
  ];
  write('src/pair.js', "export {default as it} from 'virtual:public-i18n/it'; export {default as nl} from 'virtual:public-i18n/nl';");
  write('src/index.js', imports + "globalThis.loadBoth = () => Promise.all([import('virtual:public-i18n/nl'), import('virtual:public-i18n/it')]);");
  const together = run('--update');
  assert.equal(together.status, 0, together.stderr);
  const pair = JSON.parse(readFileSync(baseline, 'utf8')).localized['/en/'];
  assert.deepEqual(pair.alternatives, {});
  assert.equal(pair.nl, Buffer.byteLength('"nl"'));
  assert.equal(pair.it, Buffer.byteLength('"it"'));
  const registry = "import { loaders } from 'virtual:public-i18n'; ";
  for (const [dispatch, exclusive] of [
    ["loaders[globalThis.locale]();", true],
    ["globalThis.select = locale => loaders[locale]();", false],
    ["export function select(locale) { const load = loaders[locale]; if (load) return load(); } globalThis.select = select;", false],
    ["globalThis.select = () => Promise.all([loaders.nl(), loaders.it()]);", false],
  ]) {
    write('src/index.js', imports + registry + dispatch);
    const result = run('--update');
    assert.equal(result.status, 0, result.stderr);
    const measured = JSON.parse(readFileSync(baseline, 'utf8')).localized['/en/'];
    assert.deepEqual(Object.keys(measured.alternatives).sort(), exclusive ? ['it', 'nl'] : []);
    assert.equal(measured.it, Buffer.byteLength('"it"'));
    assert.equal(measured.nl, Buffer.byteLength('"nl"'));
  }
  for (const [entry, exclusive] of cases) {
    write('src/index.js', imports + entry);
    const result = run('--update');
    assert.equal(result.status, exclusive ? 0 : 1, result.stderr || entry);
    if (!exclusive) assert.match(result.stderr, /dedicated lazy public dictionary/);
  }
});

for (const [form, action] of [
  ['callback', "globalThis.select = () => Promise.all(['nl', 'it'].map(locale => loaders[locale]()));"],
  ['loop', "globalThis.select = locale => { for (locale of ['nl', 'it']) loaders[locale](); };"],
  ['helper', "const get = locale => loaders[locale](); globalThis.select = () => Promise.all([get('nl'), get('it')]);"],
]) {
  test(`a single action that batches dictionaries through a ${form} charges both downloads`, t => {
    const { write, run, baseline } = publicDictionaryFixture(t);
    write('src/labels.js', 'export default {}');
    write('src/index.js', "import { loaders } from 'virtual:public-i18n'; globalThis.app = () => import('./App.js');" + action);
    const result = run('--update');
    assert.equal(result.status, 0, result.stderr);
    const measured = JSON.parse(readFileSync(baseline, 'utf8')).localized['/en/'];
    assert.deepEqual(measured.alternatives, {});
    assert.equal(measured.it, Buffer.byteLength('"it"'));
    assert.equal(measured.nl, Buffer.byteLength('"nl"'));
  });
}

test('known wrong result: #2613 — separate startup calls to the same selector charge both dictionaries', t => {
  const { write, run, baseline } = publicDictionaryFixture(t);
  write('src/labels.js', 'export default {}');
  write('src/select.js', "import { loaders } from 'virtual:public-i18n'; export function select(locale) { return loaders[locale](); }");
  write('src/index.js', "import {select} from './select.js'; select('nl'); select('it'); globalThis.app = () => import('./App.js');");
  const result = run('--update');
  assert.equal(result.status, 0, result.stderr);
  const parts = JSON.parse(readFileSync(baseline)).localized['/en/'];
  assert.deepEqual(parts.alternatives, {});
  assert.equal(parts.it, Buffer.byteLength('"it"'));
  assert.equal(parts.nl, Buffer.byteLength('"nl"'));
});

test('known wrong result: #2613 — a dictionary used only in a tool detail is charged to that detail', t => {
  const { write, run, baseline } = publicDictionaryFixture(t);
  write('src/labels.js', 'export default {}');
  write('src/components/tools/ToolViewer.svelte', "globalThis.detail = () => import('virtual:public-i18n/nl')");
  const result = run('--update');
  assert.equal(result.status, 0, result.stderr);
  const { localized } = JSON.parse(readFileSync(baseline));
  assert.equal(localized['/en/'].nl, 0);
  assert.equal(localized['/en/tools/simply-supported-beam/'].nl, Buffer.byteLength('"nl"'));
});

for (const [path, registryActions, otherConsumer] of [
  ['inside the registry', "loaders.it();", ''],
  ['through a dynamic namespace', '', "import('virtual:public-i18n').then(m => m.loaders.it());"],
]) {
  test('known wrong result: #2613 — counts multiple dictionary selections ' + path, t => {
    const { write, run, baseline } = publicDictionaryFixture(t, registryActions);
    write('src/labels.js', 'export default {}');
    write('src/second.js', otherConsumer);
    write('src/index.js', "import './second.js'; import { loaders } from 'virtual:public-i18n'; loaders['nl'](); globalThis.app = () => import('./App.js');");
    const result = run('--update');
    assert.equal(result.status, 0, result.stderr);
    const parts = JSON.parse(readFileSync(baseline)).localized['/en/'];
    assert.deepEqual(parts.alternatives, {});
    assert.equal(parts.nl, Buffer.byteLength('"nl"'));
    assert.equal(parts.it, Buffer.byteLength('"it"'));
  });
}

test('known wrong result: #2613 — HTML preloading Dutch still charges a subsequent Italian selection', t => {
  const preload = `config.plugins.push({name: 'preload-dutch', enforce: 'post', generateBundle(_, bundle) {
    const nl = Object.values(bundle).find(c => c.facadeModuleId?.endsWith('public-i18n/nl'));
    bundle['index.html'].source += '<link rel="modulepreload" href="/' + nl.fileName + '">';
  }});`;
  const { write, run, baseline } = publicDictionaryFixture(t, '', preload);
  write('src/labels.js', 'export default {}');
  write('src/index.js', "import {loaders} from 'virtual:public-i18n'; loaders[globalThis.locale](); globalThis.app = () => import('./App.js');");
  const result = run('--update');
  assert.equal(result.status, 0, result.stderr);
  const landing = JSON.parse(readFileSync(baseline)).localized['/en/'];
  assert.deepEqual(Object.keys(landing.alternatives), ['it']);
  assert.equal(landing.nl, Buffer.byteLength('"nl"'));
  assert.equal(landing.it, Buffer.byteLength('"it"'));
});

test('known wrong result: #2613 — independently replay the emitted candidate after its build configuration changes', t => {
  const { write, run, dictionary, baseline } = routeFixture(t);
  dictionary('');
  assert.equal(run('--update').status, 0);
  const artifact = join(dirname(baseline), 'artifact');
  dictionary('x'.repeat(129));
  const capture = run('--export-artifact', artifact);
  assert.equal(capture.status, 0, capture.stderr);
  dictionary('');
  write('vite.config.mjs', 'throw new Error("candidate configuration must never execute during replay")');
  const replay = run('--from-artifact', artifact);
  assert.equal(replay.status, 1);
  assert.match(replay.stderr, /nl resource growth 129/);
});

test('known wrong result: #2613 — an explicit Dutch request remains additive on Italian startup', t => {
  const prefetch = `config.plugins.push({name: 'request-dutch', enforce: 'post', generateBundle(_, bundle) {
    const nl = Object.values(bundle).find(c => c.facadeModuleId?.endsWith('public-i18n/nl'));
    const entry = Object.values(bundle).find(c => c.isEntry && c.facadeModuleId?.endsWith('index.html'));
    entry.code += 'fetch("/' + nl.fileName + '");';
  }});`;
  const { write, run, baseline } = publicDictionaryFixture(t, '', prefetch);
  write('src/labels.js', 'export default {}');
  write('src/index.js', "import {loaders} from 'virtual:public-i18n'; loaders[globalThis.locale](); globalThis.app = () => import('./App.js');");
  const result = run('--update');
  assert.equal(result.status, 0, result.stderr);
  const landing = JSON.parse(readFileSync(baseline)).localized['/en/'];
  assert.deepEqual(Object.keys(landing.alternatives), ['it']);
  assert.equal(landing.nl, Buffer.byteLength('"nl"'));
});

test('known wrong result: #2613 — replay rejects an emitted import missing from the captured edges', t => {
  const { run, dictionary, baseline } = routeFixture(t);
  dictionary('');
  assert.equal(run('--update').status, 0);
  const artifact = join(dirname(baseline), 'artifact');
  const capture = run('--export-artifact', artifact);
  assert.equal(capture.status, 0, capture.stderr);
  const graphPath = join(artifact, 'graph.json');
  const graph = JSON.parse(readFileSync(graphPath, 'utf8'));
  const importer = graph.chunks.find(chunk => chunk.dynamicImports.length);
  assert.ok(importer);
  importer.dynamicImports.pop();
  writeFileSync(graphPath, JSON.stringify(graph));
  const replay = run('--from-artifact', artifact);
  assert.equal(replay.status, 1);
  assert.match(replay.stderr, /import edges/i);
});

test('known wrong result: #2613 — dictionary credit requires locale-dependent app startup requests', t => {
  const { write, run } = routeFixture(t);
  write('src/lib/i18n/locales/browser/it.ts', 'export default { title: "Italiano" };');
  write('src/lib/i18n/locales/browser/nl.ts', 'export default { title: "Nederlands" };');
  write('src/index.js', 'import("./App.js");');
  const app = (boot) => `
    const it = () => import("./lib/i18n/locales/browser/it.ts");
    const nl = () => import("./lib/i18n/locales/browser/nl.ts");
    const lang = navigator.language.slice(0, 2);
    const ready = () => window.dispatchEvent(new Event("stabileo-app-ready"));
    ${boot}.then(ready);
  `;
  write('src/App.js', app('Promise.all([it(), nl()])'));
  const both = run('--update');
  assert.notEqual(both.status, 0);
  assert.match(both.stderr, /dictionary requests/);
  write('src/App.js', app('Promise.resolve(lang === "it" ? it() : lang === "nl" ? nl() : null)'));
  const selected = run('--update');
  assert.equal(selected.status, 0, selected.stderr);
});

test('known wrong result: #2613 — route replay validates the ancestry, output root and regular inputs', async t => {
  const { artifactFile } = await import('./route-build-artifact.mjs');
  const { symlinkSync } = await import('node:fs');
  const { baseline } = routeFixture(t);
  const root = dirname(baseline);
  const directory = join(root, 'artifact');
  mkdirSync(join(directory, 'dist'), { recursive: true });
  writeFileSync(join(directory, 'dist', 'index.html'), 'ok');
  symlinkSync(directory, join(root, 'alias'));
  assert.throws(() => artifactFile(join(root, 'alias', 'dist'), 'index.html'), /real directories/);
  assert.throws(() => artifactFile(join(root, 'alias'), 'dist/index.html'), /real directories/);
  const pipe = join(directory, 'dist', 'pipe');
  const result = spawnSync('mkfifo', [pipe]);
  assert.equal(result.status, 0);
  assert.throws(() => artifactFile(directory, 'dist/pipe'), /regular files/);
  assert.equal(artifactFile(directory, 'dist/index.html'), join(directory, 'dist', 'index.html'));
  assert.equal(artifactFile(directory, 'dist', true), join(directory, 'dist'));
});

test('known wrong result: #2613 — replay reads every captured chunk after Vite removes stylesheet-only chunks', t => {
  const { write, run, dictionary, baseline } = routeFixture(t);
  dictionary('');
  write('src/shared.css', '.reading { max-width: 40rem; }');
  write('src/Blog.js', "import './shared.css'; globalThis.blog = 'blog';");
  write('src/Research.js', "import './shared.css'; globalThis.research = 'research';");
  write('src/App.js', 'globalThis.labels = () => import("./labels.js"); globalThis.blog = () => import("./Blog.js"); globalThis.research = () => import("./Research.js");');
  assert.equal(run('--update').status, 0);
  const artifact = join(dirname(baseline), 'artifact');
  const capture = run('--export-artifact', artifact);
  assert.equal(capture.status, 0, capture.stderr);
  const graph = JSON.parse(readFileSync(join(artifact, 'graph.json'), 'utf8'));
  const emitted = new Set(graph.chunks.map(chunk => chunk.fileName));
  const manifest = JSON.parse(readFileSync(join(artifact, 'dist/.vite/manifest.json'), 'utf8'));
  for (const entry of Object.values(manifest)) if (entry.file.endsWith('.js')) assert.ok(emitted.has(entry.file), entry.file);
  for (const file of emitted) assert.ok(existsSync(join(artifact, 'dist', file)), file);
  const replay = run('--from-artifact', artifact);
  assert.equal(replay.status, 0, replay.stderr);
});

test('known wrong result: #2613 — replay treats a referenced public directory as the direct build does', t => {
  const { write, run, dictionary, baseline } = routeFixture(t);
  dictionary('');
  write('public/research-wasm/case/engine.wasm', 'wasm');
  write('src/App.js', 'globalThis.labels = () => import("./labels.js"); globalThis.base = "/research-wasm/case/"; globalThis.engine = "/research-wasm/case/engine.wasm";');
  const direct = run('--update');
  assert.equal(direct.status, 0, direct.stderr);
  const artifact = join(dirname(baseline), 'artifact');
  const capture = run('--export-artifact', artifact);
  assert.equal(capture.status, 0, capture.stderr);
  const replay = run('--from-artifact', artifact);
  assert.equal(replay.status, 0, replay.stderr);
  assert.match(replay.stdout, /\/app\/basic: \d+ bytes/);
});

const pageSelector = "import { loaders } from 'virtual:public-i18n'; export function ensure(loc) { const load = loaders[loc]; if (!load) return Promise.resolve(); return load(); }";
const pagePath = "const parsePublicPath = path => ({ locale: path.split('/')[1] });";

function selectorRoute(t, calls) {
  const fixture = publicDictionaryFixture(t);
  fixture.write('src/labels.js', 'export default {}');
  fixture.write('src/select.js', pageSelector + " export function choose(locale) { return ensure(locale); } export const i18n = { get locale() { return 'en'; } };");
  fixture.write('src/index.js', "import { ensure, choose, i18n } from './select.js'; " + pagePath + calls + " globalThis.app = () => import('./App.js');");
  return fixture;
}

function landingAlternatives(fixture, ...args) {
  const result = fixture.run('--update', ...args);
  assert.equal(result.status, 0, result.stderr);
  return Object.keys(JSON.parse(readFileSync(fixture.baseline, 'utf8')).localized['/en/'].alternatives).sort();
}

const acceptedCalls = "const start = parsePublicPath(location.pathname).locale ?? i18n.locale; async function boot() { await ensure(start); } boot();"
  + " ensure(parsePublicPath(location.pathname).locale); ensure(i18n.locale); globalThis.picker = { onChange: (code) => choose(code) }; ensure('en');";

test('a selector called with the page locale at startup and from language switches selects one dictionary', t => {
  assert.deepEqual(landingAlternatives(selectorRoute(t, acceptedCalls)), ['it', 'nl']);
});

test('a replayed artifact credits the same page locale selector as the direct build', t => {
  const fixture = selectorRoute(t, acceptedCalls);
  assert.deepEqual(landingAlternatives(fixture), ['it', 'nl']);
  const artifact = join(dirname(fixture.baseline), 'artifact');
  const capture = fixture.run('--export-artifact', artifact);
  assert.equal(capture.status, 0, capture.stderr);
  const replay = fixture.run('--from-artifact', artifact);
  assert.equal(replay.status, 0, replay.stderr);
  const graph = JSON.parse(readFileSync(join(artifact, 'graph.json'), 'utf8'));
  delete graph.modules[Object.keys(graph.modules).find(id => id.endsWith('src/index.js'))];
  writeFileSync(join(artifact, 'graph.json'), JSON.stringify(graph));
  const missing = fixture.run('--from-artifact', artifact);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Missing public locale caller/);
});

for (const [site, call] of [
  ['an untraced argument', 'ensure(globalThis.locale);'],
  ['a second literal dictionary', "ensure('nl');"],
  ['a forwarder called with an untraced argument', 'choose(globalThis.locale);'],
  ['a value reference', 'globalThis.later = ensure;'],
  ['a reassigned page locale', 'let begin = parsePublicPath(location.pathname).locale; begin = globalThis.locale; ensure(begin);'],
  ['a call outside an event handler property', "globalThis.picker = { run: (code) => choose(code) };"],
  ['a dynamic import of the selector module', "import('./select.js').then(m => m.ensure(globalThis.locale));"],
  ['the locale of an object the selector module does not own', "const other = { locale: 'nl' }; ensure(other.locale);"],
  ['a shadowed current locale binding', "function pick(i18n) { return ensure(i18n.locale); } pick({ locale: 'nl' });"],
]) {
  test(`a selector with ${site} beside its accepted calls charges every dictionary`, t => {
    assert.deepEqual(landingAlternatives(selectorRoute(t, acceptedCalls + ' ' + call)), []);
  });
}

for (const [form, selector] of [
  ['a for-of that declares its own locale', "export function ensure(loc) { for (const loc of ['nl', 'it']) loaders[loc](); }"],
  ['a for-of that assigns the parameter', "export function ensure(loc) { for (loc of ['nl', 'it']) loaders[loc](); }"],
  ['a for-in that assigns the parameter', "export function ensure(loc) { for (loc in { nl: 1, it: 1 }) loaders[loc](); }"],
  ['an inner block binding that shadows the parameter', "export function ensure(loc) { { const loc = globalThis.locale; return loaders[loc](); } }"],
]) {
  test(`known wrong result: #2613 — a selector with ${form} charges every dictionary`, t => {
    const fixture = selectorRoute(t, acceptedCalls);
    fixture.write('src/select.js', "import { loaders } from 'virtual:public-i18n'; " + selector + " export function choose(locale) { return ensure(locale); } export const i18n = { get locale() { return 'en'; } };");
    assert.deepEqual(landingAlternatives(fixture), []);
  });
}

const exportModule = "import { choose } from '../../select.js'; export function ensureExport(locale) { return choose(locale); }";
const exportAction = " globalThis.exportPdf = (loc) => import('./lib/i18n/export-locale.js').then(m => m.ensureExport(loc));";

function exportRoute(t, calls, path = 'src/lib/i18n/export-locale.js', body = exportModule) {
  const fixture = selectorRoute(t, acceptedCalls + calls);
  fixture.write(path, body);
  return fixture;
}

test('an export action in a named function that only an event handler calls selects no startup dictionary', t => {
  const calls = " function exportIn(loc) { return import('./lib/i18n/export-locale.js').then(m => m.ensureExport(loc)); } globalThis.exportPdf = (loc) => exportIn(loc);";
  assert.deepEqual(landingAlternatives(exportRoute(t, calls)), ['it', 'nl']);
});

test('an export loading its locale from the on-demand export module selects no startup dictionary', t => {
  const fixture = exportRoute(t, exportAction);
  assert.deepEqual(landingAlternatives(fixture), ['it', 'nl']);
  const artifact = join(dirname(fixture.baseline), 'artifact');
  assert.equal(fixture.run('--export-artifact', artifact).status, 0);
  const replay = fixture.run('--from-artifact', artifact);
  assert.equal(replay.status, 0, replay.stderr);
});

for (const [site, calls, path, body] of [
  ['the same call from a module that is not the export module', exportAction.replace('export-locale', 'export-other'), 'src/lib/i18n/export-other.js'],
  ['the export module also imported statically', exportAction + " import './lib/i18n/export-locale.js';"],
  ['the export module imported at startup', " import('./lib/i18n/export-locale.js').then(m => m.ensureExport(globalThis.locale));"],
  ['the export module imported from a function called at startup', " function bootExport() { return import('./lib/i18n/export-locale.js').then(m => m.ensureExport('nl')); } bootExport();"],
  ['the export module imported from an arrow called at startup', " const bootExport = () => import('./lib/i18n/export-locale.js').then(m => m.ensureExport('nl')); bootExport();"],
  ['the export module imported from an immediately invoked function', " (() => import('./lib/i18n/export-locale.js').then(m => m.ensureExport('nl')))();"],
  ['the export module imported from a function a startup function calls', " function loadExport() { return import('./lib/i18n/export-locale.js').then(m => m.ensureExport('nl')); } function startExport() { return loadExport(); } startExport();"],
  ['the export module imported from a callback run at startup', " Promise.resolve().then(() => import('./lib/i18n/export-locale.js')).then(m => m.ensureExport('nl'));"],
  ['the export module selecting an untraced locale', exportAction, undefined, "import { choose } from '../../select.js'; export function ensureExport(locale) { return choose(globalThis.locale); }"],
  ['the export module selecting a second parameter', exportAction, undefined, "import { choose } from '../../select.js'; export function ensureExport(key, locale) { return choose(locale); }"],
]) {
  test(`an export action through ${site} charges every dictionary`, t => {
    assert.deepEqual(landingAlternatives(exportRoute(t, calls, path, body)), []);
  });
}

const startupExport = loc => `import('./lib/i18n/export-locale.js').then(m => m.ensureExport(${loc}))`;

for (const [site, call] of [
  ['a language-switch handler invoked at startup', "globalThis.picker.onChange('nl');"],
  ['a language-switch handler invoked through a string key at startup', "globalThis.picker['onChange']('nl');"],
  ['a language-switch handler read into a variable at startup', "const change = globalThis.picker.onChange; change('nl');"],
  ['an untraced computed call at startup beside a language-switch handler', "globalThis.picker[globalThis.key]('nl');"],
  ['a language-switch handler destructured and invoked at startup', "const { onChange } = globalThis.picker; onChange('nl');"],
  ['a language-switch handler destructured under a string key at startup', "const { 'onChange': change } = globalThis.picker; change('nl');"],
  ['a language-switch handler destructured by assignment at startup', "let change; ({ onChange: change } = globalThis.picker); change('nl');"],
  ['a language-switch handler destructured in the parameters of a startup function', "function wire({ onChange }) { onChange('nl'); } wire(globalThis.picker);"],
  ['an untraced computed destructuring at startup beside a language-switch handler', "const { [globalThis.key]: change } = globalThis.picker; change('nl');"],
  ['a rest destructuring at startup beside a language-switch handler', "const { ...handlers } = globalThis.picker; Object.values(handlers)[0]('nl');"],
]) {
  test(`known wrong result: #2613 — a selector with ${site} charges every dictionary`, t => {
    assert.deepEqual(landingAlternatives(selectorRoute(t, acceptedCalls + ' ' + call)), []);
  });
}

for (const [site, calls] of [
  ['an object method invoked at startup', ` const exporter = { run(loc) { return ${startupExport('loc')}; } }; exporter.run('nl');`],
  ['an object property arrow invoked at startup', ` const exporter = { run: (loc) => ${startupExport('loc')} }; exporter.run('nl');`],
  ['a member-assigned function invoked at startup', exportAction + " globalThis.exportPdf('nl');"],
  ['a member-assigned function invoked through a string key at startup', exportAction + " globalThis['exportPdf']('nl');"],
  ['a function stored where the meter cannot follow it', ` const actions = [(loc) => ${startupExport('loc')}]; actions[0]('nl');`],
  ['a function returned from a factory', ` function makeExport() { return (loc) => ${startupExport('loc')}; } globalThis.exportPdf = makeExport();`],
  ['a method under a computed key', ` const exporter = { [globalThis.key](loc) { return ${startupExport('loc')}; } }; globalThis.exporter = exporter;`],
]) {
  test(`known wrong result: #2613 — an export action through ${site} charges every dictionary`, t => {
    assert.deepEqual(landingAlternatives(exportRoute(t, calls)), []);
  });
}

for (const [site, calls] of [
  ['an object method only an event handler can call', ` globalThis.exporter = { run(loc) { return ${startupExport('loc')}; } };`],
  ['a member-assigned function beside an unrelated startup member call', exportAction + " globalThis.console.log('ready');"],
  ['a language-switch handler beside an unrelated startup member access', " globalThis.picker.label = 'x';"],
  ['a language-switch handler beside an unrelated startup destructuring', " const { label } = globalThis.picker; globalThis.label = label;"],
  ['a language-switch handler destructured only in an event handler', " globalThis.later = () => { const { onChange } = globalThis.picker; onChange('nl'); };"],
]) {
  test(`${site} still selects one dictionary`, t => {
    assert.deepEqual(landingAlternatives(exportRoute(t, calls)), ['it', 'nl']);
  });
}
