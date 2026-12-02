import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../../../..');
const E2E = join(WEB, 'e2e');
const PLAYWRIGHT_TEST = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

type Import = { spec: string; dynamic: boolean };

function runtimeImports(file: string): Import[] {
  const text = readFileSync(file, 'utf8');
  const code = file.endsWith('.svelte') ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n') : text;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const specs: Import[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, dynamic: false });
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specs.push({ spec: node.moduleSpecifier.text, dynamic: false });
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) specs.push({ spec: node.arguments[0].text, dynamic: true });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return specs;
}

function resolve(from: string, spec: string): string | null {
  const p = normalize(join(dirname(from), spec));
  const stem = p.replace(/\.(?:[cm]?js)$/, '');
  const tsOf = p.endsWith('.mjs') ? [`${stem}.mts`] : p.endsWith('.cjs') ? [`${stem}.cts`] : p.endsWith('.js') ? [`${stem}.ts`] : [];
  for (const c of [p, ...tsOf, `${p}.ts`, `${p}.js`, `${p}.svelte.ts`, join(p, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

function virtualChain(start: string, root = WEB): string[] | null {
  const parent = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    for (const { spec, dynamic } of runtimeImports(file)) {
      if (spec.startsWith('virtual:')) {
        const chain = [spec, file];
        for (let f = parent.get(file); f; f = parent.get(f)) chain.push(f);
        return chain.map((x) => (x.startsWith('virtual:') ? x : relative(root, x)));
      }
      if (!spec.startsWith('.') || (dynamic && spec.endsWith('.svelte'))) continue;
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
  return (name) => virtualChain(join(dir, name), dir);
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

  it('does not follow a lazy component import, which Playwright never loads, but follows a lazy module import and a component imported eagerly', () => {
    const chain = fixture({
      'registry.ts': "export const page = () => import('./Page.svelte');\nexport const lib = () => import('./lib');\n",
      'Page.svelte': "<script>import { t } from './i18n';</script>\n",
      'i18n.ts': "export { t } from 'virtual:public-i18n';\n",
      'lib.ts': "export const x = 1;\n",
    });
    expect(chain('registry.ts')).toBeNull();
    const lazy = fixture({ 'a.ts': "export const f = () => import('./i18n');\n", 'i18n.ts': "export { t } from 'virtual:public-i18n';\n" });
    expect(lazy('a.ts')).toEqual(['virtual:public-i18n', 'i18n.ts', 'a.ts']);
    const eager = fixture({ 'a.ts': "import Page from './Page.svelte';\nexport default Page;\n", 'Page.svelte': '<script lang="ts">\n  import { t } from \'virtual:public-i18n\';\n</script>\n<p>{t(\'x\')}</p>\n' });
    expect(eager('a.ts')).toEqual(['virtual:public-i18n', 'Page.svelte', 'a.ts']);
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
