import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
/** Pairs whose modules only call each other once both are loaded. */
const ADMITTED = ['column-row.ts column-stack.ts', 'ec2/beam-report.ts ec2/beam-row.ts'];

const sources = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (statSync(p).isDirectory()) return f === '__tests__' ? [] : sources(p);
  return p.endsWith('.ts') ? [p] : [];
});

const onlyTypes = (names: string): boolean => {
  const inner = /^\{([\s\S]*)\}\s*$/.exec(names.trim());
  return !!inner && inner[1]!.split(',').every((x) => !x.trim() || x.trim().startsWith('type '));
};

function importsOf(file: string): string[] {
  return [...readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)from\s+['"](\.[^'"]+)['"]/gm)].flatMap((m) => {
    if (onlyTypes(m[1]!)) return [];
    const base = normalize(join(dirname(file), m[2]!));
    const at = [`${base}.ts`, join(base, 'index.ts')].find((p) => existsSync(p));
    return at?.startsWith(ROOT) ? [at] : [];
  });
}

/** Tarjan's strongly connected components of more than one module. */
function cycles(graph: Map<string, string[]>): string[][] {
  const index = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], out: string[][] = [];
  const visit = (v: string): void => {
    index.set(v, index.size);
    low.set(v, index.get(v)!);
    stack.push(v);
    for (const w of graph.get(v) ?? []) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (stack.includes(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) !== index.get(v)) return;
    const part = stack.splice(stack.indexOf(v));
    if (part.length > 1) out.push(part);
  };
  for (const v of graph.keys()) if (!index.has(v)) visit(v);
  return out;
}

describe('the modules of the concrete sheets', () => {
  it('load in any order: none waits for itself through its imports', () => {
    const files = sources(ROOT);
    expect(files.length).toBeGreaterThan(100);
    const found = cycles(new Map(files.map((f) => [f, importsOf(f)]))).map((c) => c.map((f) => relative(ROOT, f)).sort().join(' ')).sort();
    expect(found).toEqual(ADMITTED);
  });

  it('a cycle is found through any number of modules', () => {
    expect(cycles(new Map([['a', ['b']], ['b', ['c']], ['c', ['a']], ['d', ['a']]])).map((c) => c.sort())).toEqual([['a', 'b', 'c']]);
    expect(cycles(new Map([['a', ['b']], ['b', []], ['d', ['a']]]))).toEqual([]);
  });
});
