import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DeformedMembers, memberTextureSize, type MemberSolid } from '../deformed-members';
import { HEAD_TEXELS, ROW_TEXELS } from '../deform-materials';
import { memberStations, STATION_INTERVALS } from '../member-stations';
import { createElementGroup } from '../create-element-mesh';
import type { Displacement3D } from '../../engine/types-3d';
import type { Element, Section } from '../../store/model.svelte';

const section = { id: 1, name: 'R', a: 0.06, iz: 4.5e-4, iy: 2e-4, b: 0.2, h: 0.3, shape: 'rect' } as unknown as Section;
const still = (nodeId: number, d: Partial<Displacement3D> = {}) => ({ nodeId, ux: 0, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0, ...d }) as Displacement3D;

function solid(id: number, y: number, length: number, type: 'frame' | 'truss' = 'frame'): MemberSolid {
  const nodeI = { x: 0, y, z: 0 }, nodeJ = { x: length, y, z: 0 };
  const stations = memberStations({ id, type, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 } as Element, { nodeI, nodeJ, dispI: still(1), dispJ: still(2, { uz: 0.01, ry: 0.002 }), roll: 0 })!;
  const { ex, ey, ez } = stations;
  const group = createElementGroup(nodeI, nodeJ, { elementId: id, elementType: type, section, renderMode: 'sections', localAxes: { ex: [...ex] as never, ey: [...ey] as never, ez: [...ez] as never } });
  const mesh = group.children[0] as THREE.Mesh;
  return { id, nodeI, nodeJ, stations, mesh, edges: mesh.children[0] as THREE.LineSegments, frame: 'profile', color: () => new THREE.Color(0xff0000) };
}
const texels = (m: DeformedMembers) => (m as unknown as { data: Float32Array }).data;

describe('the members drawn deformed', () => {
  it('share one mesh when they share a section, whatever their lengths', () => {
    const m = new DeformedMembers([solid(1, 0, 4), solid(2, 3, 6), solid(3, 6, 4, 'truss')], { value: 1 });
    const faces = m.group.children.filter((c) => c instanceof THREE.Mesh) as THREE.Mesh[];
    expect(faces.map((f) => (f.geometry as THREE.InstancedBufferGeometry).instanceCount).sort()).toEqual([1, 2]);
  });

  it('span their whole length, cut along it where they bend and not where they stay straight', () => {
    const cuts = (s: MemberSolid) => {
      const p = (new DeformedMembers([s], { value: 1 }).group.children[0] as THREE.Mesh).geometry.getAttribute('position');
      return new Set(Array.from({ length: p.count }, (_, i) => +p.getZ(i).toFixed(5)));
    };
    const bent = cuts(solid(1, 0, 4));
    expect(bent.size).toBe(17);
    expect([Math.min(...bent), Math.max(...bent)]).toEqual([0, 1]);
    expect(cuts(solid(1, 0, 4, 'truss')).size).toBe(2);
  });

  it('hold each one\'s motion, moved in place by another field', () => {
    const s = solid(1, 0, 4), m = new DeformedMembers([s], { value: 1 });
    const tip = (HEAD_TEXELS + STATION_INTERVALS) * 4;
    expect(texels(m)[tip + 2]).toBeCloseTo(0.01, 6);
    const stations = { ...s.stations, u: s.stations.u.map((v) => v * 3) };
    m.setStations(1, stations);
    expect(texels(m)[tip + 2]).toBeCloseTo(0.03, 6);
  });

  it('take the colour of the member at rest again when asked', () => {
    const color = new THREE.Color(0x00ff00), m = new DeformedMembers([{ ...solid(1, 0, 4), color: () => color }], { value: 1 });
    const at = (HEAD_TEXELS - 1) * 4;
    expect([...texels(m).slice(at, at + 3)]).toEqual([0, 1, 0]);
    color.set(0xff0000);
    m.recolor();
    expect([...texels(m).slice(at, at + 3)]).toEqual([1, 0, 0]);
  });

  it('keep a large model\'s data within a texture every GPU takes', () => {
    const [w, h] = memberTextureSize(100_000);
    expect(w).toBeLessThanOrEqual(4096);
    expect(h).toBeLessThanOrEqual(4096);
    expect(w % ROW_TEXELS).toBe(0);
  });
});
