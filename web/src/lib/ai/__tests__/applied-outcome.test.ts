import { describe, it, expect } from 'vitest';
import { appliedOutcome } from '../applied-outcome';
import type { DraftFinding } from '../draft-check';

const finding = (severity: DraftFinding['severity'], text: string): DraftFinding => ({ severity, text, count: 1, elementIds: [], nodeIds: [] });
const lost = finding('error', 'stair 1 (PB→P1 from 8, 4.5): put as loads, its head on nothing for 100 % of its width');

describe('what a draft applied came to', () => {
  it('solved with nothing wrong: applied, and nothing to fix', () => {
    expect(appliedOutcome({ solvedError: null, results: true, solver: [], findings: [finding('warning', 'a slab cut round a well')] })).toEqual({ key: 'ai.applied', tone: 'success', n: 0, diagnostics: [] });
  });

  it('solved, but the model is not the building asked for: never applied and solved without saying so, and the reason goes to «Fix issues»', () => {
    const o = appliedOutcome({ solvedError: null, results: true, solver: [], findings: [lost] });
    expect(o).toMatchObject({ key: 'ai.appliedIncomplete', tone: 'warning', n: 1 });
    expect(o.diagnostics).toEqual([{ code: 'DRAFT_NOT_AS_ASKED', severity: 'error', message: lost.text }]);
  });

  it('stopped before the solver: the reason the analysis gave is what «Fix issues» sends', () => {
    const why = 'These plates have no mesh or an out-of-date one: L55. Mesh them or turn on «Mesh before analysis».';
    const o = appliedOutcome({ solvedError: why, results: false, solver: [], findings: [lost] });
    expect(o).toMatchObject({ key: 'ai.appliedNotSolved', tone: 'warning' });
    expect(o.diagnostics.map((d) => d.code)).toEqual(['ANALYSIS_REFUSED', 'DRAFT_NOT_AS_ASKED']);
    expect(o.diagnostics[0]!.message).toBe(why);
  });

  it('refused for a choice only the person can make: said, and nothing sent for the assistant to fix', () => {
    const why = 'Choose a drawing plane before analyzing this saved project.';
    const o = appliedOutcome({ solvedError: why, results: false, solver: [], findings: [], awaitsPerson: true });
    expect(o).toEqual({ key: 'ai.appliedNotSolved', tone: 'warning', n: 0, diagnostics: [] });
    expect(appliedOutcome({ solvedError: why, results: false, solver: [], findings: [lost], awaitsPerson: true }).diagnostics.map((d) => d.code)).toEqual(['DRAFT_NOT_AS_ASKED']);
  });

  it('solved with the solver\'s warnings: said, counted and sent, the solver\'s information left out', () => {
    const o = appliedOutcome({ solvedError: null, results: true, solver: [{ code: 'A', severity: 'warning', message: 'a' }, { code: 'B', severity: 'info', message: 'b' }], findings: [] });
    expect(o).toMatchObject({ key: 'ai.appliedWithIssues', n: 1 });
    expect(o.diagnostics).toEqual([{ code: 'A', severity: 'warning', message: 'a' }]);
  });

  it('solved, but the reactions are not the load the tool was told: applied, and not said as a success', () => {
    expect(appliedOutcome({ solvedError: null, results: true, solver: [], findings: [], loadDiffers: true })).toEqual({ key: 'ai.applied', tone: 'warning', n: 0, diagnostics: [] });
    expect(appliedOutcome({ solvedError: null, results: true, solver: [], findings: [], loadDiffers: false }).tone).toBe('success');
  });
});

