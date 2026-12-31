import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TestSpecification, Vitest } from 'vitest/node';
import { DurationSequencer, SLOW_UNIT_TESTS, slowShards } from '../unit-shards';

const ROOT = resolve(import.meta.dirname, '../..');
const SLOW = Object.keys(SLOW_UNIT_TESTS);
const specs = (paths: string[]) => paths.map((path) => ({ moduleId: resolve(ROOT, path) }) as TestSpecification);
const deal = (files: TestSpecification[], index: number, count: number) =>
  new DurationSequencer({ config: { root: ROOT, shard: { index, count } } } as unknown as Vitest).shard(files);

describe('unit test shards', () => {
  it('every slow file is one that exists', () => {
    expect(SLOW.filter((path) => !existsSync(resolve(ROOT, path)))).toEqual([]);
  });

  it.each([1, 4, 8, 11])('every file runs in exactly one of %i shards, whatever order they are listed in', async (count) => {
    const files = specs([...SLOW, ...Array.from({ length: 301 }, (_, i) => `src/lib/a/__tests__/case-${i}.test.ts`)]);
    const dealt = await Promise.all(Array.from({ length: count }, (_, i) => deal(i % 2 ? [...files].reverse() : files, i + 1, count)));
    expect(dealt.flat().map((f) => f.moduleId).sort()).toEqual(files.map((f) => f.moduleId).sort());
  });

  it('no shard of the eight gets much more slow work than another', () => {
    const load = Array.from({ length: 8 }, () => 0);
    for (const [path, shard] of slowShards(SLOW, 8)) load[shard - 1]! += SLOW_UNIT_TESTS[path]!;
    expect(Math.max(...load) - Math.min(...load)).toBeLessThan(4);
  });

  it('a run of files with none of the slow ones is dealt too', async () => {
    const files = specs(['src/a.test.ts', 'src/b.test.ts', 'src/c.test.ts']);
    expect((await Promise.all([deal(files, 1, 2), deal(files, 2, 2)])).flat()).toHaveLength(3);
  });
});
