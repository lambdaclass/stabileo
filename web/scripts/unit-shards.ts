import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/** The unit test files that take two minutes or more in CI, with the minutes they took in merge queue run 52936301214. */
export const SLOW_UNIT_TESTS: Readonly<Record<string, number>> = {
  'src/lib/engine/steps/__tests__/sweep.test.ts': 22.5,
  'src/lib/engine/__tests__/model-sanity-examples-1.test.ts': 19.3,
  'src/lib/engine/__tests__/model-sanity-examples-2.test.ts': 17.4,
  'src/lib/engine/__tests__/model-sanity-examples-3.test.ts': 17.2,
  'src/lib/engine/__tests__/model-sanity-examples-4.test.ts': 16.3,
  'src/lib/engine/__tests__/advanced-sweep-2d.test.ts': 12.5,
  'src/lib/templates/examples/__tests__/building-examples-slabs.test.ts': 10.5,
  'src/lib/data/__tests__/pro-examples-calculate-2.test.ts': 9.4,
  'src/lib/engine/__tests__/model-sanity-examples-5.test.ts': 9.2,
  'src/lib/templates/examples/__tests__/examples-baselines-2.test.ts': 8.8,
  'src/lib/data/__tests__/pro-examples-calculate-1.test.ts': 8.4,
  'src/lib/data/__tests__/pro-examples-calculate-3.test.ts': 8.1,
  'src/lib/templates/examples/__tests__/examples-baselines-3.test.ts': 7.5,
  'src/lib/engine/__tests__/model-sanity-examples-6.test.ts': 6.5,
  'src/lib/templates/examples/__tests__/building-examples-cores.test.ts': 5.6,
  'src/lib/store/__tests__/design-span-mesh-guard.test.ts': 4.8,
  'src/lib/templates/examples/__tests__/examples-baselines-1.test.ts': 4.4,
  'src/lib/templates/examples/__tests__/examples-baselines-4.test.ts': 4.3,
  'src/lib/section/__tests__/catalogue-tabulated-vs-computed.test.ts': 3.8,
  'src/lib/store/__tests__/analysis-validity.test.ts': 3.7,
  'src/lib/templates/examples/__tests__/building-examples.test.ts': 3.3,
  'src/lib/export/__tests__/scene-completeness.test.ts': 3.2,
  'src/lib/ai/__tests__/country-tools.test.ts': 2.8,
  'src/lib/data/__tests__/pro-examples-catalogue.test.ts': 2.7,
  'src/lib/steel-sheets/__tests__/pacing.test.ts': 2.6,
  'src/lib/templates/validation/__tests__/validation-models.test.ts': 2.6,
  'src/lib/ai/capabilities/changes/__tests__/crane.test.ts': 2.4,
  'src/lib/data/__tests__/pro-examples-calculate-bombonera.test.ts': 2.4,
  'src/lib/engine/detailing/__tests__/provisional-projections.test.ts': 2.2,
  'src/components/examples/__tests__/sweep.test.ts': 2.1,
  'src/lib/engine/detailing/__tests__/beam-emptiness-diagnostic.test.ts': 2.1,
  'src/lib/review/__tests__/sizing-beyond-family.test.ts': 2,
};

/** The shard, from 1, that runs each slow file: the longest first, each to the shard with the least work so far. */
export function slowShards(paths: string[], count: number): Map<string, number> {
  const load = Array.from({ length: count }, () => 0);
  const home = new Map<string, number>();
  for (const path of [...new Set(paths)].sort((a, b) => SLOW_UNIT_TESTS[b]! - SLOW_UNIT_TESTS[a]! || (a < b ? -1 : 1))) {
    const least = load.indexOf(Math.min(...load));
    load[least]! += SLOW_UNIT_TESTS[path]!;
    home.set(path, least + 1);
  }
  return home;
}

/** Deals the slow files by duration. Vitest deals the rest by hash, the same number to each shard, which had put four of the slow ones together. */
export class DurationSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    if (!shard) return files;
    const pathOf = (file: TestSpecification) => relative(root, file.moduleId).replaceAll('\\', '/');
    const slow = files.filter((file) => Object.hasOwn(SLOW_UNIT_TESTS, pathOf(file)));
    const home = slowShards(slow.map(pathOf), shard.count);
    const rest = await super.shard(files.filter((file) => !slow.includes(file)));
    return [...slow.filter((file) => home.get(pathOf(file)) === shard.index), ...rest];
  }
}
