import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { frameKeepingView } from '../camera';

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
