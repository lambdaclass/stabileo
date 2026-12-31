import { describe, expect, it } from 'vitest';
import { appliedOutcome } from '../applied-outcome';

const solved = { solvedError: null, results: true, solver: [], findings: [] } as const;

describe('a model applied that is not what the message states', () => {
  it('is not said as a success', () => {
    expect(appliedOutcome({ ...solved, requestDiffers: true })).toMatchObject({ key: 'ai.applied', tone: 'warning' });
    expect(appliedOutcome({ ...solved, requestDiffers: false })).toMatchObject({ key: 'ai.applied', tone: 'success' });
  });

  it('what the solver says of it still comes first', () => {
    const warned = appliedOutcome({ ...solved, solver: [{ code: 'X', severity: 'warning', message: 'm' }], requestDiffers: true });
    expect(warned.key).toBe('ai.appliedWithIssues');
    expect(appliedOutcome({ ...solved, results: false, solvedError: 'no', requestDiffers: true }).key).toBe('ai.appliedNotSolved');
  });
});
