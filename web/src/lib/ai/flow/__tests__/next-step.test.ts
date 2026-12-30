import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import '../../../store/index';
import type { SeniorItem, SeniorReview, SeniorStatus } from '../../../review/senior-review';
import { nextSteps, reviewFacts, UNREAD, type FlowState, type ReviewFacts } from '../next-step';

const review = (items: Array<[string, SeniorStatus]>): SeniorReview => ({ items: items.map(([key, status]): SeniorItem => ({ key, status, title: key })), steelKg: null, planAreaM2: null });
const NONE: ReviewFacts = { toFix: 0, fails: false, steelFails: false, light: { steel: false, concrete: false }, partial: false, stale: false };
const state = (s: Partial<FlowState>): FlowState => ({ hasModel: true, busy: false, solverIssues: 0, applied: false, review: null, ...s });
const ids = (s: Partial<FlowState>) => nextSteps(state(s)).map((x) => x.id);

describe('what is offered next', () => {
  it('goes in order: a model applied is reviewed, a review is corrected, the correction is reviewed again', () => {
    expect(ids({ applied: true })).toEqual(['review']);
    expect(ids({ review: { ...NONE, toFix: 3 } })).toEqual(['fix']);
    expect(ids({ review: { ...NONE, toFix: 3 }, applied: true })).toEqual(['review']);
    expect(ids({ review: NONE })).toEqual([]);
  });

  it('keeps the correction on hand after the model is edited, beside a fresh review', () => {
    expect(ids({ review: { ...NONE, toFix: 2, stale: true } })).toEqual(['fix', 'review-again']);
    expect(ids({ review: { ...NONE, partial: true } })).toEqual(['review-again']);
  });

  it('offers one correction for all of it, the profiles included', () => {
    expect(nextSteps(state({ review: { ...NONE, toFix: 4, steelFails: true } }))).toEqual([{ id: 'fix', n: 4, primary: true }]);
  });

  it('offers to lighten a model where nothing fails, after what there is to look at', () => {
    const light = { steel: true, concrete: true };
    expect(ids({ review: { ...NONE, light } })).toEqual(['lighten', 'shrink']);
    expect(ids({ review: { ...NONE, light, toFix: 1 } })).toEqual(['fix', 'lighten', 'shrink']);
    expect(ids({ review: { ...NONE, light, toFix: 1, fails: true } })).toEqual(['fix']);
    expect(ids({ review: { ...NONE, light, toFix: 1, steelFails: true } })).toEqual(['fix']);
  });

  it('puts what the engine refused before the review', () => {
    expect(ids({ solverIssues: 2, applied: true })).toEqual(['fix-solver', 'review']);
  });

  it('never leaves the person without a way on, nor with two filled buttons, nor offers anything while busy', () => {
    const facts = fc.record({ toFix: fc.nat(5), fails: fc.boolean(), steelFails: fc.boolean(), light: fc.record({ steel: fc.boolean(), concrete: fc.boolean() }), partial: fc.boolean(), stale: fc.boolean() });
    fc.assert(fc.property(fc.record({ hasModel: fc.boolean(), busy: fc.boolean(), solverIssues: fc.nat(3), applied: fc.boolean(), review: fc.option(facts) }), (s) => {
      const steps = nextSteps(s);
      if (!s.hasModel || s.busy) { expect(steps).toEqual([]); return; }
      expect(new Set(steps.map((x) => x.id)).size).toBe(steps.length);
      expect(steps.filter((x) => x.primary)).toHaveLength(steps.length ? 1 : 0);
      if (steps.length) expect(steps[0]!.primary).toBe(true);
      if (s.applied || !s.review) expect(steps.map((x) => x.id)).toContain('review');
      else {
        const has = (id: string) => steps.some((x) => x.id === id);
        expect(has('fix')).toBe(s.review.toFix > 0);
        expect(has('review-again')).toBe(s.review.stale || s.review.partial);
      }
    }));
  });
});

describe('what a review leaves to do', () => {
  it('counts all there is to fix: the profiles, the AI\'s own reading and the building\'s incidences', () => {
    const r = review([['sanity-x-0', 'fail'], ['lateral', 'warn'], ['steel-g1', 'fail'], ['concrete-fails-0', 'fail'], ['weight', 'info']]);
    expect(reviewFacts(r)).toMatchObject({ toFix: 4, fails: true, steelFails: true });
    const finding = (severity: string) => ({ title: 'x', severity, explanation: '', relatedDiagnostics: [], affectedIds: [], recommendation: '' });
    const reading = { findings: [finding('high'), finding('info'), finding('medium')], riskLevel: 'high', reviewOrder: [], riskyAssumptions: [], summary: '', meta: {} as never };
    expect(reviewFacts(r, { reading, issues: 2 }).toFix).toBe(8);
    const gravity = review([['lateral', 'warn'], ['steel-g1', 'fail']]);
    expect(reviewFacts(gravity).fails).toBe(false);
    expect(reviewFacts(gravity, { reading }).fails).toBe(true);
    expect(reviewFacts(gravity, { issues: 1 }).fails).toBe(true);
  });
  it('knows when something was left unread and what is oversized', () => {
    for (const key of [UNREAD.concrete, UNREAD.steel, UNREAD.sheets, `${UNREAD.concrete}-needsRoofService`, 'concrete-left-out']) expect(reviewFacts(review([[key, 'pending']])).partial, key).toBe(true);
    expect(reviewFacts(review([['concrete-ok', 'ok'], ['concrete-coverage', 'info']])).partial).toBe(false);
    expect(reviewFacts(review([['steel-light', 'info'], ['concrete-light', 'info']])).light).toEqual({ steel: true, concrete: true });
  });
});
