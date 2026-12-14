import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Only the hook module contains these. orientationSuspectCount also ships in the design toolbar.
export const HOOK_MARKERS = ['__stabileoActions', 'canvasInkRatio', 'e2eQueryEnabled'];

export function bundleScripts(outDir: string): string[] {
  const assets = resolve(outDir, 'assets');
  return readdirSync(assets).filter(f => f.endsWith('.js')).map(f => readFileSync(resolve(assets, f), 'utf8'));
}

export function checkE2eHooks(outDir: string): void {
  const scripts = bundleScripts(outDir);
  const js = scripts.join('');
  assert(js.length > 10_000, 'the build must produce JavaScript assets');
  for (const marker of HOOK_MARKERS) {
    assert(js.includes(marker), `e2e bundle must contain "${marker}"`);
  }
  const entry = scripts.find(text => text.includes('stabileo-app-ready'));
  assert(entry, 'missing application entry');
  const ast = ts.createSourceFile('entry.js', entry, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  function checkTopLevel(node: ts.Node) {
    if (ts.isFunctionLike(node)) return;
    assert(!ts.isAwaitExpression(node), 'entry must finish evaluating before lazy chunks that import it');
    ts.forEachChild(node, checkTopLevel);
  }
  checkTopLevel(ast);
  // Vite must not rewrite the named loader namespace into a default-only import.
  assert.doesNotMatch(entry, /const\{default:\w+\}=await import\("\.\/load-app-/);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) checkE2eHooks(process.argv[2]);
