import { describe, expect, it } from 'vitest';
import { bucklingFacts, envelopeFacts, influenceFacts, modalFacts, moved, peakOf } from '../study-facts';

describe('what an analysis found, in the few numbers it is judged by', () => {
  it('modal: periods and shares of the mass, the solver\'s dust read as none', () => {
    const mode = { period: 0.38104, frequency: 2.62439, massRatioX: 0.86154, massRatioY: 3.95e-31, massRatioZ: 6.4e-29 };
    expect(modalFacts({ modes: [mode], cumulativeMassRatioX: 0.86154, cumulativeMassRatioY: 2e-29, cumulativeMassRatioZ: 0 }))
      .toEqual({ modes: [{ mode: 1, periodS: 0.381, frequencyHz: 2.624, massRatioX: 0.8615, massRatioY: 0, massRatioZ: 0 }], found: 1, totalMassRatioX: 0.8615, totalMassRatioY: 0, totalMassRatioZ: 0 });
    expect(modalFacts({ modes: [mode] }, true)).toEqual({ modes: [{ mode: 1, periodS: 0.381, frequencyHz: 2.624 }], found: 1 });
  });
  it('buckling, influence lines and displacements', () => {
    expect(bucklingFacts({ modes: [{ loadFactor: 3.36512 }, { loadFactor: 4.0239 }] })).toEqual({ criticalLoadFactors: [3.365, 4.024] });
    expect(influenceFacts({ points: [{ value: 0.2 }, { value: -0.51234 }, { value: NaN }] })).toEqual({ max: 0.2, min: -0.5123, points: 2 });
    expect(influenceFacts({ points: [{ value: -0.2 }, { value: -0.5 }] })).toEqual({ max: -0.2, min: -0.5, points: 2 });
    expect(influenceFacts({ points: [] })).toEqual({ max: null, min: null, points: 0 });
    expect(peakOf([{ ux: 0.003, uz: -0.004 }, { ux: 0.001 }])).toBe(0.005);
    expect(peakOf(undefined)).toBeNull();
    expect([moved(1.99e-14), moved(0.00123456), moved(undefined)]).toEqual([0, 0.001235, null]);
  });
  it('moving loads: the largest of each force whichever its sign, and the member that has it', () => {
    const at = (max: number, min: number): { max: { value: number }; min: { value: number } } => ({ max: { value: max }, min: { value: min } });
    expect(envelopeFacts(new Map<number, Record<string, ReturnType<typeof at>>>([[1, { my: at(10, -4) }], [2, { my: at(3, -25), vz: at(1, 0) }]]))).toEqual({ my: { member: 2, value: -25 }, vz: { member: 2, value: 1 } });
  });
});
