import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { placeFrame, placeSlabs } from '../../model/building/build-on-grid';
import { physicalPlates, plateMeshSummary, platesNeedingMesh, plateStatus } from '../physical-plates';
import { setPlateSideSagitta } from '../plate-shape';
import { remeshInBackground } from '../mesh-apply';
import { keptWhileMeshing, meshProgress } from '../mesh-progress.svelte';
import type { StructuralGrid } from '../../model/grid';

const grid: StructuralGrid = {
  axes: [
    { id: 'x0', name: '1', axis: 'x', at: 0 }, { id: 'x1', name: '2', axis: 'x', at: 6 }, { id: 'x2', name: '3', axis: 'x', at: 11 },
    { id: 'y0', name: 'A', axis: 'y', at: 0 }, { id: 'y1', name: 'B', axis: 'y', at: 5 },
  ],
  levels: [{ id: 'N0', name: 'N0', z: 0 }, { id: 'N1', name: 'N1', z: 3 }],
};
const S = { sectionId: 1, materialId: 1 };

function bays(): number {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  placeFrame(grid, { x: ['x0', 'x1'], y: ['y0', 'y1'], levels: ['N0', 'N1'], columns: S, beamsX: S, beamsY: S }, { fixBase: true });
  placeFrame(grid, { x: ['x1', 'x2'], y: ['y0', 'y1'], levels: ['N0', 'N1'], columns: S, beamsX: S, beamsY: S }, { fixBase: true });
  placeSlabs(grid, { levels: ['N1'], thickness: 0.15, materialId: 1, meshSize: 1, typology: 'solid', meshAtSolve: false });
  return physicalPlates()[0]!.id;
}

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the plates-needing-mesh summary the plate list and the ribbon show', () => {
  it('reads no plate status while a plate mesh goes in, and follows the model again once it ends', async () => {
    const id = bays();
    const shown = keptWhileMeshing(plateMeshSummary);
    const before = shown();
    expect(before).toEqual({ total: physicalPlates().length, pending: platesNeedingMesh(), ids: physicalPlates().map((p) => p.id) });
    expect(before.pending).not.toContain(id);

    const versionReads = vi.spyOn(modelStore, 'modelVersion', 'get');
    expect(setPlateSideSagitta(id, 0, 0.8, remeshInBackground)).toBeNull();
    expect(meshProgress.now).not.toBeNull();
    expect(plateStatus(id)).toBe('stale');
    let held = 0, readsBySummary = 0;
    while (meshProgress.now) {
      const at = versionReads.mock.calls.length;
      expect(shown()).toBe(before);
      readsBySummary += versionReads.mock.calls.length - at;
      held++;
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(held).toBeGreaterThan(0);
    expect(readsBySummary).toBe(0);

    const at = versionReads.mock.calls.length;
    const after = shown();
    expect(versionReads.mock.calls.length).toBeGreaterThan(at);
    versionReads.mockRestore();
    expect(plateStatus(id)).toBe('current');
    expect(after).not.toBe(before);
    expect(after).toEqual({ total: physicalPlates().length, pending: platesNeedingMesh(), ids: physicalPlates().map((p) => p.id) });
  });

  it('is read from the model during a run by a list opened after the run started', async () => {
    const id = bays();
    expect(setPlateSideSagitta(id, 0, 0.8, remeshInBackground)).toBeNull();
    expect(meshProgress.now).not.toBeNull();
    const shown = keptWhileMeshing(plateMeshSummary);
    expect(shown().pending).toContain(id);
    expect(shown().pending).toEqual(platesNeedingMesh());
    while (meshProgress.now) await new Promise((r) => setTimeout(r, 0));
  });
});
