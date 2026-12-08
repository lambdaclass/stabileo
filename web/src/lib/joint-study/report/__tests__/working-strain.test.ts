import { describe, expect, it } from 'vitest';
import { rowOf } from '../working';
import type { FeCaseResult, FeCheck, FeJointGeometry, FeJointInput } from '../../../connection/fe/types';

const tr = (key: string, params?: Record<string, string | number>) => (params ? `${key}(${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(',')})` : key);
const context = (result?: FeCaseResult) => ({ input: {} as FeJointInput, geometry: {} as FeJointGeometry, label: (p: string) => p, tr, fmt: (v: number, d: number) => v.toFixed(d), ...(result ? { result } : {}) });
const check: FeCheck = { part: 'p', kind: 'plateStrain', demand: 0.02, capacity: 0.05, ratio: 0.4, decides: true };
const result = (peak: number) => ({ analysis: { plates: [{ id: 'p', maxPlasticStrain: peak, strainLength: 0.012 }], welds: [] } }) as unknown as FeCaseResult;

describe('the working of a strain check', () => {
  it('holds the strain averaged over its length to the limit and gives the peak apart, for information', () => {
    const row = rowOf(check, context(result(0.09)));
    expect(row.formula).toBe('εPl,m ≤ εlim');
    expect((row.inputs ?? []).map((i) => i.symbol)).toEqual(['εPl,m', 'εlim', 'Lm']);
    expect((row.inputs ?? [])[2]!.value).toBeCloseTo(12, 9);
    expect((row.derivation ?? []).some((l) => l.startsWith('jointReport.working.averagedPlate(length=12.0'))).toBe(true);
    expect((row.derivation ?? []).some((l) => l.startsWith('jointReport.working.peakStrain(peak=9.000'))).toBe(true);
    expect(row.ratio).toBe(0.4);
  });

  it('says nothing of a peak no higher than the average, nor of a length it was not given', () => {
    expect((rowOf(check, context(result(0.02))).derivation ?? []).some((l) => l.includes('peakStrain'))).toBe(false);
    const bare = rowOf(check, context());
    expect((bare.inputs ?? []).map((i) => i.symbol)).toEqual(['εPl,m', 'εlim']);
  });
});
