import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative, sep } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../../../..');
const E2E = join(WEB, 'e2e');
const PLAYWRIGHT_TEST = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

type Import = { spec: string; loader: boolean };

const isLoaderThunk = (call: ts.Node): boolean => ts.isArrowFunction(call.parent) && call.parent.body === call;

function runtimeImports(file: string): Import[] {
  const text = readFileSync(file, 'utf8');
  const code = file.endsWith('.svelte') ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n') : text;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, /\.[cm]?jsx?$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const specs: Import[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, loader: false });
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, loader: false });
    else if (ts.isImportEqualsDeclaration(node) && !node.isTypeOnly && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteralLike(node.moduleReference.expression)) specs.push({ spec: node.moduleReference.expression.text, loader: false });
    else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) specs.push({ spec: node.arguments[0].text, loader: isLoaderThunk(node) });
      else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') specs.push({ spec: node.arguments[0].text, loader: isLoaderThunk(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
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
    for (const { spec, loader } of runtimeImports(file)) {
      if (spec.startsWith('virtual:')) {
        const chain = [spec, file];
        for (let f = parent.get(file); f; f = parent.get(f)) chain.push(f);
        return chain.map((x) => (x.startsWith('virtual:') ? x : relative(root, x)));
      }
      if (!spec.startsWith('.') || (browserOnly && loader && spec.endsWith('.svelte'))) continue;
      const next = resolve(file, spec);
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

  it('does not follow a lazy component loader in a browser module a spec imports, which Playwright never calls, but follows a lazy module import and a component imported eagerly', () => {
    const chain = fixture({
      'e2e/tools.spec.ts': "import { page } from '../registry';\n",
      'registry.ts': "export const page = () => import('./Page.svelte');\nexport const lib = () => import('./lib');\n",
      'Page.svelte': "<script>import { t } from './i18n';</script>\n",
      'i18n.ts': "export { t } from 'virtual:public-i18n';\n",
      'lib.ts': "export const x = 1;\n",
    });
    expect(chain('e2e/tools.spec.ts')).toBeNull();
    const lazy = fixture({ 'a.ts': "export const f = () => import('./i18n');\n", 'i18n.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(lazy('a.ts')).toEqual(['virtual:public-i18n', 'i18n.ts', 'a.ts']);
    const eager = fixture({ 'a.ts': "import Page from './Page.svelte';\nexport default Page;\n", 'Page.svelte': '<script lang="ts">\n  import { t } from \'virtual:public-i18n\';\n</script>\n<p>{t(\'x\')}</p>\n' });
    expect(eager('a.ts')).toEqual(['virtual:public-i18n', 'Page.svelte', 'a.ts']);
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
