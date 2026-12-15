import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const STORE = join(__dirname, '..');

function mentions(file: string, text: string): number {
  const code = file.endsWith('.svelte') ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n') : text;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('.svelte') ? ts.ScriptKind.TS : undefined);
  let count = 0;
  const visit = (node: ts.Node): void => {
    if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && node.text === 'combineResults3D') count++;
    ts.forEachChild(node, visit);
  };
  visit(source);
  return count;
}

function storeSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : storeSources(p);
    return /\.(?:[cm]?ts|svelte)$/.test(e.name) ? [p] : [];
  });
}

describe('case-sum.ts is the only store module that sums load cases through the engine', () => {
  it('no other store module names combineResults3D', () => {
    const files = storeSources(STORE);
    expect(files.length).toBeGreaterThan(20);
    const callers = files.filter((f) => mentions(f, readFileSync(f, 'utf8')) > 0).map((f) => relative(STORE, f));
    expect(callers).toEqual(['case-sum.ts']);
  });

  it('sees an aliased import, a namespace call, a string key and a component script, and not a comment', () => {
    expect(mentions('a.ts', "import { combineResults3D as sum } from '../engine/wasm-solver';\n")).toBe(1);
    expect(mentions('a.ts', "import * as w from '../engine/wasm-solver';\nw.combineResults3D([], new Map());\n")).toBe(1);
    expect(mentions('a.ts', "import * as w from '../engine/wasm-solver';\nw['combineResults3D']([], new Map());\n")).toBe(1);
    expect(mentions('A.svelte', "<script lang=\"ts\">import { combineResults3D } from '../engine/wasm-solver';</script>\n")).toBe(1);
    expect(mentions('a.ts', '// combineResults3D\nconst x = 1;\n')).toBe(0);
  });
});
