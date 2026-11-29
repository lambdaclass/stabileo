import { expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { caseReduction } from '../../../engine/loads/case-reduction';
import { frame, planInput } from '../../__tests__/family-plan-helpers';
import { ASCE7_LOADS } from '../family';
import { reduceAsce7 } from '../live-loads';

const occupancy = ASCE7_LOADS.occupancy('offices')!;
const lo = occupancy.uniformKNm2!;
const base = { loKNm2: lo, elementKind: 'other' as const, floorsSupported: 1, passengerGarage: false, publicAssembly: false, noReduction: false, tributaryAreaM2: 80 };
const ratioFor = (at: number) => Math.max(0.5, Math.min(1, 0.25 + 4.57 / Math.sqrt(at)));

it.skip.each([4, 5.01, 10, undefined, NaN, -2])('known wrong result: #2670 ASCE one-way slab span %s controls the automatic and manual reduction', spanM => {
  const slab = { kind: 'oneWay' as const, spanM };
  const at = Math.min(80, 1.5 * (spanM ?? 0) ** 2);
  const expected = spanM && spanM > 0 && at >= 400 * 0.3048 ** 2 ? ratioFor(at) : 1;
  expect(reduceAsce7({ ...base, slab }).lKNm2 / lo).toBeCloseTo(expected, 12);
  expect(caseReduction(ASCE7_LOADS, { ...base, occupancy, slab })?.ratio).toBeCloseTo(expected, 12);
});

it.skip('known wrong result: #2670 unclassified KLL-one cases need slab evidence, and identified two-way slabs retain their reduction', () => {
  expect(reduceAsce7(base).lKNm2).toBe(lo);
  expect(reduceAsce7({ ...base, slab: { kind: 'other' } }).lKNm2 / lo).toBeCloseTo(ratioFor(80), 12);
  expect(reduceAsce7({ ...base, elementKind: 'interiorBeam' }).lKNm2).toBeLessThan(lo);
});

it.skip.each([undefined, 4, 10])('known wrong result: #2670 generated one-way slab loads on a four-metre carrier use the specified slab span %s', slabSpanM => {
  const input = planInput('us', { model: frame(2, 4), tributaryWidth: 20, reductionElementKind: 'other', applyLiveReduction: true, gravity: { mode: 'width', slab: 'oneWay', slabSpanM } });
  const loads = (p: LoadPlanInput) => buildLoadPlan(p).distributed.filter(l => l.caseType === 'L').map(l => l.q);
  const raw = loads({ ...input, applyLiveReduction: false });
  const reduced = loads(input);
  expect(raw.length).toBeGreaterThan(0);
  expect(reduced).toHaveLength(raw.length);
  const expected = slabSpanM === 10 ? ratioFor(80) : 1;
  for (const [i, q] of reduced.entries()) expect(q / raw[i]!).toBeCloseTo(expected, 12);
});
