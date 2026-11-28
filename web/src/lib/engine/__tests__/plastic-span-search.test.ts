import { expect, it } from 'vitest';
import { bendingStretches, interiorMinimum } from '../plastic/span-peaks';

it.skip('known wrong result: #758 — retains a finite yield factor between infeasible probes', () => {
  for (const peak of [0.49, 0.5, 0.51]) {
    const moment = (t: number) => 1 - 100 * (t - peak) ** 2;
    const result = interiorMinimum(t => moment(t) > 0 ? 1 / moment(t) : Infinity, t => t - peak, 0, 1, 2);
    expect(result?.value).toBe(1);
    expect(result?.t).toBeCloseTo(peak, 12);
  }
  expect(interiorMinimum(() => Infinity, () => 0, 0, 1, 2)).toBeNull();
});

it.skip('known wrong result: #758 — splits the stretch at the affine load zero', () => {
  const spans = bendingStretches([{ type: 'distributed', data: { elementId: 1, qI: -2, qJ: 8 } }], 1, 10);
  expect(spans).toEqual([{ t0: 0, t1: 0.2, loaded: true }, { t0: 0.2, t1: 1, loaded: true }]);
});
