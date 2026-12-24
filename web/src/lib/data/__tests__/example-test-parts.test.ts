import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BASELINE_PARTS, baselineExamples, baselinePart } from '../../templates/examples/__tests__/examples-baselines-fixture';
import { EXAMPLE_PARTS } from '../../engine/__tests__/model-sanity-fixture';
import { CALCULATE_PARTS, calculatedExamples, calculatePart } from './pro-examples-calculate';

const parts = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const files = (dir: string, name: string) => readdirSync(dir).filter((f) => new RegExp(`^${name}-\\d+\\.test\\.ts$`).test(f)).sort();

describe('the example suites split in files', () => {
  it('take every example once', () => {
    expect(parts(BASELINE_PARTS).flatMap(baselinePart).sort()).toEqual([...baselineExamples].sort());
    expect(parts(CALCULATE_PARTS).flatMap(calculatePart).map((e) => e.id).sort()).toEqual(calculatedExamples.map((e) => e.id).sort());
  });

  it.each([
    ['src/lib/templates/examples/__tests__', 'examples-baselines', BASELINE_PARTS],
    ['src/lib/data/__tests__', 'pro-examples-calculate', CALCULATE_PARTS],
    ['src/lib/engine/__tests__', 'model-sanity-examples', EXAMPLE_PARTS],
  ])('%s has one %s file per part', (dir, name, count) => {
    expect(files(dir, name)).toEqual(parts(count).map((k) => `${name}-${k}.test.ts`));
  });
});
