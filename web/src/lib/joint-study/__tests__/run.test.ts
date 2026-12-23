import { describe, expect, it } from 'vitest';
import { explainFailure, jointBadge, jointRunShare, type JointRun } from '../run';
import type { FeCaseResult } from '../../connection/fe/types';

const tp = (key: string, params: Record<string, string>) => `${key}(${Object.values(params).join('|')})`;
const label = (part: string) => `[${part}]`;
const result = (loadFactor: number, utilization: number, passes: boolean) => ({ id: 'c', analysis: { loadFactor }, utilization, passes }) as unknown as FeCaseResult;
const run = (patch: Partial<JointRun>): JointRun => ({ key: '', status: 'done', geometry: null, cases: [], under: [], seconds: 0, startedAt: 0, ...patch });

describe('what the engine says of a joint it cannot analyse', () => {
  it('is a clash of parts when a weld lands on a hole or past an edge, naming them to show them', () => {
    const e = explainFailure('Weld "gusset~4>m2/topFlange#2" runs off the edge of plate "m2/topFlange"', label, tp);
    expect(e).toEqual({ text: 'jointStudy.clash.weld([gusset~4]|[m2/topFlange])', parts: ['gusset~4', 'm2/topFlange', 'm2/topFlange'] });
  });

  it('is a plate that does not lie where it is to be welded, or a bolt along a plate', () => {
    expect(explainFailure('Weld "w": the edge of plate "tab" does not lie on plate "m3/web"', label, tp).parts).toEqual(['tab', 'm3/web']);
    expect(explainFailure('Bolt "b0" must cross plate "tab", not run along it', label, tp).text).toBe('jointStudy.clash.bolt([tab])');
  });

  it('is said as it came for anything else', () => {
    expect(explainFailure('Singular', label, tp)).toEqual({ text: 'jointFe.failed(Singular)', parts: [] });
  });
});

describe('an analysis of a joint as it runs', () => {
  it('is as far on as its combinations, each counting the same', () => {
    expect(jointRunShare(run({ cases: [result(1, 0.5, true), null], under: [null, { multiple: 1.25, upTo: 2.5 }] }))).toBeCloseTo(0.75, 12);
    expect(jointRunShare(run({ cases: [null, null], under: [null, null] }))).toBe(0);
  });

  it('is named in a few characters by the combination that decides', () => {
    expect(jointBadge(run({ status: 'running', cases: [result(1, 0.5, true), null], under: [null, null] }))).toEqual({ text: '50 %', state: 'busy' });
    expect(jointBadge(run({ cases: [result(1, 0.42, true), result(1, 0.81, true)] }))).toEqual({ text: 'η 0.81', state: 'ok' });
    expect(jointBadge(run({ cases: [result(0.7, 1.4, false)] }))).toEqual({ text: '70 %', state: 'bad' });
    expect(jointBadge(run({ status: 'failed' }))).toEqual({ text: '!', state: 'bad' });
    expect(jointBadge(null)).toEqual({ text: '', state: 'none' });
  });
});
