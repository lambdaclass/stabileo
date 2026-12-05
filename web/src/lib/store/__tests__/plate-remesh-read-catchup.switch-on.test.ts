import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { placeFrame, placeSlabs } from '../../model/building/build-on-grid';
import { applyPlateMeshes, applyPlateMeshesAsync, physicalPlates, planPlateMeshes, plateShellKeys, plateStatus } from '../physical-plates';
import { meshProgress } from '../mesh-progress.svelte';
import type { StructuralGrid } from '../../model/grid';

const grid: StructuralGrid = {
  axes: [
    ...[0, 5, 9, 14, 18].map((at, i) => ({ id: `x${i}`, name: `${i + 1}`, axis: 'x' as const, at })),
    { id: 'y0', name: 'A', axis: 'y', at: 0 }, { id: 'y1', name: 'B', axis: 'y', at: 4 },
  ],
  levels: [{ id: 'N0', name: 'N0', z: 0 }, { id: 'N1', name: 'N1', z: 3 }],
};
const S = { sectionId: 1, materialId: 1 };

async function loadedRow() {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  for (let i = 0; i < 4; i++) placeFrame(grid, { x: [`x${i}`, `x${i + 1}`], y: ['y0', 'y1'], levels: ['N0', 'N1'], columns: S, beamsX: S, beamsY: S }, { fixBase: true });
  placeSlabs(grid, { levels: ['N1'], thickness: 0.15, materialId: 1, meshSize: 1, typology: 'solid', meshAtSolve: false });
  const ids = physicalPlates().map((p) => p.id);
  expect(ids).toHaveLength(4);
  ids.forEach((id, i) => {
    for (const key of plateShellKeys(id)) if (key[0] === 'q') modelStore.addSurfaceLoad3D(Number(key.slice(1)), -(i + 2));
  });
  historyStore.clear();
  const plans = (await planPlateMeshes(ids, { size: 0.5, element: 'quad' }))!;
  expect(plans.map((p) => p.refused ?? null)).toEqual(ids.map(() => null));
  return { ids, plans };
}

function fingerprint(): string {
  const nodes = [...modelStore.nodes.values()].map((n) => `${n.id}:${n.x},${n.y},${n.z ?? 0}`).sort();
  const quads = [...modelStore.quads.values()].map((q) => `${q.id}:${q.nodes.join(',')}`).sort();
  const tris = [...modelStore.plates.values()].map((p) => `${p.id}:${p.nodes.join(',')}`).sort();
  const elements = [...modelStore.elements.values()].map((e) => `${e.id}:${e.nodeI},${e.nodeJ}`).sort();
  const groups = [...modelStore.model.groups.values()].map((g) => JSON.stringify(g)).sort();
  const loads = modelStore.loads.map((l) => JSON.stringify({ ...l, data: { ...l.data, id: undefined } })).sort();
  return JSON.stringify({ nodes, quads, tris, elements, groups, loads });
}

const reportOf = (r: { plates: number; cells: number; refused: unknown[]; droppedLocalLoads: number; keptNodes: number }) =>
  ({ plates: r.plates, cells: r.cells, refused: r.refused, droppedLocalLoads: r.droppedLocalLoads, keptNodes: r.keptNodes });

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('a read during a background remesh of a connected slab set', () => {
  it('gives the loads and meshes of meshing at once, whichever plate the read comes after', async () => {
    const { ids, plans } = await loadedRow();
    const loadsBefore = modelStore.loads.filter((l) => l.type === 'surface3d').length;
    expect(loadsBefore).toBeGreaterThan(0);
    const atOnce = reportOf(applyPlateMeshes(plans));
    const expected = fingerprint();
    expect(atOnce.plates).toBe(4);
    for (const id of ids) expect(plateStatus(id)).toBe('current');

    const finished = await loadedRow();
    const background = reportOf(await applyPlateMeshesAsync(finished.plans, undefined, 0));
    expect(background).toEqual(atOnce);
    expect(fingerprint()).toBe(expected);

    for (let k = 1; k < ids.length; k++) {
      const run = await loadedRow();
      let atRead: string | null = null;
      const report = await applyPlateMeshesAsync(run.plans, (done) => {
        if (done === k && atRead === null) { modelStore.settlePending('read'); atRead = fingerprint(); }
      }, 0);
      expect(atRead, `model at the read after ${k}`).toBe(expected);
      expect(meshProgress.now).toBeNull();
      expect(reportOf(report), `read after ${k}`).toEqual(atOnce);
      expect(fingerprint(), `read after ${k}`).toBe(expected);
    }
  }, 120_000);
});
