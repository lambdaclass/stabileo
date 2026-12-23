/**
 * The concrete block of a joint drawn cut through the plate's centre: the half whose cut looks at
 * the eye is shown, and with a field of the steel the whole block is drawn faint instead.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { blockField, blockResult, showCutFacing } from '../joint-fe-block';
import type { FeBlockGeometry, FeBlockResult } from '../../connection/fe/types';

const shape: FeBlockGeometry = { origin: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size: [2, 2, 1] };
const nodes: [number, number, number][] = [];
for (const y of [-1, 0, 1]) for (const z of [-1, 0]) for (const x of [-1, 1]) nodes.push([x, y, z]);
const at = (x: number, y: number, z: number) => nodes.findIndex((n) => n[0] === x && n[1] === y && n[2] === z);
const block: FeBlockResult = {
  nodes, displacement: nodes.map(() => [0, 0, 0]),
  quads: [[at(-1, -1, 0), at(1, -1, 0), at(1, 0, 0), at(-1, 0, 0)], [at(-1, 0, 0), at(1, 0, 0), at(1, 1, 0), at(-1, 1, 0)]],
  section: [[at(-1, 0, -1), at(1, 0, -1), at(1, 0, 0), at(-1, 0, 0)]],
  minStress: nodes.map((n) => -1000 * (1 + n[2])), maxStress: nodes.map(() => 0), minStrain: nodes.map(() => 0), cracked: nodes.map(() => 0),
  maxCompression: 1000, maxCrushingStrain: 0, crackedVolume: 0, utilization: 0,
};

const triangles = (o: THREE.Object3D) => ((o.children[0] as THREE.Mesh).geometry.getIndex()!.count / 3);

describe('the concrete block drawn cut', () => {
  it('paints compression in MPa and keeps each half with the cut face', () => {
    expect(Math.max(...blockField(block, 'concreteCompression'))).toBeCloseTo(1, 12);
    const g = blockResult(block, shape, 'concreteCompression', { min: 0, max: 1 }, 1);
    expect(g.children).toHaveLength(2);
    for (const half of g.children) expect(triangles(half)).toBe(4);
  });

  it('shows the half whose cut looks at the eye as the eye goes round', () => {
    const g = blockResult(block, shape, 'concreteCompression', { min: 0, max: 1 }, 1);
    const shown = () => g.children.filter((h) => h.visible).map((h) => h.userData.half as number);
    showCutFacing(g, new THREE.Vector3(0, 5, 1));
    expect(shown()).toEqual([-1]);
    showCutFacing(g, new THREE.Vector3(0, -5, 1));
    expect(shown()).toEqual([1]);
  });

  it('draws the whole block faint under a field of the steel', () => {
    const g = blockResult(block, shape, 'stress', { min: 0, max: 1 }, 1);
    expect(g.children).toHaveLength(1);
    expect(triangles(g.children[0]!)).toBe(4);
    expect(((g.children[0]!.children[0] as THREE.Mesh).material as THREE.Material).transparent).toBe(true);
  });
});
