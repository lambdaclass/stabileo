import { afterEach, describe, expect, it, vi } from 'vitest';
import { resultsStore } from '../../store';
import { runPDelta2D } from '../../engine/second-order/run-pdelta';
import { runBuckling2D } from '../../engine/second-order/run-buckling';
import { DEFAULT_SETTINGS } from '../../engine/second-order/settings';
import { column } from '../../engine/second-order/__tests__/fixtures';
import { currentSecondOrder, rerunSecondOrder, runPlaneSecondOrder } from '../second-order';

afterEach(() => resultsStore.clearAdvanced());

describe('new second-order settings rerun what is on screen', () => {
  it('a P-Δ result is run again, and a refused rerun leaves no result under the new settings', () => {
    const got = runPDelta2D(column('fixed', null, 4, 100, 5), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    resultsStore.setPDeltaResult(got.result);
    const pd = vi.fn(), bk = vi.fn();
    rerunSecondOrder(pd, bk);
    expect(pd).toHaveBeenCalledTimes(1);
    expect(bk).not.toHaveBeenCalled();
    expect(resultsStore.pdeltaResult).toBeNull();
  });

  it('a buckling result is run again the same way', () => {
    const got = runBuckling2D(column('fixed', null, 4, 100), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    resultsStore.setBucklingResult(got.result as never);
    const pd = vi.fn(), bk = vi.fn();
    rerunSecondOrder(pd, bk);
    expect(bk).toHaveBeenCalledTimes(1);
    expect(pd).not.toHaveBeenCalled();
    expect(resultsStore.bucklingResult).toBeNull();
  });

  it.each(['buckling', 'pdelta'] as const)('retries the selected %s after the previous method refused', selected => {
    resultsStore.clearAdvanced();
    const pd = vi.fn(), bk = vi.fn();
    rerunSecondOrder(pd, bk, selected);
    expect(pd).toHaveBeenCalledTimes(Number(selected === 'pdelta'));
    expect(bk).toHaveBeenCalledTimes(Number(selected === 'buckling'));
  });

  it('with neither on screen nothing runs', () => {
    const pd = vi.fn(), bk = vi.fn();
    rerunSecondOrder(pd, bk);
    expect(pd).not.toHaveBeenCalled();
    expect(bk).not.toHaveBeenCalled();
  });
});

it.each(['pdelta', 'buckling'] as const)('reruns the restored %s even with a stale previous choice', kind => {
  const input = column('fixed', null, 4, 100, 5);
  const pd = vi.fn(), bk = vi.fn();
  if (kind === 'pdelta') {
    const run = runPDelta2D(input, DEFAULT_SETTINGS);
    if (!run.ok) throw Error('refused');
    resultsStore.setPDeltaResult(run.result);
  } else {
    const run = runBuckling2D(input, DEFAULT_SETTINGS);
    if (!run.ok) throw Error('refused');
    resultsStore.setBucklingResult(run.result as never);
  }
  rerunSecondOrder(pd, bk, kind === 'pdelta' ? 'buckling' : 'pdelta');
  expect(pd).toHaveBeenCalledTimes(Number(kind === 'pdelta'));
  expect(bk).toHaveBeenCalledTimes(Number(kind === 'buckling'));
});

describe('a plane P-Δ or buckling started from the list stays open only with a result', () => {
  it.each(['pdelta', 'buckling'] as const)('a %s run that publishes nothing returns to the list', kind => {
    resultsStore.clearAdvanced();
    expect(runPlaneSecondOrder(kind, () => {})).toBeNull();
  });

  const publishPDelta = () => {
    const got = runPDelta2D(column('fixed', null, 4, 100, 5), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    resultsStore.setPDeltaResult(got.result);
  };
  const publishBuckling = () => {
    const got = runBuckling2D(column('fixed', null, 4, 100), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    resultsStore.setBucklingResult(got.result as never);
  };

  it.each([
    ['buckling', publishPDelta],
    ['pdelta', publishBuckling],
  ] as const)('a failed %s run with the other result on screen opens neither', (kind, publishOther) => {
    publishOther();
    const open = runPlaneSecondOrder(kind, () => {});
    expect(open).toBeNull();
    expect(currentSecondOrder(open)).toBeNull();
    expect(resultsStore.pdeltaResult).toBeNull();
    expect(resultsStore.bucklingResult).toBeNull();
  });

  it.each([
    ['buckling', publishPDelta, publishBuckling],
    ['pdelta', publishBuckling, publishPDelta],
  ] as const)('a %s run that publishes over the other result opens the requested kind', (kind, publishOther, publishRequested) => {
    publishOther();
    const open = runPlaneSecondOrder(kind, publishRequested);
    expect(open).toBe(kind);
    expect(currentSecondOrder(open)).toBe(kind);
  });

  it.each([
    ['pdelta', publishPDelta],
    ['buckling', publishBuckling],
  ] as const)('a %s rerun that publishes nothing does not reopen the earlier result', (kind, publish) => {
    publish();
    const open = runPlaneSecondOrder(kind, () => {});
    expect(open).toBeNull();
    expect(currentSecondOrder(open)).toBeNull();
  });

  it('a published P-Δ keeps the P-Δ entry open', () => {
    const got = runPDelta2D(column('fixed', null, 4, 100, 5), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    expect(runPlaneSecondOrder('pdelta', () => resultsStore.setPDeltaResult(got.result))).toBe('pdelta');
  });

  it('a published buckling keeps the buckling entry open', () => {
    const got = runBuckling2D(column('fixed', null, 4, 100), DEFAULT_SETTINGS);
    if (!got.ok) throw new Error('refused');
    expect(runPlaneSecondOrder('buckling', () => resultsStore.setBucklingResult(got.result as never))).toBe('buckling');
  });
});
