import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { applyPlateMeshes, createPlate, meshBeforeAnalysis, planPlateMesh, plateShellKeys } from '../physical-plates';

function meshedPlate(neighbour = true) {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const c = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  for (const n of c) modelStore.addSupport(n, 'pinned3d');
  const r = createPlate({ outline: c, materialId: 1, thickness: 0.15 });
  const id = (r as { id: number }).id;
  const plan = planPlateMesh(id, { size: 1, followMembers: true, element: 'quad' })!;
  expect(plan.mesh, plan.refused).not.toBeNull();
  applyPlateMeshes([plan]);
  const quads = plateShellKeys(id).filter((k) => k[0] === 'q').map((k) => Number(k.slice(1)));
  const at = (x: number, y: number) => [...modelStore.nodes.values()].find((n) => Math.abs(n.x - x) < 1e-9 && Math.abs(n.y - y) < 1e-9)!.id;
  if (neighbour) modelStore.addQuad([at(0, 0), modelStore.addNode(-1, 0, 0), modelStore.addNode(-1, 1, 0), at(0, 1)], 1, 0.15);
  return { id, corners: c, quads };
}

function listShellsTwice(id: number) {
  const g = modelStore.model.groups.get(id)!;
  modelStore.setGroupMembers(id, { ...g.members, quads: [...(g.members.quads ?? []), ...(g.members.quads ?? [])], plates: [...(g.members.plates ?? []), ...(g.members.plates ?? [])] });
}

function listShellsOnce(id: number) {
  const g = modelStore.model.groups.get(id)!;
  modelStore.setGroupMembers(id, { ...g.members, quads: [...new Set(g.members.quads ?? [])], plates: [...new Set(g.members.plates ?? [])] });
}

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

describe('a plate whose group lists a shell twice', () => {
  beforeEach(() => { meshBeforeAnalysis.value = true; });

  it('plans the same kept nodes and local loads as with each shell listed once', () => {
    const { id, quads } = meshedPlate();
    modelStore.addSurfaceLoad3D(quads[0]!, -3);
    listShellsOnce(id);
    const once = planPlateMesh(id, { size: 0.5, followMembers: true, element: 'quad' })!;
    expect(once.keptNodes).toBeGreaterThan(0);
    expect(once.localLoads).toBe(1);
    listShellsTwice(id);
    const twice = planPlateMesh(id, { size: 0.5, followMembers: true, element: 'quad' })!;
    expect(once.cells).toBeGreaterThan(0);
    expect({ keptNodes: twice.keptNodes, localLoads: twice.localLoads, cells: twice.cells }).toEqual({ keptNodes: once.keptNodes, localLoads: once.localLoads, cells: once.cells });
  });

  it('applies the requested remesh and drops its one local load once, not refusing it as interrupted', () => {
    const { id, quads } = meshedPlate(false);
    modelStore.addSurfaceLoad3D(quads[0]!, -3);
    listShellsTwice(id);
    const plan = planPlateMesh(id, { size: 0.5, followMembers: true, element: 'quad' })!;
    expect(plan.mesh, plan.refused).not.toBeNull();
    expect(plan.localLoads).toBe(1);
    const r = applyPlateMeshes([plan]);
    expect(r.refused).toEqual([]);
    expect({ plates: r.plates, droppedLocalLoads: r.droppedLocalLoads, cells: r.cells }).toEqual({ plates: 1, droppedLocalLoads: 1, cells: plan.cells });
    expect(plan.cells).toBeGreaterThan(0);
    const listed = plateShellKeys(id);
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.length).toBe(plan.cells);
    expect(modelStore.quads.size + modelStore.plates.size).toBe(plan.cells);
    expect(modelStore.loads.filter((l) => l.type === 'surface3d')).toEqual([]);
  });
});
