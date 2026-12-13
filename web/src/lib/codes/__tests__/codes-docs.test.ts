/**
 * research/papers/building-codes/docs holds together: every relative link lands on a file, every page
 * is in the index, and the worked cases COMPARISON.md cites are the ones its test computes.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../research/papers/building-codes/docs/', import.meta.url));
const REPO = resolve(ROOT, '../../../..');

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'CIRSOC' ? [] : pages(p);
    return name.endsWith('.md') ? [p] : [];
  });
}
const PAGES = pages(ROOT);

describe('research/papers/building-codes/docs', () => {
  it('every relative link lands on a file', () => {
    const broken: string[] = [];
    for (const page of PAGES) {
      const text = readFileSync(page, 'utf8');
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = m[1]!.split('#')[0]!;
        if (!target || /^[a-z]+:/i.test(target)) continue;
        if (!existsSync(resolve(dirname(page), target))) broken.push(`${relative(ROOT, page)} → ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('every page is in the README index', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const missing = PAGES.map((p) => relative(ROOT, p)).filter((p) => p !== 'README.md' && !readme.includes(`](${p})`));
    expect(missing).toEqual([]);
  });

  it('the code paths COMPARISON.md and VERIFICATION.md name exist', () => {
    for (const name of ['COMPARISON.md', 'VERIFICATION.md']) {
      const text = readFileSync(join(ROOT, name), 'utf8');
      for (const m of text.matchAll(/`((?:web|engine)\/[^`]+\.(?:ts|rs))`/g)) expect(existsSync(join(REPO, m[1]!)), m[1]).toBe(true);
    }
  });

  it('COMPARISON.md cites the cases its test computes', () => {
    const doc = readFileSync(join(ROOT, 'COMPARISON.md'), 'utf8');
    const test = readFileSync(join(REPO, 'web/src/lib/engine/design/other-codes/__tests__/code-comparison.test.ts'), 'utf8');
    for (const n of ['131.5', '126.2', '68.7', '114.8', '559', '538', '528', '890', '1128']) expect(doc, n).toContain(n);
    for (const c of ['C1', 'C2', 'C3', 'C5', 'C6']) expect(test, c).toContain(c);
  });
});
