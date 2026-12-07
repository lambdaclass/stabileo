import { describe, expect, it } from 'vitest';
import { groundBadge } from '../badge';
import { groundSteps } from '../progress';
import { newStudy } from '../study';
import { groundProgressShare, type GroundProgress, type GroundRun } from '../../store/ground-studies.svelte';
import type { SoilInput, SoilResult } from '../engine-types';

const t = (key: string) => key;
const tp = (key: string, params: Record<string, string | number>) => `${key}:${Object.values(params).join(',')}`;
const at = (patch: Partial<GroundProgress>): GroundProgress => ({ stage: 0, stages: 3, id: 'a', kind: 'plastic', fraction: 0, factor: null, step: null, ...patch });
const input = { stages: [{ id: 'weight' }, { id: 'surcharge' }, { id: 'safety' }] } as unknown as SoilInput;
const run = (patch: Partial<GroundRun>): GroundRun => ({ key: '', status: 'done', progress: null, result: null, plan: null, extent: null, seconds: 0, startedAt: 0, ...patch });

describe('the progress of a ground analysis', () => {
  it('counts each stage the same', () => {
    expect(groundProgressShare(at({ stage: 0, fraction: 0.5 }))).toBeCloseTo(1 / 6, 9);
    expect(groundProgressShare(at({ stage: 1, fraction: 1 }))).toBeCloseTo(2 / 3, 9);
    expect(groundProgressShare(at({ stage: 2, kind: 'safety', fraction: null, factor: 1.3 }))).toBeCloseTo(2 / 3, 9);
  });

  it('names the stages in order, with the one under way and what it has got to', () => {
    const study = newStudy('slope', 1, 'Slope', 'Layer');
    const before = groundSteps(study, input, null, t, tp);
    expect(before.map((s) => s.state)).toEqual(['next', 'next', 'next']);
    const loading = groundSteps(study, input, at({ stage: 1, fraction: 0.62 }), t, tp);
    expect(loading.map((s) => s.state)).toEqual(['done', 'now', 'next']);
    expect(loading[1]!.note).toBe('62 %');
    const searching = groundSteps(study, input, at({ stage: 2, kind: 'safety', fraction: null, factor: 1.318 }), t, tp);
    expect(searching.map((s) => s.state)).toEqual(['done', 'done', 'now']);
    expect(searching[2]!.note).toBe('ground.progress.holds:1.32');
  });
});

describe('what a study last answered, in a few characters', () => {
  const result = (factors: number[]) => ({ stages: factors.map((factor) => ({ ran: true, completed: true, safety: { factor } })) }) as unknown as SoilResult;

  it('is the least factor of safety, marked when the ground does not stand', () => {
    expect(groundBadge(run({ result: result([1.8, 1.42]) }))).toEqual({ text: 'FS 1.42', state: 'ok' });
    expect(groundBadge(run({ result: result([0.93]) }))).toEqual({ text: 'FS 0.93', state: 'bad' });
  });

  it('says the stage a running analysis is on, and nothing for a study not analysed', () => {
    expect(groundBadge(run({ status: 'running', progress: at({ stage: 1 }) }))).toEqual({ text: '2/3', state: 'busy' });
    expect(groundBadge(run({ status: 'failed' }))).toEqual({ text: '!', state: 'bad' });
    expect(groundBadge(null)).toEqual({ text: '', state: 'none' });
  });
});
