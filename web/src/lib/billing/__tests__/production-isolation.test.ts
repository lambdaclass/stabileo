import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '../../..');
const BILLING_ONLY = [/^components\/billing\//, /^lib\/billing\//, /^lib\/api\/(billing|spend)\.ts$/, /^admin\//, /__tests__\//];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|svelte)$/.test(name) ? [path] : [];
  });
}

describe('billing stays out of the production bundle while its switch is off', () => {
  it('no file outside billing imports billing code statically: a pruned {#if} keeps the import, and with it the store and its dictionaries', () => {
    const offenders = files(SRC)
      .map((path) => ({ path: relative(SRC, path), source: readFileSync(path, 'utf8') }))
      .filter(({ path }) => !BILLING_ONLY.some((re) => re.test(path)))
      .flatMap(({ path, source }) =>
        [...source.matchAll(/^\s*import\s+(?:(?!type\b)[^;'"]*?from\s+)?['"]([^'"]*\/billing\/[^'"]*|[^'"]*\/api\/(?:billing|spend))['"]/gm)].map((m) => `${path}: ${m[1]}`),
      );
    expect(offenders).toEqual([]);
  });
});
