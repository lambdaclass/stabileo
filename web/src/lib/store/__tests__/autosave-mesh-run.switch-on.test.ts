import { describe, it, expect, beforeEach, vi } from 'vitest';

const saved = vi.hoisted(() => ({ calls: 0 }));
vi.mock('../file', () => ({
  saveAutosave: async () => { saved.calls++; return { ok: true, backend: 'indexeddb', revision: saved.calls }; },
}));

import { modelStore } from '../model.svelte';
import { requestAutosave, resetAutosaveService, lastAutosaveOutcome } from '../autosave-service';
import { setMeshProgress, endMeshProgress } from '../mesh-progress.svelte';

beforeEach(() => {
  endMeshProgress();
  resetAutosaveService();
  saved.calls = 0;
  modelStore.clear();
  modelStore.addNode(0, 0, 0);
});

describe('an autosave asked for while plates are being meshed', () => {
  it('waits for the mesh run to end, then saves once with the newest reason', async () => {
    setMeshProgress('meshing', 0, 4, 'plates');
    const first = requestAutosave('solve');
    const second = requestAutosave('manual');
    expect(second).toBe(first);
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(saved.calls).toBe(0);
    expect(lastAutosaveOutcome()).toBeNull();

    setMeshProgress('meshing', 2, 4, 'plates');
    await new Promise((r) => setTimeout(r, 0));
    expect(saved.calls).toBe(0);

    endMeshProgress();
    const result = await first;
    expect(saved.calls).toBe(1);
    expect(result).toEqual({ ok: true, backend: 'indexeddb', revision: 1 });
    expect(lastAutosaveOutcome()).toMatchObject({ reason: 'manual', ok: true, revision: 1 });
  });

  it('saves at once when no mesh run is in progress', async () => {
    const result = await requestAutosave('solve');
    expect(saved.calls).toBe(1);
    expect(result).toMatchObject({ ok: true, revision: 1 });
    expect(lastAutosaveOutcome()).toMatchObject({ reason: 'solve' });
  });

  it('asks again after a run ends: a request during the next run waits for that one', async () => {
    setMeshProgress('meshing', 0, 1, 'plates');
    const first = requestAutosave('solve');
    endMeshProgress();
    await first;
    setMeshProgress('meshing', 0, 1, 'plates');
    const second = requestAutosave('design');
    expect(second).not.toBe(first);
    await new Promise((r) => setTimeout(r, 0));
    expect(saved.calls).toBe(1);
    endMeshProgress();
    await second;
    expect(saved.calls).toBe(2);
    expect(lastAutosaveOutcome()).toMatchObject({ reason: 'design', revision: 2 });
  });
});
