import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const AI = join(__dirname, '..');
/** Only functions cross between these two, read once both are loaded. */
const HARMLESS = [['knowledge/design-review.ts', 'knowledge/plan-sizes.ts']];

const filesIn = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? (name === '__tests__' ? [] : filesIn(path)) : name.endsWith('.ts') ? [path] : [];
});

function valuesImportedBy(file: string): string[] {
  const out: string[] = [];
  for (const [, clause, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)([^;'"]*?)\s*from\s+'(\.[^']+)'/gm)) {
    const names = /^\{([^}]*)\}$/.exec(clause!.trim())?.[1]?.split(',').map((x) => x.trim()).filter(Boolean);
    if (names?.length && names.every((x) => x.startsWith('type '))) continue;
    const base = resolve(dirname(file), from!);
    const hit = [`${base}.ts`, `${base}.svelte.ts`, join(base, 'index.ts')].find((c) => existsSync(c));
    if (hit?.startsWith(AI)) out.push(hit);
  }
  return out;
}

it('no module of the assistant is loaded by way of itself: the browser reads such a circle in another order, and the app does not start', () => {
  const graph = new Map(filesIn(AI).map((f) => [f, valuesImportedBy(f)]));
  const circles = new Set<string>();
  const seen = new Map<string, 'open' | 'done'>(), path: string[] = [];
  const visit = (file: string): void => {
    if (seen.get(file) === 'done') return;
    if (seen.get(file) === 'open') { circles.add(path.slice(path.indexOf(file)).map((f) => relative(AI, f)).sort().join(' ')); return; }
    seen.set(file, 'open');
    path.push(file);
    for (const next of graph.get(file) ?? []) visit(next);
    path.pop();
    seen.set(file, 'done');
  };
  for (const file of graph.keys()) visit(file);
  expect(graph.size).toBeGreaterThan(80);
  expect([...circles].filter((c) => !HARMLESS.some((h) => h.join(' ') === c))).toEqual([]);
});
