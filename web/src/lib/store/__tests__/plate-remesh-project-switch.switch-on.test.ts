import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { placeFrame, placeSlabs } from '../../model/building/build-on-grid';
import { applyPlateMeshesAsync, physicalPlates, planPlateMeshes, plateShellKeys } from '../physical-plates';
import { adoptStoredProject } from '../file';
import { tabManager } from '../tabs.svelte';
import { meshProgress } from '../mesh-progress.svelte';
import type { StructuralGrid } from '../../model/grid';

const grid: StructuralGrid = {
  axes: [
    ...[0, 5, 9, 14].map((at, i) => ({ id: `x${i}`, name: `${i + 1}`, axis: 'x' as const, at })),
    { id: 'y0', name: 'A', axis: 'y', at: 0 }, { id: 'y1', name: 'B', axis: 'y', at: 4 },
  ],
  levels: [{ id: 'N0', name: 'N0', z: 0 }, { id: 'N1', name: 'N1', z: 3 }],
};
const S = { sectionId: 1, materialId: 1 };

async function slabRow() {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  for (let i = 0; i < 3; i++) placeFrame(grid, { x: [`x${i}`, `x${i + 1}`], y: ['y0', 'y1'], levels: ['N0', 'N1'], columns: S, beamsX: S, beamsY: S }, { fixBase: true });
  placeSlabs(grid, { levels: ['N1'], thickness: 0.15, materialId: 1, meshSize: 1, typology: 'solid', meshAtSolve: false });
  const ids = physicalPlates().map((p) => p.id);
  expect(ids).toHaveLength(3);
  for (const id of ids) for (const key of plateShellKeys(id)) if (key[0] === 'q') modelStore.addSurfaceLoad3D(Number(key.slice(1)), -3);
  historyStore.clear();
  const plans = (await planPlateMeshes(ids, { size: 0.5, element: 'quad' }))!;
  expect(plans.map((p) => p.refused ?? null)).toEqual(ids.map(() => null));
  return { ids, plans };
}

const revision = () => [modelStore.modelVersion, modelStore.model.groups, modelStore.nodes, modelStore.elements, modelStore.quads, modelStore.plates, modelStore.loads, modelStore.supports];

async function switchAtLastSlice(prepare: () => () => void) {
  const { ids, plans } = await slabRow();
  const open = prepare();
  const epoch = modelStore.projectEpoch;
  let moved: boolean[] | null = null;
  const report = await applyPlateMeshesAsync(plans, (done, total) => {
    if (done !== total || moved) return;
    const before = revision();
    open();
    moved = revision().map((v, i) => v !== before[i]);
  }, 0);
  expect(moved, 'the last slice reached the progress callback').not.toBeNull();
  expect(modelStore.projectEpoch).toBe(epoch + 1);
  expect(meshProgress.now).toBeNull();
  return { ids, report, moved: moved! };
}

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('another project opened from the last slice of a background remesh', () => {
  const opens: Array<{ name: string; identitiesMove: boolean; prepare: () => () => void }> = [
    {
      name: 'a .ded open or autosave restore (adoptStoredProject) of the same model',
      identitiesMove: true,
      prepare: () => { const twin = modelStore.snapshot(); return () => { adoptStoredProject(twin, 'Twin', 'pro'); }; },
    },
    {
      name: 'a tab switch to a tab holding the same model',
      identitiesMove: true,
      prepare: () => {
        tabManager.init();
        tabManager.syncCurrentTab();
        tabManager.addTabs([{ ...tabManager.activeTab!, id: 'twin-of-the-row', name: 'Twin', modelSnapshot: modelStore.snapshot() }]);
        return () => { tabManager.switchTab('twin-of-the-row'); expect(tabManager.activeTab!.id).toBe('twin-of-the-row'); };
      },
    },
    {
      name: 'a project announced with the model left in place',
      identitiesMove: false,
      prepare: () => () => modelStore.announceNewProject(),
    },
  ];

  for (const o of opens) {
    it(`reports no plate as meshed: ${o.name}`, async () => {
      const run = await switchAtLastSlice(o.prepare);
      expect(run.moved.some(Boolean), 'whether the mesh revision moves').toBe(o.identitiesMove);
      expect(run.report.plates).toBe(0);
      expect(run.report.cells).toBe(0);
      expect(run.report.refused).toEqual(run.ids.map((id) => ({ id, reason: 'interrupted' })));
    }, 120_000);
  }

  it('still reports every plate when no project is opened', async () => {
    const { ids, plans } = await slabRow();
    const report = await applyPlateMeshesAsync(plans, undefined, 0);
    expect(report.refused).toEqual([]);
    expect(report.plates).toBe(ids.length);
    expect(report.cells).toBeGreaterThan(0);
  }, 120_000);
});
