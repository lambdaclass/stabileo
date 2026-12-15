import { describe, it, expect, beforeEach, vi } from 'vitest';

const saved = vi.hoisted(() => ({ calls: 0, nodes: [] as number[] }));
vi.mock('../file', async () => {
  const { modelStore } = await import('../model.svelte');
  return {
    saveAutosave: async () => { saved.calls++; saved.nodes.push(modelStore.nodes.size); return { ok: true, backend: 'indexeddb', revision: saved.calls }; },
  };
});

import { modelStore } from '../model.svelte';
import { requestAutosave, resetAutosaveService, lastAutosaveOutcome } from '../autosave-service';
import { setMeshProgress, endMeshProgress, whenMeshEnds } from '../mesh-progress.svelte';

beforeEach(() => {
  endMeshProgress();
  resetAutosaveService();
  saved.calls = 0;
  saved.nodes = [];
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

  it('drops a save asked for before a reset: only the request after it saves, once, the new model', async () => {
    setMeshProgress('meshing', 0, 2, 'plates');
    const stale = requestAutosave('solve');
    resetAutosaveService();
    modelStore.clear();
    modelStore.addNode(0, 0, 0);
    modelStore.addNode(1, 0, 0);
    const fresh = requestAutosave('manual');
    expect(fresh).not.toBe(stale);
    endMeshProgress();
    expect(await stale).toBeNull();
    expect(await fresh).toEqual({ ok: true, backend: 'indexeddb', revision: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(saved.calls).toBe(1);
    expect(saved.nodes).toEqual([2]);
    expect(lastAutosaveOutcome()).toMatchObject({ reason: 'manual', revision: 1 });
  });

  it('still saves when another waiter for the run end throws, and the throw is not swallowed', async () => {
    setMeshProgress('meshing', 0, 1, 'plates');
    whenMeshEnds(() => { throw new Error('workspace quota'); });
    const pending = requestAutosave('solve');
    expect(() => endMeshProgress()).toThrow('workspace quota');
    expect(await pending).toEqual({ ok: true, backend: 'indexeddb', revision: 1 });
    expect(saved.calls).toBe(1);
  });
});
