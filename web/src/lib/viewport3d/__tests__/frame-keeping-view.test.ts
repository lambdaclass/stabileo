import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { coveredTopPx, frameKeepingView } from '../camera';

const nodes = new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 10, y: 0, z: 0 }], [3, { x: 10, y: 6, z: 4 }]]);

function controlsAt(target: THREE.Vector3) {
  return { target, update() {} } as unknown as Parameters<typeof frameKeepingView>[1];
}

describe('fitting the model without turning the camera', () => {
  it('keeps the direction the camera looks from and centres the model', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    cam.position.set(-30, 5, 2);
    const target = new THREE.Vector3(-20, 5, 2);
    const before = cam.position.clone().sub(target).normalize();
    frameKeepingView(cam, controlsAt(target), nodes, new THREE.OrthographicCamera());
    const after = cam.position.clone().sub(target).normalize();
    expect(after.angleTo(before)).toBeLessThan(1e-9);
    expect(target.x).toBeCloseTo(5);
    expect(target.y).toBeCloseTo(3);
    expect(target.z).toBeCloseTo(2);
    expect(cam.position.distanceTo(target)).toBeCloseTo(15);
  });
});

describe('fitting the model below the cards that float over the viewer', () => {
  const portal = new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 4, y: 0, z: 0 }], [3, { x: 4, y: 0, z: 3 }], [4, { x: 0, y: 0, z: 3 }]]);
  const H = 555;
  const W = 740;
  const view = { clientHeight: H, clientWidth: W } as HTMLElement;

  function framedRows(covered: number, ortho: boolean) {
    const orthoCam = new THREE.OrthographicCamera();
    const cam = ortho ? orthoCam : new THREE.PerspectiveCamera(50, W / H, 0.1, 1000);
    cam.up.set(0, 0, 1);
    cam.position.set(10, 10, 6);
    const target = new THREE.Vector3(0, 0, 0);
    frameKeepingView(cam, controlsAt(target), portal, orthoCam, view, covered);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    return [...portal.values()].map((n) => {
      const p = new THREE.Vector3(n.x, n.y, n.z).project(cam);
      return { row: ((1 - p.y) / 2) * H, col: ((p.x + 1) / 2) * W };
    });
  }

  for (const ortho of [false, true]) {
    it(`keeps every node out of a band covering the top ${ortho ? '(orthographic)' : '(perspective)'}`, () => {
      const covered = 140;
      const clearance = ortho ? 0 : (1 - 0.8) * (H - covered) / 2 - 0.5;
      expect(framedRows(0, ortho).some((p) => p.row < covered)).toBe(true);
      for (const p of framedRows(covered, ortho)) {
        expect(p.row).toBeGreaterThan(covered + clearance);
        expect(p.row).toBeLessThan(H - clearance);
        expect(p.col).toBeGreaterThan(0);
        expect(p.col).toBeLessThan(W);
      }
    });
  }

  it('keeps an oblique perspective view out of a band covering the top half', () => {
    const tilted = new Map([[1, { x: 0, y: 0, z: 4 }], [2, { x: 4, y: 4, z: 0 }], [3, { x: 4, y: 4, z: 4 }]]);
    const clearance = (1 - 0.8) * (H / 4) - 0.5;
    for (const up of [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)]) {
      const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 1000);
      cam.up.copy(up);
      const target = new THREE.Vector3(2, 2, 2);
      cam.position.copy(target).add(new THREE.Vector3(-1, -1, 1));
      frameKeepingView(cam, controlsAt(target), tilted, new THREE.OrthographicCamera(), view, H / 2);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      for (const n of tilted.values()) {
        const p = new THREE.Vector3(n.x, n.y, n.z).project(cam);
        const row = ((1 - p.y) / 2) * H, col = ((p.x + 1) / 2) * W;
        expect(row, `node at ${n.x},${n.y},${n.z}, up ${up.toArray()}`).toBeGreaterThan(H / 2 + clearance);
        expect(row).toBeLessThan(H - clearance);
        expect(col).toBeGreaterThan(0);
        expect(col).toBeLessThan(W);
      }
    }
  });

  it('reads how far the cards over the top of the viewer reach, ignoring ones beside it or low in it', () => {
    const rect = { top: 140, left: 0, right: 740, height: 555 };
    expect(coveredTopPx(rect, [])).toBe(0);
    expect(coveredTopPx(rect, [{ top: 150, bottom: 237, left: 10, right: 556 }])).toBe(97);
    expect(coveredTopPx(rect, [{ top: 150, bottom: 237, left: 760, right: 900 }])).toBe(0);
    expect(coveredTopPx(rect, [{ top: 600, bottom: 650, left: 10, right: 200 }])).toBe(0);
    expect(coveredTopPx(rect, [{ top: 150, bottom: 150, left: 10, right: 200 }])).toBe(0);
    expect(coveredTopPx(rect, [{ top: 150, bottom: 600, left: 10, right: 200 }])).toBe(277.5);
  });
});
