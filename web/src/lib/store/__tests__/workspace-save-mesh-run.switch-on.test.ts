import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../model.svelte';
import { tabManager } from '../tabs.svelte';
import { requestWorkspaceSave } from '../file';
import { endMeshProgress, setMeshProgress } from '../mesh-progress.svelte';

let syncs: ReturnType<typeof vi.spyOn>;
let snapshots: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  endMeshProgress();
  modelStore.clear();
  modelStore.addNode(0, 0, 0);
  syncs = vi.spyOn(tabManager, 'syncCurrentTab');
  snapshots = vi.spyOn(modelStore, 'snapshot');
});

afterEach(() => { vi.restoreAllMocks(); endMeshProgress(); });

describe('the timer workspace save while plates are being meshed', () => {
  it('takes no snapshot during the run, and saves once when it ends', () => {
    setMeshProgress('meshing', 1, 4, 'plates');
    requestWorkspaceSave();
    requestWorkspaceSave();
    setMeshProgress('meshing', 2, 4, 'plates');
    expect(syncs).not.toHaveBeenCalled();
    expect(snapshots).not.toHaveBeenCalled();
    endMeshProgress();
    expect(syncs).toHaveBeenCalledTimes(1);
  });

  it('saves at once when no run is in progress', () => {
    requestWorkspaceSave();
    expect(syncs).toHaveBeenCalledTimes(1);
  });
});
