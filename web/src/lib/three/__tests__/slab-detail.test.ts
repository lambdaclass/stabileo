import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildBuildingDetail, flightProfile } from '../slab-detail';
import { DEFAULT_RIBS } from '../../model/building/slab-systems';

const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

describe('the building drawn as built', () => {
  it('a flight rises in its steps from its foot to its head, its soffit a waist under the steps, parallel to the nosings', () => {
    const L = 4, H = 3, k = 17, w = 0.15;
    const p = flightProfile(L, H, 'stairs', k, w);
    const r = H / k, t = L / (k - 1);
    expect(p.filter(([x, z]) => z > 0 && Math.abs(z / r - Math.round(z / r)) < 1e-9 && Math.abs(x / t - Math.round(x / t)) < 1e-9).length, 'a nosing and an inner corner per step').toBe(2 * k - 1);
    expect(p).toContainEqual([L, H]);
    const n = Math.hypot(1, r / t);
    for (let i = 1; i < k; i++) expect(((r / t) * (i * t) - i * r + w * n) / n, `inner corner ${i} a waist over the soffit`).toBeCloseTo(w, 9);
    const g = buildBuildingDetail([], [{ flights: [{ a: { x: 0, y: 0 }, b: { x: L, y: 0 }, zA: 0, zB: H, kind: 'stairs', risers: k }], landings: [], width: 1.2, waist: w }])!;
    const b = box(g);
    expect(b.min.x).toBeCloseTo(0, 3);
    expect(b.max.x).toBeCloseTo(L, 3);
    expect(b.max.z).toBeCloseTo(H, 3);
    expect(b.min.z).toBeCloseTo(-w * n, 3);
    expect(b.max.y - b.min.y).toBeCloseTo(1.2, 3);
  });

  it('a landing has its top at its level and the waist under it; a flight going down is drawn from its foot all the same', () => {
    const land = [{ x: 3, y: -0.6 }, { x: 4.2, y: -0.6 }, { x: 4.2, y: 0.6 }, { x: 3, y: 0.6 }];
    const b = box(buildBuildingDetail([], [{ flights: [{ a: { x: 3, y: 0 }, b: { x: 0, y: 0 }, zA: 1.5, zB: 0, kind: 'stairs', risers: 9 }], landings: [{ z: 1.5, parts: [land] }], width: 1.2, waist: 0.15 }])!);
    expect(b.max.z).toBeCloseTo(1.5, 6);
    expect(b.max.x).toBeCloseTo(4.2, 6);
    const ramp = flightProfile(5, 0.4, 'ramp', 0, 0.2);
    expect(ramp[1]).toEqual([5, 0.4]);
  });

  it('a stair put on its supports as loads is drawn see-through, being no part of the analysis', () => {
    const g = buildBuildingDetail([], [{ flights: [{ a: { x: 0, y: 0 }, b: { x: 3, y: 0 }, zA: 0, zB: 1.5, kind: 'stairs', risers: 9 }], landings: [], width: 1.2, waist: 0.15, asLoads: true }])!;
    const m = (g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(m.transparent).toBe(true);
    expect(m.opacity).toBeLessThan(1);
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
