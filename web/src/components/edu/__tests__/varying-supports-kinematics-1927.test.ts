import { beforeAll, expect, it } from 'vitest';
import { initSolver } from '../../../lib/engine/wasm-solver';
import { getExerciseSpecs } from '../exercise-data';
import { questionKeys } from '../exercise-questions';
import { variantOf } from '../exercise-variant';

beforeAll(async () => { await initSolver(); });

it('frame-varying-supports classifies every support combination it can deal', () => {
  const spec = getExerciseSpecs().find((s) => s.id === 'frame-varying-supports')!;
  const expected: Record<string, { classification: string; degree?: number }> = {
    'pinned/rollerX': { classification: 'isostatic' },
    'fixed/rollerX': { classification: 'hyperstatic', degree: 1 },
    'pinned/pinned': { classification: 'hyperstatic', degree: 1 },
    'fixed/pinned': { classification: 'hyperstatic', degree: 2 },
  };
  const seen = new Set<string>();
  for (let seed = 1; seed <= 400 && seen.size < 4; seed++) {
    const v = variantOf(spec, seed);
    const combo = v.model.supports.map((s) => s.type).join('/');
    seen.add(combo);
    const want = expected[combo]!;
    expect(v.kinematicQuestion?.classification, combo).toBe(want.classification);
    if (want.degree !== undefined) expect(v.kinematicQuestion?.degree, combo).toBe(want.degree);
    expect(questionKeys(v).includes('kd'), combo).toBe(want.classification === 'hyperstatic');
  }
  expect([...seen].sort()).toEqual(Object.keys(expected).sort());
});
