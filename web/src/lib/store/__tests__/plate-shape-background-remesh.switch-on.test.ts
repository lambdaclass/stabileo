import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { placeFrame, placeSlabs } from '../../model/building/build-on-grid';
import { physicalPlates, plateEntry, plateStatus } from '../physical-plates';

const plateEntryGroup = (id: number) => plateEntry(id)!.group;
import { ensurePhysicalModel } from '../plates-from-shells';
import { closePlateHole, cutPlateCells, plateFigure, setPlateSideSagitta, type ShapeRemesh } from '../plate-shape';
import { remeshInBackground } from '../mesh-apply';
import { meshProgress } from '../mesh-progress.svelte';
import { plateLoops } from '../../model/physical/plate';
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

async function building(): Promise<number> {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('pro-edificio-7p');
  ensurePhysicalModel();
  return physicalPlates().filter((p) => p.name.startsWith('L'))[1]!.id;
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

async function settled(): Promise<void> {
  while (meshProgress.now) await new Promise((r) => setTimeout(r, 0));
}

type Edit = (id: number, remesh?: ShapeRemesh) => unknown;

async function compare(load: () => number | Promise<number>, edit: Edit) {
  const id = await load();
  const start = fingerprint();
  expect(edit(id)).toBeNull();
  const now = fingerprint();
  expect(plateStatus(id)).toBe('current');

  const again = await load();
  expect(again).toBe(id);
  expect(fingerprint()).toBe(start);
  const steps = historyStore.undoCount;
  expect(edit(id, remeshInBackground)).toBeNull();
  expect(meshProgress.now).not.toBeNull();
  expect(plateStatus(id)).toBe('stale');
  await settled();
  expect(plateStatus(id)).toBe('current');
  expect(fingerprint()).toBe(now);
  expect(historyStore.undoCount).toBe(steps + 1);
  historyStore.undo();
  expect(fingerprint()).toBe(start);
}

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('a shape edit made from a click meshes the plate behind the progress card', () => {
  it('curving a side returns before meshing, then gives the same mesh as meshing at once, in one undo step', async () => {
    await compare(bays, (id, remesh) => setPlateSideSagitta(id, 0, 0.8, remesh));
  });

  it('straightening it again does the same and leaves no stray node', async () => {
    const curved = () => { const id = bays(); expect(setPlateSideSagitta(id, 0, 0.8)).toBeNull(); historyStore.clear(); return id; };
    await compare(curved, (id, remesh) => setPlateSideSagitta(id, 0, 0, remesh));
  });

  it('cutting a hole and closing it do the same', async () => {
    const cut = (id: number, remesh?: ShapeRemesh) => {
      const fig = plateFigure(id)!;
      const chosen = new Set(fig.cells.map((c, i) => [i, c.reduce((s, k) => s + fig.points[k]![0], 0) / c.length, c.reduce((s, k) => s + fig.points[k]![1], 0) / c.length] as const)
        .filter(([, x, y]) => x > 2 && x < 4 && y > 2 && y < 3).map(([i]) => i));
      return cutPlateCells(id, fig, chosen, remesh);
    };
    await compare(bays, cut);
    const holed = () => { const id = bays(); expect(cut(id)).toBeNull(); historyStore.clear(); return id; };
    await compare(holed, (id, remesh) => closePlateHole(id, 0, remesh));
    expect(plateLoops(physicalPlates()[0]!.group).holes).toHaveLength(1);
  });

  it('on the seven-storey building, the curve the plate-shape spec makes meshes its neighbours as meshing at once does', async () => {
    await compare(building, (id, remesh) => setPlateSideSagitta(id, 0, 0.8, remesh));
  }, 240_000);

  it('on the seven-storey building, a hole cut behind the card closes behind the card as closing it at once does', async () => {
    const cut = async (): Promise<number> => {
      const id = await building();
      const fig = plateFigure(id)!;
      const xs = fig.points.map((q) => q[0]!), ys = fig.points.map((q) => q[1]!);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const chosen = new Set(fig.cells.map((c, i) => [i, c.reduce((t, k) => t + fig.points[k]![0]!, 0) / c.length, c.reduce((t, k) => t + fig.points[k]![1]!, 0) / c.length] as const)
        .filter(([, x, y]) => (x - x0) / (x1 - x0) > 0.32 && (x - x0) / (x1 - x0) < 0.45 && (y - y0) / (y1 - y0) > 0.45 && (y - y0) / (y1 - y0) < 0.64).map(([i]) => i));
      expect(chosen.size).toBeGreaterThan(0);
      expect(cutPlateCells(id, fig, chosen, remeshInBackground)).toBeNull();
      await settled();
      expect(plateLoops(plateEntryGroup(id)).holes).toHaveLength(1);
      expect(plateStatus(id)).toBe('current');
      historyStore.clear();
      return id;
    };
    await compare(cut, (id, remesh) => closePlateHole(id, 0, remesh));
  }, 240_000);

  it('an edit made while the mesh is going in stops it, and the plate is left waiting for its mesh', async () => {
    const id = bays();
    expect(setPlateSideSagitta(id, 0, 0.8, remeshInBackground)).toBeNull();
    modelStore.addNode(20, 20, 0);
    await settled();
    expect(plateStatus(id)).toBe('stale');
  });
});
