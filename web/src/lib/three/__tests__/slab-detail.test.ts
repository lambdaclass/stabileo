import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildBuildingDetail, dimBuildingDetail, flightProfile } from '../slab-detail';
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

  const vertices = (g: THREE.Object3D) => {
    const out: THREE.Vector3[] = [];
    g.traverse((o) => { const p = (o as THREE.Mesh).geometry?.getAttribute?.('position'); if (p && (o as THREE.Mesh).isMesh) for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i)); });
    return out;
  };
  const inside = (p: { x: number; y: number }, poly: ReadonlyArray<{ x: number; y: number }>) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]!, b = poly[j]!; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r; }
    return r;
  };

  it('a hollow-core floor with an oblique side is cut along it, its planks and cores, not stepped', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 4, y: 4.8 }, { x: 0, y: 4.8 }];
    const vs = vertices(buildBuildingDetail([{ outline, top: 3, typology: 'hollowCore', thickness: 0.2, direction: 'x' }], [])!);
    expect(vs.length).toBeGreaterThan(0);
    // On the oblique side x = 6 − 2y/4.8: no point past it, and the planks reach it at every y.
    expect(vs.every((v) => v.x <= 6 - (2 * v.y) / 4.8 + 1e-6), 'nothing past the oblique side').toBe(true);
    const onSide = vs.filter((v) => Math.abs(v.x - (6 - (2 * v.y) / 4.8)) < 1e-6);
    expect(new Set(onSide.map((v) => Math.round(v.y * 10))).size, 'the side is met along its whole length').toBeGreaterThan(30);
  });

  it('a hole is left out of the planks, of a joist slab\'s topping and ribs, and of a composite slab', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4.8 }, { x: 0, y: 4.8 }];
    const hole = [{ x: 2, y: 2 }, { x: 3.5, y: 2 }, { x: 3.5, y: 3.2 }, { x: 2, y: 3.2 }];
    const shrunk = [{ x: 2.01, y: 2.01 }, { x: 3.49, y: 2.01 }, { x: 3.49, y: 3.19 }, { x: 2.01, y: 3.19 }];
    for (const spec of [
      { outline, holes: [hole], top: 3, typology: 'hollowCore', thickness: 0.2, direction: 'x' as const },
      { outline, holes: [hole], top: 3, typology: 'joist', thickness: 0.25, ribs: { ...DEFAULT_RIBS, direction: 'y' as const } },
      { outline, holes: [hole], top: 3, typology: 'composite', thickness: 0.12 },
    ]) {
      const g = buildBuildingDetail([spec], [])!;
      const vs = vertices(g);
      expect(vs.some((v) => inside(v, shrunk)), `${spec.typology}: no point inside the hole`).toBe(false);
      // A ray down through the hole's middle meets nothing.
      const ray = new THREE.Raycaster(new THREE.Vector3(2.75, 2.6, 10), new THREE.Vector3(0, 0, -1));
      const meshes: THREE.Mesh[] = [];
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const m = (o as THREE.Mesh).clone(); m.raycast = THREE.Mesh.prototype.raycast; meshes.push(m); } });
      expect(ray.intersectObjects(meshes, false), `${spec.typology}: open through the hole`).toHaveLength(0);
    }
  });

  it('a hollow-core floor covers exactly what is drawn: corners inside a plank and a hole off the planks\' joints', () => {
    const outline = [{ x: 0.05, y: 8 }, { x: 0, y: 2.6 }, { x: 2.1, y: 0 }, { x: 4.3, y: 0 }, { x: 6.4, y: 2.2 }, { x: 6.3, y: 8 }];
    const hole = [{ x: 2.4, y: 3.1 }, { x: 3.6, y: 3.1 }, { x: 3.6, y: 4.75 }, { x: 2.4, y: 4.75 }];
    const g = buildBuildingDetail([{ outline, holes: [hole], top: 3, typology: 'hollowCore', thickness: 0.2, direction: 'x' }], [])!;
    const meshes: THREE.Mesh[] = [];
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const m = (o as THREE.Mesh).clone(); m.raycast = THREE.Mesh.prototype.raycast; meshes.push(m); } });
    const near = (p: { x: number; y: number }, poly: ReadonlyArray<{ x: number; y: number }>) => poly.some((a, i) => {
      const b = poly[(i + 1) % poly.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) < 0.02;
    });
    const wrong: string[] = [];
    for (let x = -0.3; x <= 6.7; x += 0.1) for (let y = -0.3; y <= 8.3; y += 0.1) {
      const p = { x, y };
      if (near(p, outline) || near(p, hole) || Math.abs(y / 1.2 - Math.round(y / 1.2)) * 1.2 < 0.02) continue;
      const solid = inside(p, outline) && !inside(p, hole);
      const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1)).intersectObjects(meshes, false).length > 0;
      if (hit !== solid) wrong.push(`${x.toFixed(1)},${y.toFixed(1)}:${solid ? 'missing' : 'extra'}`);
    }
    expect(wrong, 'planks where drawn, and only there').toEqual([]);
  });

  it('a slab turned to an angle is built along it: hollow-core planks at 30° cover the slab, a joist slab\'s ribs run at 30°', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4.8 }, { x: 0, y: 4.8 }];
    const deg = 30, r = (deg * Math.PI) / 180, v = { x: -Math.sin(r), y: Math.cos(r) };
    const across = (p: { x: number; y: number }) => p.x * v.x + p.y * v.y;
    const lo = Math.min(...outline.map(across));
    const g = buildBuildingDetail([{ outline, top: 3, typology: 'hollowCore', thickness: 0.2, angle: deg }], [])!;
    const meshes: THREE.Mesh[] = [];
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const m = (o as THREE.Mesh).clone(); m.raycast = THREE.Mesh.prototype.raycast; meshes.push(m); } });
    const wrong: string[] = [];
    for (let x = -0.3; x <= 6.3; x += 0.15) for (let y = -0.3; y <= 5.1; y += 0.15) {
      const p = { x, y }, c = (across(p) - lo) / 1.2;
      if (Math.abs(c - Math.round(c)) * 1.2 < 0.02 || Math.min(Math.abs(x), Math.abs(x - 6), Math.abs(y), Math.abs(y - 4.8)) < 0.02) continue;
      const solid = x > 0 && x < 6 && y > 0 && y < 4.8;
      const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1)).intersectObjects(meshes, false).length > 0;
      if (hit !== solid) wrong.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    expect(wrong, 'planks over the slab and only there').toEqual([]);

    const j = vertices(buildBuildingDetail([{ outline, top: 3, typology: 'joist', thickness: 0.25, ribs: { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 }, angle: deg }], [])!);
    expect(j.every((p) => p.x > -1e-6 && p.x < 6 + 1e-6 && p.y > -1e-6 && p.y < 4.8 + 1e-6)).toBe(true);
    // Under the topping, the ribs' faces lie on lines at 30°: their offsets across take a rib's width and the gap.
    const ribs = j.filter((p) => p.z < 3 - 0.05 - 1e-4);
    const offs = [...new Set(ribs.map((p) => Math.round((across(p) - lo) * 1000) / 1000))].sort((a, b) => a - b);
    expect(offs.slice(0, 4)).toEqual([0.24, 0.36, 0.84, 0.96]);
  });

  it('under a deformed shape it is dimmed as the members are, so the ribs sagging inside it stay in sight, and comes back as it was', () => {
    const outline = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: 0, y: 6 }];
    const g = buildBuildingDetail([{ outline, top: 3, typology: 'joist', thickness: 0.3, ribs: { ...DEFAULT_RIBS, direction: 'x' } }], [], [{ a: { x: 0, y: 8 }, b: { x: 6, y: 8 }, z0: 0, z1: 3, thickness: 0.15 }])!;
    const looks = () => g.children.map((c) => { const m = (c as THREE.Mesh).material as THREE.Material; return [m.opacity, m.transparent, m.depthWrite]; });
    const before = looks();
    expect(before.some(([o]) => o === 1), 'the slab drawn opaque').toBe(true);
    dimBuildingDetail(g, true);
    for (const [o, t, d] of looks()) { expect(o).toBeLessThanOrEqual(0.2); expect(t).toBe(true); expect(d).toBe(false); }
    dimBuildingDetail(g, true);
    dimBuildingDetail(g, false);
    expect(looks()).toEqual(before);
  });
});
