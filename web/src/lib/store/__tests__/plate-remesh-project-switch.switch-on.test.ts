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

const fingerprint = () => JSON.stringify(modelStore.snapshot());
const history = () => {
  const stacks = historyStore.getStacks();
  return { undo: historyStore.undoCount, redo: historyStore.redoCount, last: historyStore.lastStep, stacks: JSON.stringify(stacks) };
};
const revision = () => [modelStore.modelVersion, modelStore.model.groups, modelStore.nodes, modelStore.elements, modelStore.quads, modelStore.plates, modelStore.loads, modelStore.supports];

async function switchAtSlice(prepare: () => () => void, at: 'first' | 'last') {
  const { ids, plans } = await slabRow();
  const open = prepare();
  const epoch = modelStore.projectEpoch;
  let moved: boolean[] | null = null;
  let opened: { model: string; revision: unknown[]; history: ReturnType<typeof history> } | null = null;
  const report = await applyPlateMeshesAsync(plans, (done, total) => {
    if (moved || (at === 'last' ? done !== total : done !== 1)) return;
    const before = revision();
    open();
    moved = revision().map((v, i) => v !== before[i]);
    opened = { model: fingerprint(), revision: revision(), history: history() };
  }, 0);
  expect(moved, `the ${at} slice reached the progress callback`).not.toBeNull();
  const now = opened!;
  expect(fingerprint(), 'the opened project\'s model after the run').toBe(now.model);
  revision().forEach((v, i) => expect(v, `revision part ${i} after the run`).toBe(now.revision[i]));
  const h = history();
  expect(h.undo, 'undo steps after the run').toBe(now.history.undo);
  expect(h.redo, 'redo steps after the run').toBe(now.history.redo);
  expect(h.last, 'last undo step after the run').toBe(now.history.last);
  expect(h.stacks, 'undo and redo stacks after the run').toBe(now.history.stacks);
  expect(modelStore.projectEpoch).toBe(epoch + 1);
  expect(meshProgress.now).toBeNull();
  return { ids, report, moved: moved! };
}

let tabs = 0;

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('another project opened from a slice of a background remesh', () => {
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
        const twin = `twin-of-the-row-${++tabs}`;
        tabManager.init();
        tabManager.syncCurrentTab();
        tabManager.addTabs([{ ...tabManager.activeTab!, id: twin, name: 'Twin', modelSnapshot: modelStore.snapshot() }]);
        return () => { tabManager.switchTab(twin); expect(tabManager.activeTab!.id).toBe(twin); };
      },
    },
    {
      name: 'a project announced with the model left in place',
      identitiesMove: false,
      prepare: () => () => modelStore.announceNewProject(),
    },
  ];

  for (const o of opens) for (const at of ['first', 'last'] as const) {
    it(`reports no plate as meshed and leaves the opened project as it was, from the ${at} slice: ${o.name}`, async () => {
      const run = await switchAtSlice(o.prepare, at);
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
