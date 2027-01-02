import { expect, it, vi } from 'vitest';
import * as diagrams from '../../engine/diagrams-3d';
import type { ElementForces3D } from '../../engine/types-3d';
import { modelStore } from '../../store/model.svelte';
import { createDiagramGroup3D } from '../diagram-render-3d';
import { disposeObject } from '../selection-helpers';
import { MAX_FILL_OPACITY } from '../result-colors';
import type { Mesh } from 'three';

function force(): ElementForces3D {
  return {
    elementId: 1, length: 5, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0,
    vzStart: 0, vzEnd: 0, myStart: 10, myEnd: 10, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false,
    releaseTStart: false, releaseTEnd: false,
    qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
}

it('samples once per member while retaining the diagram scale and geometry', () => {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
  const id = modelStore.addElement(a, b);
  const ef = { ...force(), elementId: id };
  const spy = vi.spyOn(diagrams, 'computeDiagram3D');
  const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, [ef], 'momentY', 1, false);
  try {
    expect(spy).toHaveBeenCalledTimes(1);
    const mesh = group.children.find(c => c.userData.type === 'diagram3dMesh') as Mesh;
    const positions = mesh.geometry.getAttribute('position');
    expect(positions.count).toBe(42);
    // The vertices are held from the group, which stands at the model's centre.
    expect(group.position.toArray()).toEqual([2.5, 0, 0]);
    expect(positions.getZ(0) + group.position.z).toBe(0);
    expect(positions.getZ(1) + group.position.z).toBeCloseTo(-0.4, 6);
    expect(positions.getX(40) + group.position.x).toBe(5);
    expect(positions.getZ(41) + group.position.z).toBeCloseTo(-0.4, 6);
  } finally { spy.mockRestore(); disposeObject(group); modelStore.clear(); }
});

it('does not share mutable diagram points between calls', () => {
  const first = diagrams.computeDiagram3D(force(), 'momentY');
  first.points[0].t = 99;
  first.points[0].value = 99;
  const next = diagrams.computeDiagram3D(force(), 'momentY');
  expect(next.points.map(p => p.t)).toEqual(Array.from({ length: 21 }, (_, i) => i / 20));
  expect(next.points.every(p => p.value === 10)).toBe(true);
});

it('retains off-grid point-load jumps and variable-member boundaries', () => {
  const ef = force();
  ef.pointLoadsZ = [{ a: 1.63, p: 7 }];
  const diagram = diagrams.computeDiagram3D(ef, 'shearZ');
  const t = 1.63 / 5;
  expect(diagram.points.find(p => p.t === t - 1e-6)?.value).toBe(0);
  expect(diagram.points.find(p => p.t === t + 1e-6)?.value).toBe(7);
  ef.pointLoadsZ = [];
  ef.pieces = [{ x0: 0, x1: 1.63, sectionId: 1, forces: { ...force(), length: 1.63 } },
    { x0: 1.63, x1: 5, sectionId: 1, forces: { ...force(), length: 3.37, myStart: 20 } }];
  const piecewise = diagrams.computeDiagram3D(ef, 'momentY');
  expect(piecewise.points.find(p => p.t === t)?.value).toBe(10);
  expect(piecewise.maxValue).toBe(20);
});

it('draws every member of a group with one set of materials and no sphere at a peak', async () => {
  const THREE = await import('three');
  const { createEnvelopeDiagramGroup3D } = await import('../diagram-render-3d');
  modelStore.clear();
  const nodes = [0, 5, 10, 15].map((x) => modelStore.addNode(x, 0, 0));
  const ids = [0, 1, 2].map((i) => modelStore.addElement(nodes[i]!, nodes[i + 1]!));
  const forces = ids.map((id, i) => ({ ...force(), elementId: id, myStart: 10 + i, myEnd: -(4 + i) }));
  const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, forces, 'momentY', 1, false);
  const tPositions = [0, 0.5, 1];
  const envelope = createEnvelopeDiagramGroup3D(modelStore.elements, modelStore.nodes, {
    kind: 'momentY', globalMax: 12,
    elements: ids.map((id, i) => ({ elementId: id, tPositions, posValues: [10 + i, 4, 0], negValues: [0, -3, -(6 + i)] })),
  } as never, 'momentY', 1, false);
  try {
    type Drawn = InstanceType<typeof THREE.Mesh>;
    const of = (root: typeof group, type: string) => root.children.filter((c) => c.userData.type === type) as Drawn[];
    const fills = of(group, 'diagram3dMesh'), outlines = of(group, 'diagram3dLine');
    expect([fills.length, outlines.length]).toEqual([3, 3]);
    expect(new Set(fills.map((m) => m.material)).size).toBe(1);
    expect(new Set(outlines.map((m) => m.material)).size).toBe(1);
    const fill = fills[0]!.material as InstanceType<typeof THREE.MeshBasicMaterial>;
    expect([fill.opacity, fill.transparent, fill.depthWrite, fill.side]).toEqual([MAX_FILL_OPACITY, true, false, THREE.DoubleSide]);
    expect(new Set(fills.map((m) => m.geometry)).size).toBe(3);
    // The closing lines of all the members are one object, two segments a member.
    const closing = of(group, 'diagram3dClosing') as unknown as InstanceType<typeof THREE.LineSegments>[];
    expect(closing.length).toBe(1);
    expect(closing[0]).toBeInstanceOf(THREE.LineSegments);
    const ends = closing[0]!.geometry.getAttribute('position');
    expect(ends.count).toBe(12);
    for (let member = 0; member < 3; member++) {
      const curve = fills[member]!.geometry.getAttribute('position');
      const last = curve.count - 2;
      // Baseline to curve at the member's first and last stations, as the member's own fill has them.
      expect([0, 1, 2, 3].map((v) => [ends.getX(4 * member + v), ends.getY(4 * member + v), ends.getZ(4 * member + v)]))
        .toEqual([0, 1, last, last + 1].map((v) => [curve.getX(v), curve.getY(v), curve.getZ(v)]));
    }
    expect(group.children.length).toBe(3 + 3 + 1);
    expect(group.children.some((c) => c instanceof THREE.InstancedMesh)).toBe(false);
    expect(envelope.children.some((c) => c instanceof THREE.InstancedMesh)).toBe(false);

    // An envelope keeps its two colours apart: one set a curve.
    for (const curve of ['pos', 'neg']) {
      const meshes = envelope.children.filter((c) => c.userData.type === 'diagram3dEnvelopeMesh' && c.userData.curve === curve) as Drawn[];
      expect(meshes.length).toBe(3);
      expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
      expect((meshes[0]!.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity).toBe(0.25);
    }
    const colours = new Set((envelope.children.filter((c) => c.userData.type === 'diagram3dEnvelopeMesh') as Drawn[])
      .map((m) => (m.material as InstanceType<typeof THREE.MeshBasicMaterial>).color.getHex()));
    expect(colours.size).toBe(2);
  } finally { disposeObject(group); disposeObject(envelope); modelStore.clear(); }
});

it('draws a diagram to the millimetre at survey coordinates: its vertices are held from the group, not from zero', async () => {
  const THREE = await import('three');
  modelStore.clear();
  const a = modelStore.addNode(500_000, 5_000_000, 12), b = modelStore.addNode(500_001, 5_000_000, 12);
  const id = modelStore.addElement(a, b);
  const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, [{ ...force(), elementId: id }], 'momentY', 1, false);
  try {
    group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 100);
    camera.position.set(500_000.5, 4_999_998, 12);
    camera.up.set(0, 0, 1);
    camera.lookAt(500_000.5, 5_000_000, 12);
    camera.updateMatrixWorld(true);
    const f = Math.fround;
    // The shader's product: a float32 model-view matrix on float32 vertices.
    const seenBy = (object: InstanceType<typeof THREE.Object3D>, [x, y, z]: number[]) => {
      const m = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld).elements.map(f);
      return [0, 1, 2].map((r) => f(f(f(f(m[r]! * x!) + f(m[4 + r]! * y!)) + f(m[8 + r]! * z!)) + m[12 + r]!));
    };
    const fill = group.children.find((child) => child.userData.type === 'diagram3dMesh') as InstanceType<typeof THREE.Mesh>;
    const vertices = fill.geometry.getAttribute('position');
    expect(vertices.count).toBe(42);
    const baseline = Array.from({ length: 21 }, (_, i) => seenBy(fill, [vertices.getX(2 * i), vertices.getY(2 * i), vertices.getZ(2 * i)]));
    const curve = Array.from({ length: 21 }, (_, i) => seenBy(fill, [vertices.getX(2 * i + 1), vertices.getY(2 * i + 1), vertices.getZ(2 * i + 1)]));
    for (let i = 1; i < 21; i++) {
      // 21 stations a metre apart in all: 50 mm from one to the next, along the camera's x.
      expect(baseline[i]![0]! - baseline[i - 1]![0]!).toBeCloseTo(0.05, 3);
      expect(curve[i]![0]! - curve[i - 1]![0]!).toBeCloseTo(0.05, 3);
    }
    // The moment is uniform: the curve stands the same 80 mm (8 % of the model's size) off the baseline everywhere.
    for (let i = 0; i < 21; i++) {
      expect(Math.hypot(curve[i]![0]! - baseline[i]![0]!, curve[i]![1]! - baseline[i]![1]!, curve[i]![2]! - baseline[i]![2]!)).toBeCloseTo(0.08, 3);
    }
    // The outline and the closing segments are held the same way and meet the fill.
    const outline = group.children.find((child) => child.userData.type === 'diagram3dLine') as unknown as InstanceType<typeof THREE.Mesh>;
    const drawn = outline.geometry.getAttribute('position');
    const first = seenBy(outline, [drawn.getX(0), drawn.getY(0), drawn.getZ(0)]);
    expect(Math.hypot(first[0]! - curve[0]![0]!, first[1]! - curve[0]![1]!, first[2]! - curve[0]![2]!)).toBeLessThan(1e-3);
    const closing = group.children.find((child) => child.userData.type === 'diagram3dClosing') as unknown as InstanceType<typeof THREE.Mesh>;
    const ends = closing.geometry.getAttribute('position');
    const from = seenBy(closing, [ends.getX(0), ends.getY(0), ends.getZ(0)]), to = seenBy(closing, [ends.getX(1), ends.getY(1), ends.getZ(1)]);
    expect(Math.hypot(from[0]! - baseline[0]![0]!, from[1]! - baseline[0]![1]!, from[2]! - baseline[0]![2]!)).toBeLessThan(1e-3);
    expect(Math.hypot(to[0]! - curve[0]![0]!, to[1]! - curve[0]![1]!, to[2]! - curve[0]![2]!)).toBeLessThan(1e-3);
    // In the world the fill is where the member is.
    const world = new THREE.Vector3(vertices.getX(0), vertices.getY(0), vertices.getZ(0)).applyMatrix4(fill.matrixWorld);
    expect(world.distanceTo(new THREE.Vector3(500_000, 5_000_000, 12))).toBeLessThan(1e-4);
  } finally { disposeObject(group); modelStore.clear(); }
});

it('leaves an instanced mesh marked as shared for its owner to dispose', async () => {
  const THREE = await import('three');
  const group = new THREE.Group();
  const owned = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 4, 2), new THREE.MeshBasicMaterial(), 2);
  const pooled = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 4, 2), new THREE.MeshBasicMaterial(), 2);
  pooled.userData.shared = true;
  group.add(owned, pooled);
  const calls = [vi.spyOn(owned, 'dispose'), vi.spyOn(pooled, 'dispose')];
  disposeObject(group);
  expect(calls.map((spy) => spy.mock.calls.length)).toEqual([1, 0]);
  pooled.geometry.dispose(); (pooled.material as InstanceType<typeof THREE.MeshBasicMaterial>).dispose(); pooled.dispose();
});
