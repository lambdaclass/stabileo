import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB = join(__dirname, '../../../..');
const E2E = join(WEB, 'e2e');
const RUNTIME_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gm;

function resolve(from: string, spec: string): string | null {
  const p = normalize(join(dirname(from), spec));
  for (const c of [p, `${p}.ts`, `${p}.js`, `${p}.svelte.ts`, join(p, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

function virtualChain(start: string): string[] | null {
  const parent = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    for (const m of readFileSync(file, 'utf8').matchAll(RUNTIME_IMPORT)) {
      const spec = m[1]!;
      if (spec.startsWith('virtual:')) {
        const chain = [spec, file];
        for (let f = parent.get(file); f; f = parent.get(f)) chain.push(f);
        return chain.map((x) => (x.startsWith('virtual:') ? x : relative(WEB, x)));
      }
      if (!spec.startsWith('.')) continue;
      const next = resolve(file, spec);
      if (next && !parent.has(next)) { parent.set(next, file); queue.push(next); }
    }
  }
  return null;
}

const specsAndHelpers = (): string[] => readdirSync(E2E).filter((n) => n.endsWith('.ts')).map((n) => join(E2E, n));

describe('E2E specs load in Playwright', () => {
  it('no spec or helper reaches a Vite virtual module through its runtime imports', () => {
    const broken = specsAndHelpers().flatMap((f) => { const c = virtualChain(f); return c ? [c.join(' <- ')] : []; });
    expect(broken).toEqual([]);
  });

  it('finds the chain through the app i18n store, the way the reinforcement sheets spec reached it', () => {
    expect(virtualChain(join(WEB, 'src/lib/rc-sheets/line-charts.ts'))).toEqual([
      'virtual:public-i18n', 'src/lib/i18n/store.svelte.ts', 'src/lib/i18n/index.ts', 'src/lib/rc-sheets/bars.ts', 'src/lib/rc-sheets/line-charts.ts',
    ]);
  });
});
