import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildBuildingDetail } from '../slab-detail';
import { DEFAULT_RIBS } from '../../model/building/slab-systems';

const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

describe('the building drawn as built', () => {
  it('a flight\'s steps rise from its foot to its head along it, across its width, over the line of its waist', () => {
    const g = buildBuildingDetail([], [{ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, zA: 0, zB: 3, risers: 17, width: 1.2 }])!;
    const b = box(g);
    expect(b.min.x).toBeCloseTo(0, 3);
    expect(b.max.x).toBeCloseTo(4, 3);
    expect(b.min.z).toBeCloseTo(0, 3);
    expect(b.max.z).toBeCloseTo(3, 3);
    expect(b.max.y - b.min.y).toBeCloseTo(1.2, 3);
  });

  it('a waffle hangs its ribs under its topping down to the full depth, and keeps its drop panels solid', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }];
    const g = buildBuildingDetail([{ outline, top: 3, typology: 'waffle', thickness: 0.2, ribs: { ...DEFAULT_RIBS, direction: 'x' }, zones: [{ outline: [[0, 0], [1, 0], [1, 1], [0, 1]], thickness: DEFAULT_RIBS.h }] }], [])!;
    const b = box(g);
    expect(b.max.z).toBeCloseTo(3, 6);
    expect(b.min.z).toBeCloseTo(3 - DEFAULT_RIBS.h, 6);
  });

  it('a hollow-core floor is its planks of full depth, and a composite slab sits over its deck', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4.8 }, { x: 0, y: 4.8 }];
    const hc = box(buildBuildingDetail([{ outline, top: 3, typology: 'hollowCore', thickness: 0.2 }], [])!);
    expect(hc.min.z).toBeCloseTo(2.8, 6);
    const co = box(buildBuildingDetail([{ outline, top: 3, typology: 'composite', thickness: 0.12 }], [])!);
    expect(co.min.z, "the sheet drawn just under the deck").toBeCloseTo(2.878, 3);
  });
});
