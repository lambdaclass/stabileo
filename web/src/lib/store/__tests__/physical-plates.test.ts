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
import { describe, it, expect, assert, beforeEach, beforeAll } from 'vitest';
import { unifiedPlates } from '../../features';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import {
  addPlateLoad, applyPlateMeshes, applyPlateMeshesAsync, clearPlateMesh, createPlate, deletePlate, meshBeforeAnalysis, physicalPlates, planPlateMesh,
  plateOfShell, plateShellKeys, plateStatus, preparePlatesForAnalysis, setShellProperties,
} from '../physical-plates';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { serializeProject, deserializeProject } from '../file';
import { loadCodeFile } from '../../templates/examples';
import { GENERATED_BUILDING_FILES } from '../../templates/examples/unified-building-files';
import { planPlateMeshes } from '../physical-plates';
import { plateLoops, PLANE_TOL, plateSignature } from '../../model/physical/plate';
import { plateMeshFeatures } from '../../model/physical/plate-analysis';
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

  it.each([true, false])('matches the full shell scan after moving a neighbour between floors (followMembers=%s)', (followMembers) => {
    const { id } = build();
    const node = (x: number, y: number, z: number) => modelStore.addNode(x, y, z);
    const moved = node(1, 0, 3);
    modelStore.addQuad([moved, node(1, -1, 0), node(5, -1, 0), node(5, 0, 0)], 1, 0.15);
    const read = () => {
      const plan = planPlateMesh(id, { size: 1, followMembers })!;
      const full = plateMeshFeatures(modelStore.model, modelStore.model.groups.get(id)!, plan.spec);
      if (full.refused) throw new Error(full.refused);
      expect(plan.signature).toBe(plateSignature(full.geo, plan.spec, full.features, full.shellNeighbours));
      if (followMembers) expect(plan.input?.fixedPoints).toEqual(full.features.points);
      return plan.signature;
    };
    const initial = read();
    modelStore.updateNode(moved, 1, 0, PLANE_TOL);
    expect(read()).not.toBe(initial);
    modelStore.updateNode(moved, 1, 0, 0);
    expect(read()).not.toBe(initial);
    modelStore.updateNode(moved, 1, 0, -2 * PLANE_TOL);
    expect(read()).toBe(initial);
  });

  it('known wrong result: #2365 rectangular neighbors plan the same stations before a batch is applied', async () => {
    const node = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const middle = [node(2, 0), node(2, 3)] as const;
    const outlines = [[node(0, 0), middle[0], middle[1], node(0, 3)], [middle[0], node(4, 0), node(4, 3), middle[1]]];
    modelStore.addElement(node(3, 0.75), node(4, 0.75));
    const ids = outlines.map(outline => {
      const result = createPlate({ outline, mesh: { size: 1, element: 'quad', pattern: 'rect', followMembers: true }, materialId: 1, thickness: 0.15 });
      if (!('id' in result)) throw new Error(result.problem);
      return result.id;
    });
    const plans = (await planPlateMeshes(ids))!;
    expect(plans).toHaveLength(2);
    const stations = plans.map(p => p.mesh!.points.filter(point => point[0] === 2).map(point => point[1]).sort((a, b) => a - b));
    expect(stations[0]).toEqual(stations[1]);
    expect(stations[0]).toContain(0.75);
  });

  for (const [example, name] of [
    ['pro-steel-building-slabs', 'Losa 0–6 × 3–6 · 1º piso'],
    ['pro-rc-party-wall', 'Tabique escalera 3 · 1º piso (abajo)'],
  ] as const) it(`known wrong result: #2365 honors the declared rectangular grid on ${name}`, async () => {
    await loadCodeFile(example, GENERATED_BUILDING_FILES[example]);
    const plate = physicalPlates().find(p => p.name === name);
    assert(plate, name);
    for (const plan of [planPlateMesh(plate.id), ...(await planPlateMeshes([plate.id]))!]) {
      expect(plan?.refused).toBeUndefined();
      expect(plan?.mesh?.cells.length).toBeGreaterThan(0);
      expect(plan?.mesh?.cells.every(cell => cell.length === 4)).toBe(true);
    }
  });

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
    const n0 = modelStore.addNode(1, 0, 0), n1 = modelStore.addNode(1, 4, 0);
    modelStore.addElement(n0, n1);
    expect(plateStatus(id)).toBe('stale');
    mesh(id, 0.5);
    expect(plateStatus(id)).toBe('current');
    modelStore.updateNode(corners[2]!, 6.5, 4, 0);
    expect(plateStatus(id)).toBe('stale');
  });

  it('meshes before an analysis only when asked to, and once', () => {
    const { id } = build();
    meshBeforeAnalysis.value = false;
    expect(preparePlatesForAnalysis()).toEqual({ ok: false, reason: 'needsMesh', plates: [unifiedPlates() ? 'L1' : 'P1'] });
    meshBeforeAnalysis.value = true;
    const r = preparePlatesForAnalysis();
    expect(r.ok && r.meshed).toBe(1);
    expect(preparePlatesForAnalysis()).toEqual({ ok: true, meshed: 0, cells: 0 });
    expect(plateStatus(id)).toBe('current');
  });

  it('never remeshes before an analysis a plate whose old mesh carries loads put on its elements', () => {
    const { id, corners } = build();
    mesh(id, 1);
    const shell = [...plateShellKeys(id)][0]!;
    modelStore.addSurfaceLoad3D(Number(shell.slice(1)), -3, undefined, shell[0] === 'p' ? { on: 'plate' } : {});
    modelStore.updateNode(corners[2]!, 6.5, 4, 0);
    expect(plateStatus(id)).toBe('stale');
    meshBeforeAnalysis.value = true;
    const loads = modelStore.loads.length, quads = modelStore.quads.size;
    expect(preparePlatesForAnalysis()).toEqual({ ok: false, reason: 'localLoads', plates: [unifiedPlates() ? 'L1' : 'P1'] });
    expect(modelStore.loads.length).toBe(loads);
    expect(modelStore.quads.size).toBe(quads);
  });

  it('names a new plate never twice: after the ones left when published, the lowest free slab number with unified plates', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const sq = (x: number) => [[x, 0], [x + 2, 0], [x + 2, 2], [x, 2]].map(([a, b]) => modelStore.addNode(a!, b!, 0));
    const a = createPlate({ outline: sq(0), materialId: 1, thickness: 0.2 }) as { id: number };
    createPlate({ outline: sq(3), materialId: 1, thickness: 0.2 });
    deletePlate(a.id);
    createPlate({ outline: sq(6), materialId: 1, thickness: 0.2 });
    expect(physicalPlates().map((p) => p.name).sort()).toEqual(unifiedPlates() ? ['L1', 'L2'] : ['P2', 'P3']);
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
    const loaded = modelStore.loads.filter((l) => l.type === 'surface3d' && (l.data as { fromDef?: number }).fromDef === def).map((l) => `${(l.data as { on?: string }).on ?? 'quad'}${(l.data as { quadId: number }).quadId}`);
    expect(new Set(loaded).size).toBe(loaded.length);
    expect(loaded.length).toBe((copy.group.members.quads ?? []).length + (copy.group.members.plates ?? []).length);
  });

  async function checkSharedEdge(apply: typeof applyPlateMeshes | typeof applyPlateMeshesAsync) {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const a0 = n(0, 0), a1 = n(4, 0), a2 = n(4, 4), a3 = n(0, 4), b1 = n(7, 0), b2 = n(7, 4);
    const A = (createPlate({ outline: [a0, a1, a2, a3], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const B = (createPlate({ outline: [a1, b1, b2, a2], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const shared = () => {
      const on = (q: { nodes: number[] }) => q.nodes.filter((id) => Math.abs(modelStore.nodes.get(id)!.x - 4) < 1e-9);
      const of = (id: number) => new Set((modelStore.model.groups.get(id)!.members.quads ?? []).flatMap((q) => on(modelStore.quads.get(q)!)));
      return { a: [...of(A)].sort(), b: [...of(B)].sort() };
    };
    expect((await apply([planPlateMesh(A, { size: 0.5, element: 'quad', followMembers: true })!, planPlateMesh(B, { size: 0.8, element: 'quad', followMembers: true })!])).refused).toEqual([]);
    expect(shared().a.length).toBeGreaterThan(2);
    expect(shared().a).toEqual(shared().b);
    expect([plateStatus(A), plateStatus(B)]).toEqual(['current', 'current']);
    // B meshed again at another size: it still meets A, and A is not disturbed.
    expect((await apply([planPlateMesh(B, { size: 0.3, element: 'quad', followMembers: true })!])).refused).toEqual([]);
    expect(shared().a.length).toBeGreaterThan(2);
    expect(shared().a).toEqual(shared().b);
    expect([plateStatus(A), plateStatus(B)]).toEqual(['current', 'current']);
  }

  it('meets the plate beside it node to node, whatever the two sizes, and stays current', () => checkSharedEdge(applyPlateMeshes));

  it('known wrong result: #2365 asynchronous remeshing preserves all shared edge nodes', () => checkSharedEdge(applyPlateMeshesAsync));

  it('an L-shaped plate meshed beside a meshed one keeps its stations on the shared side, so both stay current and analysis is ready in one pass', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const a0 = n(0, 0), a1 = n(4, 0), a2 = n(4, 4), a3 = n(0, 4), l1 = n(8, 0), l2 = n(8, 6), l3 = n(2, 6), l4 = n(2, 4);
    const A = (createPlate({ outline: [a0, a1, a2, a3], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const L = (createPlate({ outline: [a1, l1, l2, l3, l4, a2], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const onShared = (id: number) => new Set((modelStore.model.groups.get(id)!.members.quads ?? []).concat()
      .flatMap((q) => modelStore.quads.get(q)!.nodes).concat((modelStore.model.groups.get(id)!.members.plates ?? []).flatMap((p) => modelStore.plates.get(p)!.nodes))
      .filter((k) => { const p = modelStore.nodes.get(k)!; return Math.abs(p.x - 4) < 1e-9 && p.y > 1e-9 && p.y < 4 - 1e-9; }));
    const prep = preparePlatesForAnalysis();
    expect(prep).toMatchObject({ ok: true, meshed: 2 });
    expect([plateStatus(A), plateStatus(L)]).toEqual(['current', 'current']);
    expect([...onShared(L)].sort(), 'no node of the L between A\'s nodes on their side').toEqual([...onShared(A)].sort());
    expect(onShared(A).size).toBeGreaterThan(0);
  });

  it('a cantilever balcony on part of a slab\'s edge, a beam along it and a diagonal beam from a corner: one pass meshes all, node to node', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const s0 = n(0, 0), s1 = n(5, 0), s2 = n(5, 4), s3 = n(0, 4), b0 = n(1.2, 0), b1 = n(3.7, 0), b2 = n(3.7, -1.2), b3 = n(1.2, -1.2), d = n(7, -2);
    const S = (createPlate({ outline: [s0, s1, s2, s3], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const B = (createPlate({ outline: [b0, b3, b2, b1], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    modelStore.addElement(s0, s1);
    modelStore.addElement(s1, d);
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true, meshed: 2 });
    expect([plateStatus(S), plateStatus(B)]).toEqual(['current', 'current']);
    const onEdge = (id: number) => new Set((modelStore.model.groups.get(id)!.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)!.nodes)
      .concat((modelStore.model.groups.get(id)!.members.plates ?? []).flatMap((p) => modelStore.plates.get(p)!.nodes))
      .filter((k) => { const p = modelStore.nodes.get(k)!; return Math.abs(p.y) < 1e-9 && p.x > 1.2 + 1e-9 && p.x < 3.7 - 1e-9; }));
    expect([...onEdge(B)].sort(), 'the balcony meets the slab at the slab\'s nodes').toEqual([...onEdge(S)].sort());
    expect(onEdge(S).size, 'the shared stretch is cut to the size, not left one long edge').toBeGreaterThanOrEqual(4);
  });

  it('a plate no grid fits is meshed in triangles, not in distorted quads; a rectangle keeps its grid of quads, and with unified plates so does an L', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const n = (x: number, y: number) => modelStore.addNode(x, y, 0);
    const L = (createPlate({ outline: [n(0, 0), n(4, 0), n(4, 2), n(2, 2), n(2, 4), n(0, 4)], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    const R = (createPlate({ outline: [n(10, 0), n(14, 0), n(14, 3), n(10, 3)], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true, meshed: 2 });
    const kinds = (id: number) => { const g = modelStore.model.groups.get(id)!; return { quads: g.members.quads?.length ?? 0, plates: g.members.plates?.length ?? 0 }; };
    expect(kinds(R)).toEqual({ quads: 48, plates: 0 });
    if (!unifiedPlates()) {
      expect(kinds(L).quads).toBe(0);
      expect(kinds(L).plates).toBeGreaterThan(20);
      return;
    }
    expect(kinds(L)).toEqual({ quads: 48, plates: 0 });
    const K = (createPlate({ outline: [n(20, 0), n(24, 0), n(25, 3), n(20.5, 4)], materialId: 1, thickness: 0.2 }) as { id: number }).id;
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true, meshed: 1 });
    expect(kinds(K).quads).toBe(0);
    expect(kinds(K).plates).toBeGreaterThan(20);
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

describe('manually applying mixed plate previews', () => {
  for (const [entry, apply] of [['sync', applyPlateMeshes], ['async', applyPlateMeshesAsync]] as const) {
    it(entry + ' applies independent accepted plans and refuses a changed batch', async () => {
      for (const stale of [false, true]) {
        modelStore.clear();
        historyStore.clear();
        const rings = [0, 3].map(z => [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => modelStore.addNode(x!, y!, z)));
        const ids = rings.map(outline => {
          const result = createPlate({ outline, materialId: 1, thickness: 0.15 });
          if ('problem' in result) throw Error(result.problem);
          return result.id;
        });
        const warp = () => modelStore.updateNode(rings[0]![2]!, 2, 2, 1);
        if (!stale) warp();
        const plans = ids.map(id => {
          const plan = planPlateMesh(id);
          if (!plan) throw Error('Missing plate plan');
          return plan;
        });
        expect(plans.map(p => !!p.mesh)).toEqual([stale, true]);
        if (stale) warp();
        const result = await apply(plans);
        expect(result.refused.map(r => r.id)).toContain(ids[0]);
        expect(result.plates).toBe(stale ? 0 : 1);
        expect(plateShellKeys(ids[0]!)).toHaveLength(0);
        expect(plateShellKeys(ids[1]!).length > 0).toBe(!stale);
      }
    });
  }
});
