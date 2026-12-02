import { describe, it, expect, vi } from 'vitest';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { designRunStore } from '../../store/design-run.svelte';
import { detailingStore } from '../../store/detailing.svelte';
import { modelStore } from '../../store/model.svelte';
import type { DesignRunReport } from '../../engine/design/design-families';
import { ready, familyOf } from './design-families-fixture';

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
  it.fails('known wrong result: #2439 refuses to report after another design run came in during the pause', async () => {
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

  it.fails('known wrong result: #2439 refuses to report after the model changed during the pause', async () => {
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

  it.fails('known wrong result: #2439 refuses «design all» resumed after another run came in', async () => {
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
