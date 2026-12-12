import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative, sep } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../../../..');
const E2E = join(WEB, 'e2e');
const PLAYWRIGHT_TEST = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

type Import = { spec: string; registration: string | null };

const BROWSER_REGISTRATIONS = new Map([['src/components/tools/registry.ts', 'page']]);

function registration(call: ts.Node): string | null {
  const thunk = call.parent;
  if (!ts.isArrowFunction(thunk) || thunk.body !== call || !ts.isPropertyAssignment(thunk.parent) || thunk.parent.initializer !== thunk) return null;
  const name = thunk.parent.name;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

const parsed = new Map<string, ts.SourceFile>();

function parse(file: string): ts.SourceFile {
  const hit = parsed.get(file);
  if (hit) return hit;
  const source = parseText(file);
  parsed.set(file, source);
  return source;
}

function parseText(file: string): ts.SourceFile {
  const text = readFileSync(file, 'utf8');
  if (!file.endsWith('.svelte')) return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const code = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  return ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function holdsImport(source: ts.SourceFile): (node: ts.Node) => boolean {
  const marks = [...source.text.matchAll(/import|require|export|\\/g)].map((m) => m.index);
  return (node) => {
    let lo = 0, hi = marks.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (marks[mid]! < node.pos) lo = mid + 1; else hi = mid; }
    return lo < marks.length && marks[lo]! < node.end;
  };
}

const runtimeCache = new Map<string, Import[]>();

function runtimeImports(file: string): Import[] {
  if (file.endsWith('.json')) return [];
  const hit = runtimeCache.get(file);
  if (hit) return hit;
  const source = parse(file);
  const holds = holdsImport(source);
  const specs: Import[] = [];
  const visit = (node: ts.Node): void => {
    if (!holds(node)) return;
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, registration: null });
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, registration: null });
    else if (ts.isImportEqualsDeclaration(node) && !node.isTypeOnly && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteralLike(node.moduleReference.expression)) specs.push({ spec: node.moduleReference.expression.text, registration: null });
    else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) specs.push({ spec: node.arguments[0].text, registration: registration(node) });
      else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') specs.push({ spec: node.arguments[0].text, registration: registration(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  runtimeCache.set(file, specs);
  return specs;
}

const EXTENSION_LOOKUPS: Array<[string, string[]]> = [
  ['.js', ['.jsx', '.ts', '.tsx']],
  ['.jsx', ['.tsx']],
  ['.cjs', ['.cts']],
  ['.mjs', ['.mts']],
  ['', ['.js', '.ts', '.jsx', '.tsx', '.cjs', '.mjs', '.cts', '.mts']],
];

const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();

function withExtension(p: string): string | null {
  if (isFile(p)) return p;
  const [ext, others] = EXTENSION_LOOKUPS.find(([e]) => p.endsWith(e))!;
  for (const other of others) if (isFile(p.slice(0, p.length - ext.length) + other)) return p.slice(0, p.length - ext.length) + other;
  return null;
}

function resolve(from: string, spec: string): string | null {
  const p = normalize(join(dirname(from), spec));
  const file = withExtension(p);
  if (file || !existsSync(p) || !statSync(p).isDirectory()) return file;
  const pkg = join(p, 'package.json');
  const main = isFile(pkg) ? (JSON.parse(readFileSync(pkg, 'utf8')) as { main?: string }).main : undefined;
  return (main ? withExtension(join(p, main)) : null) ?? withExtension(join(p, 'index'));
}

function virtualChain(start: string, root = WEB, specs = E2E): string[] | null {
  const parent = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    const browserOnly = file !== start && !file.startsWith(specs + sep);
    const registered = browserOnly ? BROWSER_REGISTRATIONS.get(relative(root, file).split(sep).join('/')) : undefined;
    for (const { spec, registration: name } of runtimeImports(file)) {
      if (spec.startsWith('virtual:')) {
        const chain = [spec, file];
        for (let f = parent.get(file); f; f = parent.get(f)) chain.push(f);
        return chain.map((x) => (x.startsWith('virtual:') ? x : relative(root, x)));
      }
      if (!spec.startsWith('.')) continue;
      const next = resolve(file, spec);
      if (next?.endsWith('.svelte') && registered !== undefined && name === registered) continue;
      if (next && !parent.has(next)) { parent.set(next, file); queue.push(next); }
    }
  }
  return null;
}

function playwrightTests(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name.startsWith('.') || e.name === 'node_modules' ? [] : playwrightTests(p);
    return PLAYWRIGHT_TEST.test(e.name) ? [p] : [];
  });
}

const importedCache = new Map<string, string[]>();

function importedFiles(file: string): string[] {
  if (file.endsWith('.json')) return [];
  const hit = importedCache.get(file);
  if (hit) return hit;
  const source = parse(file);
  const holds = holdsImport(source);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (!holds(node)) return;
    const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text
      : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal) ? node.argument.literal.text
        : ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require')) ? node.arguments[0].text
          : null;
    const next = spec?.startsWith('.') ? resolve(file, spec) : null;
    if (next && !next.endsWith('.svelte')) out.push(next);
    for (const doc of (node as { jsDoc?: ts.JSDoc[] }).jsDoc ?? []) visit(doc);
    ts.forEachChild(node, visit);
  };
  visit(source);
  importedCache.set(file, out);
  return out;
}

function reachingRegistries(entries: readonly string[], registries: ReadonlySet<string>): Set<string> {
  const importers = new Map<string, string[]>();
  const seen = new Set(entries), queue = [...entries];
  while (queue.length) {
    const file = queue.shift()!;
    for (const next of importedFiles(file)) {
      importers.set(next, [...(importers.get(next) ?? []), file]);
      if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  const reach = new Set([...registries].filter((r) => seen.has(r))), back = [...reach];
  while (back.length) for (const f of importers.get(back.shift()!) ?? []) if (!reach.has(f)) { reach.add(f); back.push(f); }
  return reach;
}

const PROGRAM_OPTIONS: ts.CompilerOptions = { allowJs: true, checkJs: false, noEmit: true, skipLibCheck: true, types: [], jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler };
const declarations = new Map<string, ts.SourceFile | undefined>();
const PROGRAM_HOST: ts.CompilerHost = (() => {
  const host = ts.createCompilerHost(PROGRAM_OPTIONS, true);
  const read = host.getSourceFile.bind(host);
  return {
    ...host,
    getSourceFile: (fileName, version, onError) => {
      const file = normalize(fileName);
      const format = typeof version === 'object' ? version.impliedNodeFormat : undefined;
      if (format === undefined && /\.[jt]sx?$/.test(file) && parsed.has(file)) return parsed.get(file);
      if (!declarations.has(file)) declarations.set(file, read(fileName, version, onError));
      return declarations.get(file);
    },
  };
})();

function registrationReferences(entries: readonly string[], root = WEB): string[] {
  const registries = new Map([...BROWSER_REGISTRATIONS].map(([file, name]) => [normalize(join(root, file)), name]));
  const reach = reachingRegistries(entries.map((e) => normalize(e)), new Set(registries.keys()));
  const roots = entries.filter((e) => reach.has(normalize(e)));
  if (!roots.length) return [];
  const program = ts.createProgram(roots, PROGRAM_OPTIONS, PROGRAM_HOST);
  const checker = program.getTypeChecker();
  const names = new Set(registries.values());
  const declaredInRegistry = (symbol: ts.Symbol | undefined, name: string): boolean => {
    const own = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const roots = own ? [own, ...(checker.getRootSymbols(own) ?? [])] : [];
    return roots.some((r) => r.name === name && (r.declarations ?? []).some((d) => registries.get(normalize(d.getSourceFile().fileName)) === name));
  };
  const typeFromRegistry = (type: ts.Type, name: string): boolean => (type.isUnion() ? type.types : [type]).some((t) => declaredInRegistry(t.getProperty(name), name));
  const fromRegistry = (expr: ts.Expression, name: string, seen = new Set<ts.Node>()): boolean => {
    if (typeFromRegistry(checker.getTypeAtLocation(expr), name)) return true;
    if (ts.isParenthesizedExpression(expr) || ts.isNonNullExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr) || ts.isTypeAssertionExpression(expr)) return fromRegistry(expr.expression, name, seen);
    if (!ts.isIdentifier(expr)) return false;
    const symbol = checker.getSymbolAtLocation(expr);
    const own = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    return (own?.declarations ?? []).some((d) => ts.isVariableDeclaration(d) && !!d.initializer && !seen.has(d) && (seen.add(d), fromRegistry(d.initializer, name, seen)));
  };
  const out: string[] = [];
  for (const source of program.getSourceFiles()) {
    const file = normalize(source.fileName);
    if (!reach.has(file) || registries.has(file)) continue;
    const visit = (node: ts.Node): void => {
      let name: string | null = null, hit = false;
      if (ts.isPropertyAccessExpression(node)) { name = node.name.text; hit = names.has(name) && (declaredInRegistry(checker.getSymbolAtLocation(node.name), name) || fromRegistry(node.expression, name)); }
      else if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) { name = node.argumentExpression.text; hit = names.has(name) && (declaredInRegistry(checker.getSymbolAtLocation(node.argumentExpression), name) || fromRegistry(node.expression, name)); }
      else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        const key = node.propertyName ?? node.name;
        const holder = node.parent.parent;
        if (ts.isIdentifier(key) || ts.isStringLiteral(key)) { name = key.text; hit = names.has(name) && (typeFromRegistry(checker.getTypeAtLocation(node.parent), name) || (ts.isVariableDeclaration(holder) && !!holder.initializer && fromRegistry(holder.initializer, name))); }
      }
      if (hit) out.push(`${relative(root, file).split(sep).join('/')}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${name}`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return out;
}

const playwrightLoads = (): string[] => [join(WEB, 'playwright.config.ts'), join(E2E, 'global-setup.ts'), ...playwrightTests(E2E)];

const FIXTURE = mkdtempSync(join(tmpdir(), 'e2e-imports-'));
afterAll(() => rmSync(FIXTURE, { recursive: true, force: true }));

function fixture(files: Record<string, string>): (name: string) => string[] | null {
  const dir = mkdtempSync(join(FIXTURE, 'case-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return (name) => virtualChain(join(dir, name), dir, join(dir, 'e2e'));
}

describe('E2E specs load in Playwright', () => {
  it('nothing Playwright loads, the config, the global setup and every spec in any folder under e2e, reaches a Vite virtual module through its runtime imports', () => {
    const files = playwrightLoads();
    expect(files.filter((f) => PLAYWRIGHT_TEST.test(f)).length).toBeGreaterThan(300);
    const broken = files.flatMap((f) => { const c = virtualChain(f); return c ? [c.join(' <- ')] : []; });
    expect(broken).toEqual([]);
  });

  it('nothing Playwright loads, nor any helper it reaches under src, refers to a browser-only component registration the import search skips', () => {
    const e2eSources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return e.name.startsWith('.') || e.name === 'node_modules' ? [] : e2eSources(p);
      return /\.[cm]?[jt]sx?$/.test(e.name) ? [p] : [];
    });
    expect(registrationReferences([...new Set([...playwrightLoads(), ...e2eSources(E2E)])])).toEqual([]);
  }, 60_000);

  it('finds a registration called, aliased, destructured or reached through a helper under src, and not another type\'s page()', () => {
    const registry = "export type Tool = { id: string; page: () => Promise<unknown> };\nexport const TOOLS: Tool[] = [{ id: 'a', page: () => import('./Page.svelte') }];\n";
    const refs = (files: Record<string, string>, entry = 'e2e/a.spec.ts') => {
      const dir = mkdtempSync(join(FIXTURE, 'refs-'));
      for (const [name, text] of Object.entries({ 'src/components/tools/registry.ts': registry, ...files })) {
        mkdirSync(dirname(join(dir, name)), { recursive: true });
        writeFileSync(join(dir, name), text);
      }
      return registrationReferences([join(dir, entry)], dir).map((r) => r.replace(/:\d+:/, ':'));
    };
    const imp = "import { TOOLS } from '../src/components/tools/registry';\n";
    expect(refs({ 'e2e/a.spec.ts': `${imp}for (const t of TOOLS) await t.page();\nawait TOOLS[0]!['page']();\n` })).toEqual(['e2e/a.spec.ts: page', 'e2e/a.spec.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': `${imp}const load = TOOLS[0]!.page;\nawait load();\n` })).toEqual(['e2e/a.spec.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': `${imp}const { page: load } = TOOLS[0]!;\nawait load();\n` })).toEqual(['e2e/a.spec.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': "import { open } from '../src/open';\nawait open();\n", 'src/open.ts': "import { TOOLS } from './components/tools/registry';\nexport const open = () => TOOLS[0]!.page();\n" })).toEqual(['src/open.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': `${imp}const tool: { page(): unknown } = TOOLS[0]!;\nawait tool.page();\n` })).toEqual(['e2e/a.spec.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': `${imp}const tool: { page(): unknown } = (TOOLS[0] as Tool);\nconst again = tool;\nawait again['page']();\nconst { page } = again;\n`.replace(imp, "import { TOOLS, type Tool } from '../src/components/tools/registry';\n") })).toEqual(['e2e/a.spec.ts: page', 'e2e/a.spec.ts: page']);
    expect(refs({ 'e2e/a.spec.ts': "import { open } from '../src/open';\nawait open();\n", 'src/open.ts': "import type { Tool } from './components/tools/registry';\nexport const open = (t: Tool) => t.page();\n" })).toEqual(['src/open.ts: page']);
    expect(refs({ 'e2e/a.spec.js': "import { open } from '../src/open.js';\nawait open();\n", 'src/open.js': "/** @param {import('./components/tools/registry').Tool} tool */\nexport const open = (tool) => tool.page();\n" }, 'e2e/a.spec.js')).toEqual(['src/open.js: page']);
    expect(refs({ 'e2e/a.spec.js': "/** @type {import('../src/components/tools/registry').Tool} */\nconst tool = globalThis.tool;\nawait tool.page();\n" }, 'e2e/a.spec.js')).toEqual(['e2e/a.spec.js: page']);
    expect(refs({ 'e2e/a.spec.ts': "type Frame = { page(): unknown };\ndeclare const frame: Frame;\nframe.page();\n" })).toEqual([]);
    expect(refs({ 'e2e/a.spec.ts': `${imp}type Frame = { page(): unknown };\ndeclare const frame: Frame;\nframe.page();\nexport const ids = TOOLS.map((t) => t.id);\n` })).toEqual([]);
  });

  it('finds a compact import with no space after the keyword', () => {
    expect(fixture({ 'a.ts': "import{t} from 'virtual:public-i18n';\n" })('a.ts')).toEqual(['virtual:public-i18n', 'a.ts']);
  });

  it('finds a literal dynamic import, and a template literal one', () => {
    expect(fixture({ 'a.ts': "export async function f() { return import('virtual:x'); }\n" })('a.ts')).toEqual(['virtual:x', 'a.ts']);
    expect(fixture({ 'a.ts': 'export const f = () => import(`virtual:y`);\n' })('a.ts')).toEqual(['virtual:y', 'a.ts']);
  });

  it('follows a chain through ./x.js meaning x.ts, .svelte.js meaning .svelte.ts, re-exports and nested folders', () => {
    const chain = fixture({
      'spec.ts': "import { a } from './helpers/a.js';\n",
      'helpers/a.ts': "export * from '../lib/store.svelte.js';\nexport const a = 1;\n",
      'lib/store.svelte.ts': "import {t} from './i18n';\nexport const s = t;\n",
      'lib/i18n/index.ts': "export { t } from 'virtual:public-i18n';\n",
    });
    expect(chain('spec.ts')).toEqual(['virtual:public-i18n', 'lib/i18n/index.ts', 'lib/store.svelte.ts', 'helpers/a.ts', 'spec.ts']);
  });

  it('finds the specs Playwright runs in nested folders, in every extension it accepts, and not the browser fixtures beside them', () => {
    const dir = mkdtempSync(join(FIXTURE, 'tree-'));
    for (const name of ['a.spec.ts', 'deep/b.spec.mts', 'deep/er/c.test.js', 'fixtures/page.svelte.ts', 'helpers.ts', '.results/old.spec.ts']) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), '');
    }
    expect(playwrightTests(dir).map((f) => relative(dir, f)).sort()).toEqual(['a.spec.ts', 'deep/b.spec.mts', 'deep/er/c.test.js']);
  });

  it('does not follow a lazy component loader registered in the tools registry, which Playwright never calls, but follows a lazy module import and a component imported eagerly', () => {
    const view = { 'src/components/tools/Page.svelte': "<script>import { t } from './i18n';</script>\n", 'src/components/tools/i18n.ts': "export { t } from 'virtual:public-i18n';\n" };
    const chain = fixture({
      ...view,
      'e2e/tools.spec.ts': "import { TOOLS } from '../src/components/tools/registry';\n",
      'src/components/tools/registry.ts': "export const TOOLS = [{ id: 'a', page: () => import('./Page.svelte'), lib: () => import('./lib') }];\n",
      'src/components/tools/lib.ts': "export const x = 1;\n",
    });
    expect(chain('e2e/tools.spec.ts')).toBeNull();
    const lazy = fixture({ 'a.ts': "export const f = () => import('./i18n');\n", 'i18n.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(lazy('a.ts')).toEqual(['virtual:public-i18n', 'i18n.ts', 'a.ts']);
    const eager = fixture({ 'a.ts': "import Page from './Page.svelte';\nexport default Page;\n", 'Page.svelte': '<script lang="ts">\n  import { t } from \'virtual:public-i18n\';\n</script>\n<p>{t(\'x\')}</p>\n' });
    expect(eager('a.ts')).toEqual(['virtual:public-i18n', 'Page.svelte', 'a.ts']);
  });

  it('follows an expression-bodied component loader in any module that is not a known registration, even one a spec may call', () => {
    const view = { 'src/Page.svelte': "<script>import { t } from './i18n';</script>\n", 'src/i18n.ts': "export { t } from 'virtual:public-i18n';\n" };
    const other = fixture({ ...view, 'e2e/a.spec.ts': "import { page } from '../src/registry';\ntest('x', async () => { await page(); });\n", 'src/registry.ts': "export const page = () => import('./Page.svelte');\n" });
    expect(other('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'src/registry.ts', 'e2e/a.spec.ts']);
    const otherProperty = fixture({ ...view, 'e2e/a.spec.ts': "import { R } from '../src/registry';\n", 'src/registry.ts': "export const R = { view: () => import('./Page.svelte') };\n" });
    expect(otherProperty('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'src/registry.ts', 'e2e/a.spec.ts']);
  });

  it('follows a lazy store.svelte import, which resolves to a module and not a component, even from the tools registry', () => {
    const store = fixture({
      'e2e/a.spec.ts': "import { TOOLS } from '../src/components/tools/registry';\n",
      'src/components/tools/registry.ts': "export const TOOLS = [{ page: () => import('./store.svelte') }];\n",
      'src/components/tools/store.svelte.ts': "export { t } from 'virtual:public-i18n';\n",
    });
    expect(store('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/components/tools/store.svelte.ts', 'src/components/tools/registry.ts', 'e2e/a.spec.ts']);
    const plain = fixture({ 'a.ts': "export const s = () => import('./store.svelte');\n", 'store.svelte.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(plain('a.ts')).toEqual(['virtual:public-i18n', 'store.svelte.ts', 'a.ts']);
  });

  it('finds a runtime import inside a JSX attribute of a .tsx and a .jsx module', () => {
    const tsx = fixture({ 'e2e/a.spec.tsx': "export const v = <p>it's <Lazy load={() => import('virtual:public-i18n')} /></p>;\n" });
    expect(tsx('e2e/a.spec.tsx')).toEqual(['virtual:public-i18n', 'e2e/a.spec.tsx']);
    const jsx = fixture({ 'e2e/a.spec.jsx': "export const v = <p>it's <Lazy load={import('virtual:public-i18n')} /></p>;\n" });
    expect(jsx('e2e/a.spec.jsx')).toEqual(['virtual:public-i18n', 'e2e/a.spec.jsx']);
  });

  it('follows a component a spec or e2e helper awaits, and a lazy component loader in a file Playwright loads itself', () => {
    const view = { 'src/Page.svelte': "<script>import { t } from './i18n';</script>\n", 'src/i18n.ts': "export { t } from 'virtual:public-i18n';\n" };
    const awaited = fixture({ ...view, 'e2e/a.spec.ts': "test('x', async () => { const Page = await import('../src/Page.svelte'); });\n" });
    expect(awaited('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'e2e/a.spec.ts']);
    const helper = fixture({ ...view, 'e2e/a.spec.ts': "import { mount } from './mount';\n", 'e2e/mount.ts': "export const mount = () => import('../src/Page.svelte');\n" });
    expect(helper('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'e2e/mount.ts', 'e2e/a.spec.ts']);
    const root = fixture({ ...view, 'config.ts': "export const page = () => import('./src/Page.svelte');\n" });
    expect(root('config.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'config.ts']);
    const src = fixture({ ...view, 'e2e/a.spec.ts': "import { open } from '../src/open';\n", 'src/open.ts': "export async function open() { return (await import('./Page.svelte')).default; }\n" });
    expect(src('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'src/Page.svelte', 'src/open.ts', 'e2e/a.spec.ts']);
  });

  it('follows a literal require() from a .cjs spec and import x = require() from a TypeScript one', () => {
    const cjs = fixture({ 'e2e/a.spec.cjs': "const { h } = require('./helper.cjs');\n", 'e2e/helper.cjs': "module.exports = require('../src/i18n');\n", 'src/i18n.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(cjs('e2e/a.spec.cjs')).toEqual(['virtual:public-i18n', 'src/i18n.ts', 'e2e/helper.cjs', 'e2e/a.spec.cjs']);
    const equals = fixture({ 'e2e/a.spec.ts': "import helper = require('./helper');\n", 'e2e/helper.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(equals('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'e2e/helper.ts', 'e2e/a.spec.ts']);
    const direct = fixture({ 'e2e/a.spec.cjs': "require('virtual:public-i18n');\n" });
    expect(direct('e2e/a.spec.cjs')).toEqual(['virtual:public-i18n', 'e2e/a.spec.cjs']);
    const notRequire = fixture({ 'e2e/a.spec.cjs': "const r = (x) => x;\nr('./helper.cjs');\nconst s = \"require('./helper.cjs')\";\n", 'e2e/helper.cjs': "require('virtual:public-i18n');\n" });
    expect(notRequire('e2e/a.spec.cjs')).toBeNull();
  });

  it('resolves a directory import as Playwright does: package.json main, then index with each extension it tries', () => {
    const i18n = "export { t } from 'virtual:public-i18n';\n";
    for (const index of ['index.js', 'index.ts', 'index.mts', 'index.cjs', 'index.tsx']) {
      const chain = fixture({ 'e2e/a.spec.cjs': "require('./helpers');\n", [`e2e/helpers/${index}`]: i18n });
      expect(chain('e2e/a.spec.cjs'), index).toEqual(['virtual:public-i18n', `e2e/helpers/${index}`, 'e2e/a.spec.cjs']);
    }
    const main = fixture({ 'e2e/a.spec.ts': "import './helpers';\n", 'e2e/helpers/package.json': '{"main": "lib/entry.js"}', 'e2e/helpers/lib/entry.ts': i18n });
    expect(main('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'e2e/helpers/lib/entry.ts', 'e2e/a.spec.ts']);
    const svelteModule = fixture({ 'e2e/a.spec.ts': "import { s } from './lib/store.svelte';\n", 'e2e/lib/store.svelte.ts': i18n });
    expect(svelteModule('e2e/a.spec.ts')).toEqual(['virtual:public-i18n', 'e2e/lib/store.svelte.ts', 'e2e/a.spec.ts']);
  });

  it('ignores type-only imports and exports, and imports inside comments and strings', () => {
    const chain = fixture({
      'a.ts': [
        "import type { T } from 'virtual:types';",
        "export type { U } from 'virtual:types';",
        "// import { t } from 'virtual:public-i18n';",
        "/* import('virtual:x') */",
        "const s = \"import { t } from 'virtual:public-i18n'\";",
        'export const v: T | U | string = s;',
        '',
      ].join('\n'),
    });
    expect(chain('a.ts')).toBeNull();
  });
});
