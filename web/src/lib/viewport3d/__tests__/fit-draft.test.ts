import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { FIT_DIRECTION, tightFitDistance } from '../camera';
import { buildStructuralGrid } from '../../three/structural-grid-3d';
import type { StructuralGrid } from '../../model/grid';

const fov = (50 * Math.PI) / 180;
const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 64, height: 32, getContext: () => ctx }) }));
afterAll(() => vi.unstubAllGlobals());

function screenOf(p: THREE.Vector3, dist: number): { x: number; y: number } {
  const d = new THREE.Vector3(...FIT_DIRECTION).normalize();
  const right = new THREE.Vector3().crossVectors(d.clone().negate(), new THREE.Vector3(0, 0, 1)).normalize();
  const up = new THREE.Vector3().crossVectors(right, d.clone().negate());
  const depth = dist - p.dot(d);
  return { x: p.dot(right) / depth, y: p.dot(up) / depth };
}

describe('a tight fit', () => {
  it.each([[1.6], [0.75]])('puts the house box within 85 %% of the screen and touches it at aspect %f', (aspect) => {
    const size = { x: 10, y: 10, z: 5.6 };
    const dist = tightFitDistance(size, FIT_DIRECTION, fov, aspect);
    const tanY = Math.tan(fov / 2), tanX = tanY * aspect;
    let fx = 0, fy = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const s = screenOf(new THREE.Vector3((sx * size.x) / 2, (sy * size.y) / 2, (sz * size.z) / 2), dist);
      fx = Math.max(fx, Math.abs(s.x) / tanX);
      fy = Math.max(fy, Math.abs(s.y) / tanY);
    }
    expect(Math.max(fx, fy)).toBeCloseTo(0.85, 6);
    expect(Math.min(fx, fy)).toBeGreaterThan(0.4);
  });

  it('stands closer than the general fit, which sits 1.5 × the largest side along each axis', () => {
    const general = 1.5 * 10 * new THREE.Vector3(...FIT_DIRECTION).length();
    expect(tightFitDistance({ x: 10, y: 10, z: 5.6 }, FIT_DIRECTION, fov, 1.5)).toBeLessThan(general * 0.85);
  });
});

describe('the levels of a structural grid', () => {
  it('are named at the corner a fit sees at the building\'s left edge, outside it', () => {
    const grid: StructuralGrid = {
      axes: [
        ...[0, 3.5, 7, 10].map((at, i) => ({ id: `x${i}`, name: `${i + 1}`, axis: 'x' as const, at })),
        ...[0, 4, 7, 10].map((at, j) => ({ id: `y${j}`, name: 'ABCD'[j]!, axis: 'y' as const, at })),
      ],
      levels: [{ id: 'l0', name: 'Foundation', z: 0 }, { id: 'l1', name: 'Roof', z: 5.6 }],
    };
    const group = buildStructuralGrid(grid, null)!;
    const sprites = group.children.filter((c): c is THREE.Sprite => (c as THREE.Sprite).isSprite);
    const levelLabels = sprites.filter((s) => [0, 5.6].includes(s.position.z) && s.position.x > 10 && s.position.y < 0);
    expect(levelLabels).toHaveLength(2);
    const centre = new THREE.Vector3(5, 5, 2.8);
    const dist = tightFitDistance({ x: 10, y: 10, z: 5.6 }, FIT_DIRECTION, fov, 1.4);
    const leftmostCorner = Math.min(...[0, 10].flatMap((x) => [0, 10].flatMap((y) => [0, 5.6].map((z) => screenOf(new THREE.Vector3(x, y, z).sub(centre), dist).x))));
    for (const s of levelLabels) expect(screenOf(s.position.clone().sub(centre), dist).x).toBeLessThan(leftmostCorner);
  });
});
