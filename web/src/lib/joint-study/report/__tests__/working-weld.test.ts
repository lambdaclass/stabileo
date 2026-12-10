import { describe, expect, it } from 'vitest';
import { rowOf } from '../working';
import type { FeCaseResult, FeCheck, FeJointGeometry, FeJointInput } from '../../../connection/fe/types';

const tr = (key: string, params?: Record<string, string | number>) => (params ? `${key}(${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(',')})` : key);
const input = (peak = false) => ({ welds: { throat: 0.005, strength: 217e3, criterion: 'aisc' }, options: peak ? { weldStress: 'peak' } : {} }) as unknown as FeJointInput;
const context = (inputs: FeJointInput, result?: FeCaseResult) => ({ input: inputs, geometry: {} as FeJointGeometry, label: (p: string) => p, tr, fmt: (v: number, d: number) => v.toFixed(d), ...(result ? { result } : {}) });
const stress: FeCheck = { part: 'w', kind: 'weldStress', demand: 130e3, capacity: 217e3, ratio: 0.6, decides: false };
const result = { analysis: { plates: [], welds: [{ id: 'w', segment: 0.021, segmentUtilization: 0.6, peakUtilization: 0.86 }] } } as unknown as FeCaseResult;

describe('the working of a weld stress check', () => {
  it('gives the segment the stress is averaged over, and the peak at a point for information', () => {
    const row = rowOf(stress, context(input(), result));
    expect((row.inputs ?? []).map((i) => i.symbol)).toContain('Ls');
    expect((row.inputs ?? []).find((i) => i.symbol === 'Ls')!.value).toBeCloseTo(21, 9);
    expect((row.derivation ?? []).some((l) => l.startsWith('jointReport.working.weldSegment(length=21.0'))).toBe(true);
    expect((row.derivation ?? []).some((l) => l.startsWith('jointReport.working.weldPeak(peak=186.6'))).toBe(true);
    expect(row.ratio).toBe(0.6);
  });

  it('says nothing of segments when the peak was asked for', () => {
    const row = rowOf(stress, context(input(true), result));
    expect((row.inputs ?? []).map((i) => i.symbol)).not.toContain('Ls');
    expect((row.derivation ?? []).some((l) => l.includes('weldSegment') || l.includes('weldPeak'))).toBe(false);
  });

  it('holds the stress normal to the throat to its own limit', () => {
    const row = rowOf({ part: 'w', kind: 'weldNormal', demand: 300e3, capacity: 352.8e3, ratio: 300 / 352.8, decides: true }, context(input(), result));
    expect(row.formula).toBe('|σ⊥| ≤ 0,9·fu/γM2');
    expect(row.demand).toBeCloseTo(300, 9);
    expect(row.capacity).toBeCloseTo(352.8, 9);
    expect(row.status).not.toBe('fail');
  });
});
