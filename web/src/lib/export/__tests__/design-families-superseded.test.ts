import { describe, it, expect, vi } from 'vitest';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { designRunStore } from '../../store/design-run.svelte';
import { detailingStore } from '../../store/detailing.svelte';
import { modelStore } from '../../store/model.svelte';
import { verificationStore } from '../../store/verification.svelte';
import type { DesignRunReport } from '../../engine/design/design-families';
import { ready, familyOf } from './design-families-fixture';

const frameSearches = vi.hoisted(() => [] as Array<{ closed: boolean }>);

vi.mock('../../engine/design/candidate-search', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../engine/design/candidate-search')>();
  return {
    ...original,
    runDesignSteps: function* (...args: Parameters<typeof original.runDesignSteps>) {
      const search = { closed: false };
      frameSearches.push(search);
      try {
        return yield* original.runDesignSteps(...args);
      } finally {
        search.closed = true;
      }
    },
  };
});

async function pauseAfterFrameSearch<T>(stages: Generator<void, T, void>): Promise<void> {
  let searched = false;
  let step = stages.next();
  while (!step.done) {
    if (designRunStore.phase === 'autoDesign') searched = true;
    else if (searched) return;
    await yieldToEventLoop();
    step = stages.next();
  }
  throw new Error('the run finished without pausing after its frame search');
}

async function pauseInFrameSearch<T>(stages: Generator<void, T, void>): Promise<void> {
  let step = stages.next();
  while (!step.done) {
    if (designRunStore.phase === 'autoDesign') return;
    await yieldToEventLoop();
    step = stages.next();
  }
  throw new Error('the run finished without pausing in its frame search');
}

async function finish<T>(stages: Generator<void, T, void>): Promise<T> {
  let step = stages.next();
  while (!step.done) {
    await yieldToEventLoop();
    step = stages.next();
  }
  return step.value;
}

function expectSuperseded(report: DesignRunReport) {
  expect(report.ok).toBe(false);
  expect(familyOf(report, 'column')).toMatchObject({ state: 'failed', errorKey: 'design.error.runSuperseded' });
  expect(familyOf(report, 'beam')).toMatchObject({ state: 'failed', errorKey: 'design.error.runSuperseded' });
  expect(familyOf(report, 'slab').state).toBe('skipped');
}

describe('a staged design run paused between its stages', () => {
  it('refuses to report after another design run came in during the pause', async () => {
    await ready('rc-qa-diagnostic');
    const detail = vi.spyOn(detailingStore, 'generate');
    try {
      const first = designRunStore.designFamilyStages(['column', 'beam'], {});
      await pauseAfterFrameSearch(first);
      const second = designRunStore.designFamilies(['column', 'beam']);
      expect(second.ok).toBe(true);
      expect(detail).toHaveBeenCalledTimes(1);

      const report = await finish(first);

      expectSuperseded(report);
      expect(detail).toHaveBeenCalledTimes(1);
      expect(designRunStore.lastFamilyReport).toBe(second);
      expect(designRunStore.running).toBe(false);
      expect(designRunStore.phase).toBe('idle');
    } finally {
      detail.mockRestore();
    }
  }, 300_000);

  it('refuses to report after the model changed during the pause', async () => {
    await ready('rc-qa-diagnostic');
    const detail = vi.spyOn(detailingStore, 'generate');
    try {
      const before = designRunStore.lastFamilyReport;
      const first = designRunStore.designFamilyStages(['column', 'beam'], {});
      await pauseAfterFrameSearch(first);
      modelStore.bumpModelVersion();

      const report = await finish(first);

      expectSuperseded(report);
      expect(detail).not.toHaveBeenCalled();
      expect(designRunStore.lastFamilyReport).toBe(before);
    } finally {
      detail.mockRestore();
    }
  }, 300_000);

  it('refuses «design all» resumed after another run came in', async () => {
    await ready('rc-qa-diagnostic');
    const first = designRunStore.designAllStages({});
    expect(first.next().done).toBe(false);
    const second = designRunStore.designAll();
    expect(second.ok).toBe(true);

    const result = await finish(first);

    expect(result).toEqual({ ok: false, reasonKey: 'design.error.runSuperseded' });
  }, 300_000);

  it('reports an uninterrupted staged run as the run it did', async () => {
    await ready('rc-qa-diagnostic');
    const detail = vi.spyOn(detailingStore, 'generate');
    try {
      const report = await finish(designRunStore.designFamilyStages(['column', 'beam'], {}));
      expect(report.ok).toBe(true);
      expect(familyOf(report, 'beam').designed).toBeGreaterThan(0);
      expect(detail).toHaveBeenCalledTimes(1);
      expect(designRunStore.lastFamilyReport).toBe(report);
    } finally {
      detail.mockRestore();
    }
  }, 300_000);
});

type Stages = Generator<void, unknown, void>;

const stagedRuns: Array<[string, () => Stages]> = [
  ['«design families»', () => designRunStore.designFamilyStages(['column', 'beam'], {})],
  ['«design all»', () => designRunStore.designAllStages({})],
  ['«auto design»', () => {
    expect(designRunStore.computeDemands().ok).toBe(true);
    return designRunStore.autoDesignStages([...verificationStore.contexts.keys()]);
  }],
];

function pausedFrameSearch() {
  expect(frameSearches.length).toBeGreaterThan(0);
  const search = frameSearches[frameSearches.length - 1];
  expect(search.closed).toBe(false);
  return search;
}

function expectIdle() {
  expect(designRunStore.running).toBe(false);
  expect(designRunStore.phase).toBe('idle');
}

describe('a staged design run closed while paused in its frame search', () => {
  for (const [name, start] of stagedRuns) {
    it(`${name} cleans up when returned`, async () => {
      await ready('rc-qa-diagnostic');
      const stages = start();
      await pauseInFrameSearch(stages);
      expect(designRunStore.running).toBe(true);
      const search = pausedFrameSearch();

      expect(stages.return(undefined).done).toBe(true);

      expect(search.closed).toBe(true);
      expectIdle();
    }, 300_000);

    it(`${name} cleans up when thrown into`, async () => {
      await ready('rc-qa-diagnostic');
      const stages = start();
      await pauseInFrameSearch(stages);
      const search = pausedFrameSearch();
      const cancelled = new Error('cancelled');

      expect(() => stages.throw(cancelled)).toThrow(cancelled);

      expect(search.closed).toBe(true);
      expectIdle();
    }, 300_000);
  }
});

describe('two staged runs paused in their frame searches', () => {
  it('cancelling the older run keeps the newer run’s flags', async () => {
    await ready('rc-qa-diagnostic');
    const older = designRunStore.designFamilyStages(['column', 'beam'], {});
    await pauseInFrameSearch(older);
    const newer = designRunStore.designFamilyStages(['column', 'beam'], {});
    await pauseInFrameSearch(newer);

    older.return(undefined as never);

    expect(designRunStore.running).toBe(true);
    expect(designRunStore.phase).toBe('autoDesign');
    const report = await finish(newer);
    expect(report.ok).toBe(true);
    expect(designRunStore.lastFamilyReport).toBe(report);
    expectIdle();
  }, 300_000);

  it('the older run refused on resume keeps the newer run’s flags', async () => {
    await ready('rc-qa-diagnostic');
    const older = designRunStore.designFamilyStages(['column', 'beam'], {});
    await pauseInFrameSearch(older);
    const newer = designRunStore.designFamilyStages(['column', 'beam'], {});
    await pauseInFrameSearch(newer);

    expectSuperseded(await finish(older));

    expect(designRunStore.running).toBe(true);
    expect(designRunStore.phase).toBe('autoDesign');
    const report = await finish(newer);
    expect(report.ok).toBe(true);
    expect(designRunStore.lastFamilyReport).toBe(report);
    expectIdle();
  }, 300_000);
});
