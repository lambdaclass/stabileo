/**
 * A plate as a physical object, meshed on demand:
 *  - made from an outline and a hole, it holds no shell until it is meshed;
 *  - meshed, the hole has no shell and the plate holds its whole mesh;
 *  - meshed again (other size, same size), nothing accumulates and the area load defined on the
 *    plate gives the same resultant force and moment;
 *  - a beam lying across it is met and cut, and whole again when the mesh goes; a column through
 *    it is met where it crosses; a beam of another level over it in plan is left alone;
 *  - moving its outline or adding a beam in its plane puts the mesh out of date;
 *  - undo and redo take the creation and the mesh back and forth without orphans;
 *  - saved and opened, the plate keeps its outline, its mesh and its load.
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import {
  addPlateLoad, applyPlateMeshes, clearPlateMesh, createPlate, deletePlate, meshBeforeAnalysis, physicalPlates, planPlateMesh, planPlateMeshes,
  plateOfShell, plateShellKeys, plateStatus, preparePlatesForAnalysis, setShellProperties,
} from '../physical-plates';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { serializeProject, deserializeProject } from '../file';
import { plateLoops } from '../../model/physical/plate';
import { copyTransformed } from '../../model/edit/transformed-copy';
import { compose, rotation, translation } from '../../model/edit/affine';
import { plateLoadDefs } from '../physical-plates';
import type { AnalysisResults3D } from '../../engine/types-3d';

/** A 6 × 4 m plate at z = 0 with a 1 × 1 m hole, pinned at its corners. */
function build() {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const c = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const h = [[2, 1.5], [3, 1.5], [3, 2.5], [2, 2.5]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  for (const n of c) modelStore.addSupport(n, 'pinned3d');
  const r = createPlate({ outline: c, holes: [h], materialId: 1, thickness: 0.15 });
  expect('id' in r, JSON.stringify(r)).toBe(true);
  return { id: (r as { id: number }).id, corners: c, hole: h };
}

const mesh = (id: number, size: number, followMembers = true) => {
  const plan = planPlateMesh(id, { size, followMembers, element: 'quad' })!;
  expect(plan.mesh, plan.refused).not.toBeNull();
  return applyPlateMeshes([plan]);
};

const solve = () => {
  syncDefinedLoadsForAnalysis();
  const r = modelStore.solve3D(false, false, true);
  expect(typeof r, String(r)).not.toBe('string');
  return r as AnalysisResults3D;
};

/** Resultant vertical reaction and its moments about the origin. */
const resultant = (r: AnalysisResults3D) => r.reactions.reduce((s, x) => {
  const n = modelStore.nodes.get(x.nodeId)!;
  return { fz: s.fz + x.fz, mx: s.mx + x.fz * n.y, my: s.my - x.fz * n.x };
}, { fz: 0, mx: 0, my: 0 });

const centroid = (nodes: number[]) => {
  const p = nodes.map((id) => modelStore.nodes.get(id)!);
  return { x: p.reduce((s, n) => s + n.x, 0) / p.length, y: p.reduce((s, n) => s + n.y, 0) / p.length };
};

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

describe('a physical plate', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); meshBeforeAnalysis.value = true; });

  it('is made without a mesh and refuses outlines that make no plate', () => {
    const { id, corners, hole } = build();
    expect(modelStore.quads.size + modelStore.plates.size).toBe(0);
    expect(plateStatus(id)).toBe('unmeshed');
    expect(physicalPlates()[0]!.physical.kind).toBe('slab');
    // Out of order: the outline crosses itself.
    expect(createPlate({ outline: [corners[0]!, corners[2]!, corners[1]!, corners[3]!], materialId: 1, thickness: 0.1 })).toEqual({ problem: 'selfIntersecting' });
    const far = [[10, 10], [11, 10], [11, 11]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
    expect(createPlate({ outline: corners, holes: [far], materialId: 1, thickness: 0.1 })).toEqual({ problem: 'holeOutside' });
    const up = modelStore.addNode(0, 0, 1);
    expect(createPlate({ outline: [corners[0]!, corners[1]!, corners[2]!, up], materialId: 1, thickness: 0.1 })).toEqual({ problem: 'notPlanar' });
    expect(hole.length).toBe(4);
  });

  it('meshes around its hole and holds its whole mesh', () => {
    const { id } = build();
    const r = mesh(id, 0.5);
    expect(r.plates).toBe(1);
    expect(plateStatus(id)).toBe('current');
    const g = modelStore.model.groups.get(id)!;
    expect(g.members.quads!.length + (g.members.plates?.length ?? 0)).toBe(modelStore.quads.size + modelStore.plates.size);
    // No shell inside the hole.
    for (const q of modelStore.quads.values()) {
      const c = centroid(q.nodes);
      expect(c.x > 2 && c.x < 3 && c.y > 1.5 && c.y < 2.5).toBe(false);
    }
    for (const key of plateShellKeys(id)) expect(plateOfShell(key)).toBe(id);
  });

  it('meshes again without accumulating, and its area load keeps its resultant', () => {
    const { id } = build();
    addPlateLoad(id, 1, 5);
    mesh(id, 0.5);
    const a = resultant(solve());
    const net = 6 * 4 - 1;
    // q is downward: the supports push up with q times the plate's area less its hole.
    expect(a.fz).toBeCloseTo(5 * net, 6);
    const census = () => ({ nodes: modelStore.nodes.size, quads: modelStore.quads.size, plates: modelStore.plates.size });
    mesh(id, 0.5);
    const same = census();
    mesh(id, 0.5);
    expect(census()).toEqual(same);
    mesh(id, 0.3);
    const b = resultant(solve());
    expect(b.fz).toBeCloseTo(a.fz, 6);
    expect(b.mx).toBeCloseTo(a.mx, 5);
    expect(b.my).toBeCloseTo(a.my, 5);
    // Only one load per shell: the definition's, written once.
    const onShell = new Map<number, number>();
    for (const l of modelStore.loads) if (l.type === 'surface3d') onShell.set(l.data.quadId, (onShell.get(l.data.quadId) ?? 0) + 1);
    expect(Math.max(...onShell.values())).toBe(1);
    // Taken out, the model is the plate's outline, its hole and nothing else.
    clearPlateMesh(id);
    expect(census()).toEqual({ nodes: 8, quads: 0, plates: 0 });
    expect(plateStatus(id)).toBe('unmeshed');
  });

  it('meets a beam across it and a column through it, and leaves a beam of another level alone', () => {
    const { id } = build();
    const b0 = modelStore.addNode(0, 1, 0), b1 = modelStore.addNode(6, 1, 0);
    const beam = modelStore.addElement(b0, b1);
    const c0 = modelStore.addNode(4.5, 3, -3), c1 = modelStore.addNode(4.5, 3, 3);
    modelStore.addElement(c0, c1);
    const u0 = modelStore.addNode(0, 3.3, 3), u1 = modelStore.addNode(6, 3.3, 3);
    const upper = modelStore.addElement(u0, u1);
    mesh(id, 0.5);
    // The beam is cut at the mesh nodes along it; the column at the slab; the upper beam is whole.
    expect(modelStore.elements.has(upper)).toBe(true);
    const onBeam = [...modelStore.elements.values()].filter((e) => [e.nodeI, e.nodeJ].every((n) => Math.abs(modelStore.nodes.get(n)!.y - 1) < 1e-9 && Math.abs(modelStore.nodes.get(n)!.z ?? 0) < 1e-9));
    expect(onBeam.length).toBeGreaterThan(5);
    const atSlab = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - 4.5) < 1e-9 && Math.abs(n.y - 3) < 1e-9 && Math.abs(n.z ?? 0) < 1e-9);
    expect(atSlab, 'the column is met where it crosses the slab').toBeDefined();
    expect([...modelStore.elements.values()].filter((e) => e.nodeI === atSlab!.id || e.nodeJ === atSlab!.id).length).toBe(2);
    // Meshed again, then taken out: the beam and the column are whole members again.
    mesh(id, 0.4);
    expect(plateStatus(id)).toBe('current');
    clearPlateMesh(id);
    expect(modelStore.elements.size).toBe(3);
    expect(modelStore.elements.has(beam) || [...modelStore.elements.values()].some((e) => [e.nodeI, e.nodeJ].sort().join() === [b0, b1].sort().join())).toBe(true);
  });

  it('goes out of date when its outline moves or a member is added in its plane', () => {
    const { id, corners } = build();
    mesh(id, 0.5);
    expect(plateStatus(id)).toBe('current');
    const at = (y: number) => [...modelStore.nodes.values()].find(n => n.x === 1 && n.y === y && !(n.z ?? 0))!.id;
    const n0 = at(0), n1 = at(4);
    modelStore.addElement(n0, n1);
    expect(plateStatus(id)).toBe('stale');
    expect(mesh(id, 0.5).refused).toEqual([]);
    expect(plateStatus(id)).toBe('current');
    modelStore.updateNode(corners[2]!, 6.5, 4, 0);
    expect(plateStatus(id)).toBe('stale');
  });

  it('meshes before an analysis only when asked to, and once', () => {
    const { id } = build();
    meshBeforeAnalysis.value = false;
    expect(preparePlatesForAnalysis()).toEqual({ ok: false, reason: 'needsMesh', plates: ['L1'] });
    meshBeforeAnalysis.value = true;
    const r = preparePlatesForAnalysis();
    expect(r.ok && r.meshed).toBe(1);
    expect(preparePlatesForAnalysis()).toEqual({ ok: true, meshed: 0, cells: 0 });
    expect(plateStatus(id)).toBe('current');
  });

  it('without meshing, solves a plate on its out-of-date mesh and names it, and stops only for a plate with none', () => {
    const { id } = build();
    meshBeforeAnalysis.value = true;
    preparePlatesForAnalysis();
    const n0 = modelStore.addNode(1, 0, 0), n1 = modelStore.addNode(1, 4, 0);
    modelStore.addElement(n0, n1);
    expect(plateStatus(id)).toBe('stale');
    meshBeforeAnalysis.value = false;
    const shells = modelStore.quads.size;
    expect(preparePlatesForAnalysis()).toEqual({ ok: true, meshed: 0, cells: 0, stale: ['L1'] });
    expect(modelStore.quads.size).toBe(shells);
    expect(plateStatus(id)).toBe('stale');
    meshBeforeAnalysis.value = true;
  });

  it('never remeshes before an analysis a plate whose old mesh carries loads put on its elements', () => {
    const { id, corners } = build();
    mesh(id, 1);
    const quad = [...plateShellKeys(id)][0]!;
    modelStore.addSurfaceLoad3D(Number(quad.slice(1)), -3);
    modelStore.updateNode(corners[2]!, 6.5, 4, 0);
    expect(plateStatus(id)).toBe('stale');
    meshBeforeAnalysis.value = true;
    const loads = modelStore.loads.length, quads = modelStore.quads.size;
    expect(preparePlatesForAnalysis()).toEqual({ ok: false, reason: 'localLoads', plates: ['L1'] });
    expect(modelStore.loads.length).toBe(loads);
    expect(modelStore.quads.size).toBe(quads);
  });

  it('names a new plate L when a slab, by the lowest number no group has, never twice', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const sq = (x: number) => [[x, 0], [x + 2, 0], [x + 2, 2], [x, 2]].map(([a, b]) => modelStore.addNode(a!, b!, 0));
    const a = createPlate({ outline: sq(0), materialId: 1, thickness: 0.2 }) as { id: number };
    createPlate({ outline: sq(3), materialId: 1, thickness: 0.2 });
    deletePlate(a.id);
    createPlate({ outline: sq(6), materialId: 1, thickness: 0.2 });
    expect(physicalPlates().map((p) => p.name).sort()).toEqual(['L1', 'L2']);
  });

  it('undoes and redoes its creation and its mesh without orphans', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const c = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
    const before = modelStore.nodes.size;
    const { id } = createPlate({ outline: c, materialId: 1, thickness: 0.2 }) as { id: number };
    mesh(id, 1);
    const meshed = { nodes: modelStore.nodes.size, quads: modelStore.quads.size };
    expect(meshed.quads).toBe(16);
    historyStore.undo();
    expect(modelStore.quads.size).toBe(0);
    expect(modelStore.nodes.size).toBe(before);
    expect(plateStatus(id)).toBe('unmeshed');
    historyStore.undo();
    expect(physicalPlates()).toHaveLength(0);
    historyStore.redo(); historyStore.redo();
    expect({ nodes: modelStore.nodes.size, quads: modelStore.quads.size }).toEqual(meshed);
    expect(plateStatus(id)).toBe('current');
    deletePlate(id);
    expect(modelStore.quads.size + modelStore.nodes.size).toBe(0);
  });

  it('copies whole: mesh still current, its load a definition on the copy', () => {
    const { id } = build();
    addPlateLoad(id, 1, 4);
    mesh(id, 0.5);
    const g = modelStore.model.groups.get(id)!;
    // Turned 90° about z and moved clear of the original, with its supports.
    const T = compose(translation([20, 0, 0]), rotation([0, 0, 0], [0, 0, 1], 90));
    copyTransformed({ nodes: g.members.nodes!, elements: [], quads: g.members.quads!, plates: g.members.plates ?? [] }, [T], { withSupports: true, withLoads: true });
    const all = physicalPlates();
    expect(all).toHaveLength(2);
    const copy = all.find((p) => p.id !== id)!;
    expect(plateStatus(copy.id)).toBe('current');
    expect(plateLoadDefs(copy.id)).toHaveLength(1);
    expect(plateLoadDefs(id)).toHaveLength(1);
    // Written by its own definition onto every shell of the copy, once.
    syncDefinedLoadsForAnalysis();
    const def = plateLoadDefs(copy.id)[0]!.id;
    const loaded = modelStore.loads.filter((l) => l.type === 'surface3d' && (l.data as { fromDef?: number }).fromDef === def).map((l) => (l.data as { quadId: number }).quadId);
    expect(new Set(loaded).size).toBe(loaded.length);
    expect(loaded.length).toBe(copy.group.members.quads!.length);
  });

  it('meets the plate beside it node to node, whatever the two sizes, and stays current', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const a0 = n(0, 0), a1 = n(4, 0), a2 = n(4, 4), a3 = n(0, 4), b1 = n(7, 0), b2 = n(7, 4);
    const A = (createPlate({ outline: [a0, a1, a2, a3], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const B = (createPlate({ outline: [a1, b1, b2, a2], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const shared = () => {
      const on = (q: { nodes: number[] }) => q.nodes.filter((id) => Math.abs(modelStore.nodes.get(id)!.x - 4) < 1e-9);
      const of = (id: number) => {
        const { quads = [], plates = [] } = modelStore.model.groups.get(id)!.members;
        return new Set([...quads.flatMap(q => on(modelStore.quads.get(q)!)), ...plates.flatMap(p => on(modelStore.plates.get(p)!))]);
      };
      return { a: [...of(A)].sort(), b: [...of(B)].sort() };
    };
    applyPlateMeshes([planPlateMesh(A, { size: 0.5, element: 'quad', followMembers: true })!, planPlateMesh(B, { size: 0.8, element: 'quad', followMembers: true })!]);
    expect(shared().a).toEqual(shared().b);
    expect([plateStatus(A), plateStatus(B)]).toEqual(['current', 'current']);
    // B meshed again at another size: it still meets A, and A is not disturbed.
    applyPlateMeshes([planPlateMesh(B, { size: 0.3, element: 'quad', followMembers: true })!]);
    expect(shared().a).toEqual(shared().b);
    expect([plateStatus(A), plateStatus(B)]).toEqual(['current', 'current']);
  });

  it('meshes two plates coarser together again, the old mesh leaving no line behind; keeps a rectangle cell along v; plans as it applies', async () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const a0 = n(0, 0), a1 = n(5, 0), a2 = n(5, 5), a3 = n(0, 5), b1 = n(10, 0), b2 = n(10, 5);
    const A = (createPlate({ outline: [a0, a1, a2, a3], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const B = (createPlate({ outline: [a1, b1, b2, a2], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const ys = (id: number) => [...new Set((modelStore.model.groups.get(id)!.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)!.nodes).map((k) => Math.round(modelStore.nodes.get(k)!.y * 1000) / 1000))].sort((p, q) => p - q);
    const fine = { size: 0.25, element: 'quad' as const, followMembers: true, pattern: 'rect' as const, sizeV: 0.25 };
    applyPlateMeshes([planPlateMesh(A, fine)!, planPlateMesh(B, fine)!]);
    expect(ys(A)).toHaveLength(21);
    const coarse = { ...fine, size: 1, sizeV: 1 };
    applyPlateMeshes([planPlateMesh(A, coarse)!, planPlateMesh(B, coarse)!]);
    expect(ys(A)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ys(B)).toEqual([0, 1, 2, 3, 4, 5]);
    const tall = { ...coarse, sizeV: 0.5 };
    const plans = (await planPlateMeshes([A, B], tall))!;
    applyPlateMeshes(plans);
    expect(ys(A)).toHaveLength(11);
    expect(plans.map((p) => p.cells)).toEqual([A, B].map((id) => modelStore.model.groups.get(id)!.members.quads!.length));
  });

  it.each([false, true])('shares a frame station between three incident plates (reverse=%s)', reverse => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    const station = modelStore.addNode(1.1, 0, 0);
    modelStore.addElement(a, station);
    modelStore.addElement(station, b);
    const ids = [[0, 3], [3, 0], [-3, 0]].map(([y, z]) => {
      const c = modelStore.addNode(4, y!, z!), d = modelStore.addNode(0, y!, z!);
      return (createPlate({ outline: [a, b, c, d], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    });
    const plans = ids.map((id, i) => planPlateMesh(id, { size: [0.5, 0.9, 1.2][i]!, followMembers: false })!);
    const report = applyPlateMeshes(reverse ? plans.reverse() : plans);
    expect(report).toMatchObject({ plates: ids.length, refused: [] });
    const stations = ids.map(id => {
      const { quads = [], plates = [] } = modelStore.model.groups.get(id)!.members;
      const shells = [...quads.map(q => modelStore.quads.get(q)!), ...plates.map(p => modelStore.plates.get(p)!)];
      return new Set(shells.flatMap(shell => shell.nodes).filter(id => {
        const p = modelStore.nodes.get(id)!;
        return p.y === 0 && (p.z ?? 0) === 0;
      }));
    });
    expect(stations[0]).toContain(station);
    expect(stations[1]).toEqual(stations[0]);
    expect(stations[2]).toEqual(stations[0]);
    expect(ids.map(plateStatus)).toEqual(['current', 'current', 'current']);
  });

  it('keeps the loads of the members its mesh cuts, on their pieces', async () => {
    const { meshQuad } = await import('../../model/edit/mesh-region');
    const total = () => modelStore.loads.reduce((s, l) => {
      if (l.type !== 'distributed3d') return s;
      const d = l.data as { elementId: number; qZI: number; qZJ: number };
      const e = modelStore.elements.get(d.elementId);
      expect(e, `load ${l.data.id} names member ${d.elementId}`).toBeDefined();
      const a = modelStore.nodes.get(e!.nodeI)!, b = modelStore.nodes.get(e!.nodeJ)!;
      return s + ((d.qZI + d.qZJ) / 2) * Math.hypot(b.x - a.x, b.y - a.y);
    }, 0);
    for (const path of ['plate', 'quad'] as const) {
      modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
      const c = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
      const beam = modelStore.addElement(c[0]!, c[1]!);
      modelStore.addDistributedLoad3D(beam, 0, 0, -10, -10);
      if (path === 'plate') {
        const { id } = createPlate({ outline: c, materialId: 1, thickness: 0.2 }) as { id: number };
        mesh(id, 1);
      } else {
        meshQuad(modelStore.addQuad(c as [number, number, number, number], 1, 0.2), { density: { mode: 'targetSize', size: 1 }, splitBeams: true });
      }
      expect(modelStore.elements.has(beam), path).toBe(false);
      expect(total(), path).toBeCloseTo(-60, 9);
    }
  });

  it('opens again with its outline, mesh and load', () => {
    const { id } = build();
    addPlateLoad(id, 1, 3);
    mesh(id, 0.5);
    const loops = plateLoops(modelStore.model.groups.get(id)!);
    const text = serializeProject();
    modelStore.clear();
    expect(deserializeProject(text)).toBe(true);
    const g = modelStore.model.groups.get(id)!;
    expect(plateLoops(g)).toEqual(loops);
    expect(plateStatus(id)).toBe('current');
    expect(resultant(solve()).fz).toBeCloseTo(3 * 23, 6);
  });

  it('meshes a plate as a grid of squares or rectangles, current, carrying its whole load', () => {
    const { id } = build();
    addPlateLoad(id, 1, 3);
    // Squares of 0.5 m round a 1 x 1 m hole: exact squares where they fit, a strip round the hole.
    const plan = planPlateMesh(id, { size: 0.5, element: 'quad', followMembers: true, pattern: 'square' })!;
    expect(plan.mesh, plan.refused).not.toBeNull();
    expect(plan.grid!.gridCells).toBeGreaterThan(0);
    expect(plan.grid!.cellA).toBeCloseTo(0.5, 9);
    applyPlateMeshes([plan]);
    expect(plateStatus(id)).toBe('current');
    expect(physicalPlates()[0]!.surface.mesh.pattern).toBe('square');
    // The plate's load (3 kN/m2 on 24 - 1 m2) reaches the supports whole.
    expect(resultant(solve()).fz).toBeCloseTo(3 * 23, 6);
    // Another shape is another mesh: the current one goes out of date until meshed again.
    const rect = planPlateMesh(id, { size: 1, sizeV: 0.5, element: 'quad', followMembers: true, pattern: 'rect' })!;
    expect(rect.signature).not.toBe(plan.signature);
    applyPlateMeshes([rect]);
    expect(plateStatus(id)).toBe('current');
    expect(resultant(solve()).fz).toBeCloseTo(3 * 23, 6);
  });

  it('keeps what its panel sets tied to the rest: an element edited is the plate, a case or material removed', () => {
    const { id } = build();
    mesh(id, 1);
    const shells = plateShellKeys(id);
    // A table editing one element's thickness edits the plate and its whole mesh.
    expect(setShellProperties([shells[0]!], { thickness: 0.22 })).toEqual([id]);
    expect(physicalPlates()[0]!.surface.thickness).toBe(0.22);
    for (const k of shells) {
      const n = Number(k.slice(1));
      expect((k[0] === 'q' ? modelStore.quads.get(n) : modelStore.plates.get(n))!.thickness).toBe(0.22);
    }
    expect(plateStatus(id)).toBe('current');
    // A loose shell is still edited alone.
    const loose = modelStore.addQuad([...modelStore.nodes.keys()].slice(0, 4) as [number, number, number, number], 1, 0.1);
    expect(setShellProperties([`q${loose}`], { thickness: 0.3 })).toEqual([]);
    expect(modelStore.quads.get(loose)!.thickness).toBe(0.3);
    modelStore.removeQuad?.(loose);
    // The material the plate is made of cannot be removed from under it.
    expect(modelStore.removeMaterial(1)).toBe(false);
    // Removing the case its area load writes into removes the load's definition with it.
    addPlateLoad(id, 1, 3);
    expect(plateLoadDefs(id)).toHaveLength(1);
    modelStore.removeLoadCase(1);
    expect(plateLoadDefs(id)).toHaveLength(0);
    syncDefinedLoadsForAnalysis();
    expect(modelStore.model.loads.filter((l) => (l.data as { caseId?: number }).caseId === 1)).toHaveLength(0);
  });
});
