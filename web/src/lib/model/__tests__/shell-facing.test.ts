import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { historyStore, modelStore } from '../../store';
import { applyPlateMeshes, createPlate, planPlateMesh } from '../../store/physical-plates';
import { convertQuadToFlight } from '../stair-convert';
import { facesDown, turnSlabShellsUp } from '../shell-facing';
import { layoutCirculation, type CirculationSpec } from '../building/circulation';
import { placeCirculationAsLoads } from '../building/circulation-on-plan';
import { carriedUnderRay } from '../../viewport3d/building-detail';

const up = (q: number) => !facesDown(modelStore.quads.get(q)!.nodes.map((n) => modelStore.nodes.get(n)!));

describe('a slab\'s, a stair\'s and a ramp\'s shells face up', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('a plate drawn clockwise, flat or inclined, is meshed facing up', () => {
    for (const pts of [[[0, 0, 3], [0, 3, 3], [4, 3, 3], [4, 0, 3]], [[0, 0, 0], [0, 2, 0], [6, 2, 1], [6, 0, 1]]] as const) {
      modelStore.clear();
      const ns = pts.map(([x, y, z]) => modelStore.addNode(x, y, z));
      const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.15 }) as { id: number };
      applyPlateMeshes([planPlateMesh(id)!]);
      const quads = modelStore.model.groups.get(id)!.members.quads ?? [];
      expect(quads.length).toBeGreaterThan(0);
      expect(quads.every(up)).toBe(true);
    }
  });

  it('a quad drawn clockwise turned into a flight faces up, and still divides along its run', () => {
    const ns = [[0, 0], [0, 1.2], [3, 1.2], [3, 0]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
    const q = modelStore.addQuad(ns as [number, number, number, number], 1, 0.15);
    const r = convertQuadToFlight(q, 0, 1.5, { divisions: 3, materialId: 1, waist: 0.15, stepLoad: 0, deadCase: 1 })!;
    expect(r.quadIds).toHaveLength(3);
    expect(r.quadIds.every(up)).toBe(true);
    for (const id of r.quadIds) {
      const p = modelStore.quads.get(id)!.nodes.map((n) => modelStore.nodes.get(n)!);
      expect(Math.max(...p.map((n) => n.y)) - Math.min(...p.map((n) => n.y))).toBeCloseTo(1.2, 9);
    }
  });

  it('a stored project\'s slab shell facing down turns up on opening, with its corner loads, its local load and its gradient', () => {
    const snap = {
      nodes: [[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 0, y: 2, z: 3 }], [3, { id: 3, x: 2, y: 2, z: 3 }], [4, { id: 4, x: 2, y: 0, z: 3 }], [5, { id: 5, x: 0, y: 0, z: 0 }], [6, { id: 6, x: 0, y: 2, z: 0 }], [7, { id: 7, x: 0, y: 2, z: 3 }]] as Array<[number, { id: number; x: number; y: number; z?: number }]>,
      quads: [[1, { nodes: [1, 2, 3, 4], offset: { frame: 'local', x: 0.1, y: 0.2, z: 0.05 } }], [2, { nodes: [1, 2, 3, 4] }], [3, { nodes: [5, 6, 7, 1] }]] as Array<[number, { nodes: number[]; offset?: { frame: string; x: number; y: number; z: number } }]>,
      loads: [
        { type: 'surface3d', data: { quadId: 1, q: 2, qNodes: [1, 2, 3, 4] } },
        { type: 'surface3d', data: { quadId: 1, q: 5, frame: 'local' } },
        { type: 'thermalQuad3d', data: { quadId: 1, dtUniform: 10, dtGradient: 4 } },
      ],
      groups: [[9, { kind: 'physicalMember', members: { quads: [1, 3] }, data: { kind: 'slab' } }]] as Array<[number, { kind: string; members: { quads?: number[] }; data?: Record<string, unknown> }]>,
    };
    expect(turnSlabShellsUp(snap)).toBe(1);
    expect(snap.quads[0]![1].nodes).toEqual([1, 4, 3, 2]);
    expect(snap.quads[1]![1].nodes, 'a shell of no slab is left as drawn').toEqual([1, 2, 3, 4]);
    expect(snap.quads[2]![1].nodes, 'an upright one too').toEqual([5, 6, 7, 1]);
    expect(snap.quads[0]![1].offset).toEqual({ frame: 'local', x: 0.2, y: 0.1, z: -0.05 });
    expect(snap.loads[0]!.data.qNodes).toEqual([1, 4, 3, 2]);
    expect(snap.loads[1]!.data.q).toBe(-5);
    expect(snap.loads[2]!.data.dtGradient).toBe(-4);
    expect(turnSlabShellsUp(snap), 'once').toBe(0);
  });

  it('a stair put on its supports as loads is met by a click on its drawing', () => {
    const spec: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], width: 1.2, zFrom: 0, zTo: 2.5, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculationAsLoads(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 3 });
    const hit = carriedUnderRay(new THREE.Ray(new THREE.Vector3(2, 0, 10), new THREE.Vector3(0, 0, -1)));
    expect(hit?.id).toBe(r.groupId);
    expect(carriedUnderRay(new THREE.Ray(new THREE.Vector3(2, 3, 10), new THREE.Vector3(0, 0, -1)))).toBeNull();
  });
});
