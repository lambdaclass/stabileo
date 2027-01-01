import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { boxPlanes, pointerRay, setBoxPlanes } from '../section-box';
import { buildRebarGroup, byDiameter, diameterColours, UNVERIFIED_REBAR } from '../rebar-3d-layer';
import type { Rebar3d } from '../../rc-sheets/rebar-3d';

const canvas = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 800, height: 400 }) } as unknown as HTMLElement;
const inside = (planes: THREE.Plane[], p: THREE.Vector3) => planes.every((pl) => pl.distanceToPoint(p) >= 0);
const bar = (dia: number, over: Partial<Rebar3d> = {}): Rebar3d => ({ element: 'C1', rows: ['C1'], family: 'column', kind: 'column', tone: 'column', dia, mandrel: 0.1, segments: [[[0, 0, 0], [0, 0, 3]]], ...over });

describe('the section box in the scene', () => {
  it('its planes keep a point exactly when the box holds it, and follow the box when it moves', () => {
    const planes = boxPlanes();
    for (const [min, max] of [[[0, 1, 2], [3, 4, 5]], [[-2, -2, -2], [-1, 0, 1]]] as const) {
      setBoxPlanes(planes, { min: [...min], max: [...max] });
      for (let x = -3; x <= 6; x += 0.75) for (let y = -3; y <= 6; y += 0.75) for (let z = -3; z <= 6; z += 0.75) {
        const held = [x, y, z].every((v, i) => v >= min[i]! && v <= max[i]!);
        expect(inside(planes, new THREE.Vector3(x, y, z))).toBe(held);
      }
    }
  });
});

describe('the ray under the pointer', () => {
  const persp = new THREE.PerspectiveCamera(50, 2, 0.1, 100);
  persp.position.set(4, -6, 5); persp.up.set(0, 0, 1); persp.lookAt(0, 0, 1);
  const ortho = new THREE.OrthographicCamera(-8, 8, 4, -4, 0.1, 100);
  ortho.position.set(4, -6, 5); ortho.up.set(0, 0, 1); ortho.lookAt(0, 0, 1); ortho.zoom = 2; ortho.updateProjectionMatrix();

  for (const [name, camera] of [['perspective', persp], ['orthographic', ortho]] as const) {
    it(`${name}: passes through the point drawn there, and a pixel reaches a pixel at its depth`, () => {
      camera.updateMatrixWorld();
      const p = new THREE.Vector3(0.7, 0.4, 1.3), ndc = p.clone().project(camera);
      const x = 100 + ((ndc.x + 1) / 2) * 800, y = 50 + ((1 - ndc.y) / 2) * 400;
      const { ray, reach } = pointerRay({ camera, canvas }, x, y, 1)!;
      const o = new THREE.Vector3(...ray.o), d = new THREE.Vector3(...ray.d);
      const along = p.clone().sub(o).dot(d);
      expect(o.clone().addScaledVector(d, along).distanceTo(p)).toBeLessThan(1e-6);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const moved = p.clone().addScaledVector(up, reach(along)).project(camera);
      expect(Math.abs(moved.y - ndc.y) * 200).toBeGreaterThan(0.9);
      expect(Math.abs(moved.y - ndc.y) * 200).toBeLessThan(1.1);
    });
  }

  it('a canvas with no size gives none', () => {
    expect(pointerRay({ camera: persp, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) } as unknown as HTMLElement }, 1, 1)).toBeNull();
  });
});

describe('the colour of a diameter', () => {
  it('follows the diameters of the whole job, thinnest first, whatever order they come in, and repeats none of the first six', () => {
    const c = diameterColours([25, 8, 16, 8, 12, 10, 20], false);
    expect([...c.keys()]).toEqual([8, 10, 12, 16, 20, 25]);
    expect(new Set(c.values()).size).toBe(6);
    expect(diameterColours([25, 8, 16, 12, 10, 20], false)).toEqual(c);
  });

  it('bars that do not verify stay magenta, apart from every diameter', () => {
    const colours = diameterColours([8, 16], true);
    const g = buildRebarGroup([bar(8), bar(16), bar(16, { unverified: true })], byDiameter(colours));
    const drawn = (g.children as THREE.InstancedMesh[]).map((m) => `#${(m.material as THREE.MeshStandardMaterial).color.getHexString()}`);
    expect(new Set(drawn)).toEqual(new Set([...colours.values(), UNVERIFIED_REBAR]));
  });

  it('every material takes the box\'s planes, and none without a box', () => {
    const planes = boxPlanes(), look = byDiameter(diameterColours([8, 16], false));
    const mats = (g: THREE.Group) => (g.children as THREE.InstancedMesh[]).map((m) => (m.material as THREE.Material).clippingPlanes);
    for (const p of mats(buildRebarGroup([bar(8), bar(16, { unverified: true })], { ...look, planes }))) expect(p).toBe(planes);
    for (const p of mats(buildRebarGroup([bar(8)], look))) expect(p ?? null).toBeNull();
  });
});
