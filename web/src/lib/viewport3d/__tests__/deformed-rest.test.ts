/** What the deformed volumes take the place of, and what goes with them, in a building with its slabs and stairs as built. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { buildingView } from '../../store/building-view.svelte';
import { applyPlateMeshes, createPlate, planPlateMesh } from '../../store/physical-plates';
import { ensurePlates } from '../../store/plates-from-shells';
import { plateElements, setPlateType } from '../../model/building/plate-types';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { circulationParts, placeCirculation, storedCirculations } from '../../model/building/circulation-on-plan';
import { createElementGroup } from '../../three/create-element-mesh';
import { ElementsBatched } from '../../three/elements-batched';
import { BUILDING_DETAIL, buildBuildingDetail } from '../../three/slab-detail';
import * as stations from '../../three/member-stations';
import * as detail from '../building-detail';
import { syncLabels3D, syncDeformed, type ResultsSyncContext } from '../results-sync';
import { syncLoads, syncShells, syncSupports, type SceneSyncContext } from '../scene-sync';
import { drawnStairSteps } from '../stair-steps-sync';
import type { AnalysisResults3D } from '../../engine/types-3d';

vi.mock('../../three/member-stations', async (real) => { const m = await real<typeof stations>(); return { ...m, memberStations: vi.fn(m.memberStations) }; });
vi.mock('../building-detail', async (real) => { const m = await real<typeof detail>(); return { ...m, buildingDetailSpecs: vi.fn(m.buildingDetailSpecs) }; });

type Ctx = SceneSyncContext & ResultsSyncContext;
type Move = (p: { x: number; y: number; z: number }) => [number, number, number];

beforeAll(() => {
  const sheet = { width: 0, height: 0, getContext: () => new Proxy({ measureText: () => ({ width: 10 }) }, { get: (o, k) => (o as Record<PropertyKey, unknown>)[k] ?? (() => {}), set: () => true }) };
  vi.stubGlobal('document', { createElement: () => sheet });
  vi.stubGlobal('window', {});
});
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => {
  modelStore.clear();
  resultsStore.clear();
  uiStore.clearSelection();
  uiStore.analysisMode = 'pro';
  uiStore.renderMode3D = 'sections';
  uiStore.planView3D = false;
  uiStore.showLoads3D = true;
  buildingView.stairs = 'steps';
});

const at = (id: number) => { const p = modelStore.nodes.get(id)!; return { x: p.x, y: p.y, z: p.z ?? 0 }; };

function drawnScene(): Ctx {
  const scene = new THREE.Scene(), parent = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const ctx = {
    initialized: true, scene, resultsParent: parent(), shellsParent: parent(), supportsParent: parent(), loadsParent: parent(), elementsParent: parent(),
    elementGroups: new Map(), shellGroups: new Map(), supportGizmos: new Map(), elementsBatched: new ElementsBatched(), loadGroup: null,
    deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null, reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null,
    elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null,
    lastDeformedAnimScale: null, lastDespieceSep: null, colorMapApplied: false,
  } as unknown as Ctx;
  for (const e of modelStore.elements.values()) ctx.elementGroups.set(e.id, createElementGroup(at(e.nodeI), at(e.nodeJ), { elementId: e.id, elementType: 'frame', section: modelStore.sections.get(e.sectionId), renderMode: 'sections' }));
  syncShells(ctx);
  syncSupports(ctx);
  syncLoads(ctx);
  syncLabels3D(ctx);
  ctx.riding = () => ({ drawn: [ctx.loadGroup, ctx.nodeLabelsGroup, ctx.elementLabelsGroup, ctx.lengthLabelsGroup, ctx.shellLabelsGroup], placed: [...ctx.supportGizmos.values()] });
  drawDetail(ctx);
  return ctx;
}
/** As the viewport draws the building's detail again whenever what it follows changes. */
function drawDetail(ctx: Ctx): void {
  ctx.scene.getObjectByName(BUILDING_DETAIL)?.removeFromParent();
  if (uiStore.analysisMode !== 'pro' || uiStore.planView3D) return;
  const d = detail.buildingDetailSpecs(detail.asBuiltShown()), g = buildBuildingDetail(d.slabs, d.stairs, d.walls);
  if (g) ctx.scene.add(g);
}
function show(move: Move): void {
  resultsStore.setResults3D({
    displacements: [...modelStore.nodes.keys()].map((nodeId) => { const [ux, uy, uz] = move(at(nodeId)); return { nodeId, ux, uy, uz, rx: 0, ry: 0, rz: 0 }; }), reactions: [], elementForces: [],
  } as unknown as AnalysisResults3D);
  resultsStore.diagramType = 'deformed';
}
/** Each vertex of the deformed volumes' faces with the displacement it is given. */
function moved(ctx: Ctx): Array<{ p: THREE.Vector3; u: THREE.Vector3 }> {
  const out: Array<{ p: THREE.Vector3; u: THREE.Vector3 }> = [];
  ctx.deformedSolids!.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.getAttribute('aDisp')) return;
    const p = o.geometry.getAttribute('position'), u = o.geometry.getAttribute('aDisp');
    for (let i = 0; i < p.count; i++) out.push({ p: new THREE.Vector3().fromBufferAttribute(p, i), u: new THREE.Vector3().fromBufferAttribute(u, i) });
  });
  return out;
}

/** How many triangles the vertical through a point meets. */
function crossings(p: readonly THREE.Vector3[], x: number, y: number): number {
  let n = 0;
  for (let i = 0; i + 2 < p.length; i += 3) {
    const [a, b, c] = [p[i]!, p[i + 1]!, p[i + 2]!], side = (q: THREE.Vector3, r: THREE.Vector3) => Math.sign((r.x - q.x) * (y - q.y) - (r.y - q.y) * (x - q.x));
    const t = [side(a, b), side(b, c), side(c, a)];
    if (t.every((v) => v > 0) || t.every((v) => v < 0)) n++;
  }
  return n;
}

function slab(type: string, z = 3): number {
  const ns = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, z));
  const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.2 }) as { id: number };
  applyPlateMeshes([planPlateMesh(id)!]);
  expect(setPlateType(plateElements([id], [])[0]!, type)).toBeNull();
  return id;
}
function stair(path: Array<[number, number]>): number {
  const spec: CirculationSpec = { path: path.map(([x, y]) => ({ x, y })), width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
  return placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 }).groupId!;
}
const U: Array<[number, number]> = [[0.8, 1.2], [4, 1.2], [4, 3.6], [0.8, 3.6]];

describe('a stair PRO keeps as a plate of each flight and landing', () => {
  const lean: Move = (p) => [0, 0, -0.01 * p.z];

  it('moves each part with its own plates, and is drawn once', () => {
    const id = stair(U);
    ensurePlates();
    expect(circulationParts(id).length).toBeGreaterThan(1);
    const all = storedCirculations()[0]!.quads.map((q) => `q${q}`);
    expect([...detail.asBuiltShellKeys()].filter((k) => k[0] === 'q').sort()).toEqual([...all].sort());
    const ctx = drawnScene();
    show(lean);
    syncDeformed(ctx, 1);
    const drawn = moved(ctx);
    expect(Math.max(...drawn.map(({ p }) => p.z))).toBeGreaterThan(2.9);
    for (const { p, u } of drawn) expect(Math.abs(u.z + 0.01 * p.z)).toBeLessThan(0.01 * 0.4);
    for (const [x, y] of [[2.03, 1.27], [2.03, 3.53]]) expect(crossings(drawn.map(({ p }) => p), x!, y!), 'a tread and the soffit under it').toBe(2);
  });
});

describe('what gives way to the deformed volumes is drawn deformed', () => {
  const down: Move = () => [0, 0, -0.01];
  const seen = (o: THREE.Object3D | undefined) => { for (let q: THREE.Object3D | null | undefined = o; q; q = q.parent) if (!q.visible) return false; return !!o; };

  it.each([['pro', false], ['pro', true], ['3d', false]] as const)('in %s, plan view %s', (mode, plan) => {
    slab('composite');
    stair([[0.8, 6], [5, 6]]);
    uiStore.analysisMode = mode;
    uiStore.renderMode3D = 'sections';
    uiStore.planView3D = plan;
    const ctx = drawnScene(), steps = () => [...drawnStairSteps(ctx.shellsParent).values()];
    show(down);
    syncDeformed(ctx, 1);
    const box = new THREE.Box3().setFromPoints(moved(ctx).map(({ p }) => p)), has = (x: number, y: number, z: number) => box.containsPoint(new THREE.Vector3(x, y, z));
    expect(has(2, 2, 2.95)).toBe(true);
    expect(moved(ctx).some(({ p }) => p.y > 5.5 && p.z < 1), 'the foot of the stair').toBe(true);
    expect(seen(ctx.scene.getObjectByName(BUILDING_DETAIL))).toBe(false);
    expect(steps().some(seen)).toBe(false);
    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    expect(seen(ctx.scene.getObjectByName(BUILDING_DETAIL))).toBe(mode === 'pro' && !plan);
    expect(steps().every(seen)).toBe(true);
  });

  it('is built again when the workspace changes under it', () => {
    slab('composite');
    const ctx = drawnScene();
    show(down);
    syncDeformed(ctx, 1);
    const before = ctx.deformedSolids;
    uiStore.analysisMode = '3d';
    uiStore.renderMode3D = 'sections';
    drawDetail(ctx);
    syncDeformed(ctx, 1);
    expect(ctx.deformedSolids === before).toBe(false);
    expect(Math.min(...moved(ctx).map(({ p }) => p.z)), 'its plate, as this workspace draws it').toBeCloseTo(3 - [...modelStore.quads.values()][0]!.thickness / 2, 5);
  });
});

describe('what is drawn on the structure', () => {
  const down: Move = () => [0, 0, -0.01];
  function frame(): Ctx {
    const [a, b, c] = [[0, 0, 0], [0, 0, 3], [5, 0, 3]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
    modelStore.addElement(a!, b!, 'frame');
    modelStore.addElement(b!, c!, 'frame');
    modelStore.addSupport(a!, 'fixed3d' as never);
    modelStore.addNodalLoad3D(b!, 0, 0, -10, 0, 0, 0, 1);
    modelStore.addDistributedLoad3D([...modelStore.elements.keys()][1]!, 0, 0, -5, -5, undefined, undefined, 1);
    uiStore.showNodeLabels3D = uiStore.showElementLabels3D = uiStore.showLengths3D = true;
    return drawnScene();
  }
  const z = (ctx: Ctx) => { const v: number[] = []; ctx.loadGroup!.traverse((o) => { if (o instanceof THREE.LineSegments) v.push(...[...o.geometry.getAttribute('position').array].filter((_, i) => i % 3 === 2)); if (o instanceof THREE.Sprite) v.push(o.position.z); }); return v; };

  it('is in place in the world, each drawing with a geometry of its own', () => {
    const ctx = frame(), own = new Set<THREE.BufferGeometry>(), { drawn } = ctx.riding!();
    ctx.scene.updateMatrixWorld(true);
    let count = 0;
    for (const root of drawn) root?.traverse((o) => {
      if (o instanceof THREE.Sprite) { count++; expect(o.parent!.matrixWorld.equals(new THREE.Matrix4())).toBe(true); return; }
      if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.LineSegments)) return;
      count++;
      expect(o.matrixWorld.equals(new THREE.Matrix4())).toBe(true);
      expect(own.has(o.geometry)).toBe(false);
      own.add(o.geometry);
    });
    expect(count).toBeGreaterThan(8);
  });

  it('follows a load changed while the deformed shape is on, and is given back where the new load is', () => {
    const ctx = frame();
    show(down);
    syncDeformed(ctx, 100);
    modelStore.updateLoad([...modelStore.loads][0]!.data.id, { fz: -40 });
    const old = ctx.loadGroup;
    syncLoads(ctx);
    expect(ctx.loadGroup).not.toBe(old);
    const rest = z(ctx);
    ctx.deformedSolids!.hideRest();
    z(ctx).forEach((v, i) => expect(v).toBeCloseTo(rest[i]! - 1, 4));
    ctx.deformedSolids!.hideRest();
    z(ctx).forEach((v, i) => expect(v).toBeCloseTo(rest[i]! - 1, 4));
    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    z(ctx).forEach((v, i) => expect(v).toBeCloseTo(rest[i]!, 5));
  });

  it('follows drawings put in a group it already carried', () => {
    const ctx = frame();
    show(down);
    syncDeformed(ctx, 100);
    const s = new THREE.Sprite();
    s.position.set(0, 0, 3);
    ctx.nodeLabelsGroup!.clear();
    ctx.nodeLabelsGroup!.add(s);
    ctx.deformedSolids!.hideRest();
    expect(s.position.z).toBeCloseTo(2, 5);
  });

  it('works each member out once for each field', () => {
    const ctx = frame(), spy = vi.mocked(stations.memberStations);
    show(down);
    syncDeformed(ctx, 1);
    spy.mockClear();
    show(() => [0, 0, -0.02]);
    syncDeformed(ctx, 1);
    expect(spy).toHaveBeenCalledTimes(modelStore.elements.size);
  });
});

describe('the colours of what is drawn as built', () => {
  it('follow the selection without laying the building out again', () => {
    const id = slab('joist'), ctx = drawnScene(), spy = vi.mocked(detail.buildingDetailSpecs);
    show(() => [0, 0, -0.01]);
    syncDeformed(ctx, 1);
    const tint = () => { let c: number[] = []; ctx.deformedSolids!.group.traverse((o) => { const a = (o as THREE.Mesh).geometry?.getAttribute('color'); if (a) c = [...a.array.slice(-3)]; }); return c.map((v) => Math.round(v * 1e4)); };
    const plain = tint();
    spy.mockClear();
    uiStore.selectPlates([id], true);
    ctx.deformedSolids!.recolor();
    const picked = tint();
    expect(picked).not.toEqual(plain);
    expect(picked).toEqual(new THREE.Color(detail.buildingDetailSpecs(true).slabs[0]!.color).toArray().map((v) => Math.round(v * 1e4)));
    uiStore.clearSelection();
    ctx.deformedSolids!.recolor();
    expect(tint()).toEqual(plain);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
