import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { CarrierIndex } from '../carrier-index';
import { DeformedShells, type ShellDetail, type ShellSolid } from '../deformed-shells';
import { Riders } from '../deformed-riders';
import type { MemberStations } from '../member-stations';
import { prismLayersGeometry } from '../physical-mesh';
import { detailPieces } from '../slab-detail';
import { ShellField } from '../shell-field';
import type { Displacement3D } from '../../engine/types-3d';

type P = { x: number; y: number; z: number };
const white = new THREE.Color(1, 1, 1), red = new THREE.Color(1, 0, 0);

/** nx × ny shells of a floor at `z`, rising `slope` along x, cut to their own outline as the frame cuts them when `net`. */
function floor(nx: number, ny: number, o: { net?: boolean; slope?: number; z?: number; bare?: boolean } = {}) {
  const L = 9 / 7, W = 8 / 6, z = o.z ?? 3.37, id = (i: number, j: number) => j * (nx + 1) + i + 1;
  const at = (i: number, j: number): P => ({ x: 0.13 + i * L, y: 0.07 + j * W, z: z + i * L * (o.slope ?? 0) });
  const shells: ShellSolid[] = [], nodes: P[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) nodes.push(at(i, j));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const net = o.net ? prismLayersGeometry([{ z0: z - 0.06, z1: z + 0.06, polygons: [{ outer: c.map((p) => [p.x, p.y]), holes: [] }] }] as never)! : undefined;
    shells.push({ key: `q${shells.length}`, nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], corners: c, thickness: 0.12, color: () => white, ...(net ? { net } : {}), ...(o.bare ? { bare: true } : {}) });
  }
  return { shells, nodes, w: nx * L, h: ny * W };
}
const still = (nodeId: number): Displacement3D => ({ nodeId, ux: 0, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 });
const wavy = (nodes: P[]) => nodes.map((_, k) => ({ nodeId: k + 1, ux: 3e-4 * Math.sin(k), uy: 2e-4 * Math.cos(k), uz: -0.02 * Math.sin(k * 0.7), rx: 4e-3 * Math.cos(k), ry: 5e-3 * Math.sin(k), rz: 1e-4 }));
/** The motion of a rigid body turned by a small `w` about `c` and moved by `t`. */
const rigid = (nodes: P[], c: P, w: P, t: P) => nodes.map((p, k) => {
  const [x, y, z] = [p.x - c.x, p.y - c.y, p.z - c.z];
  return { nodeId: k + 1, ux: t.x + w.y * z - w.z * y, uy: t.y + w.z * x - w.x * z, uz: t.z + w.x * y - w.y * x, rx: w.x, ry: w.y, rz: w.z };
});

/** Where the vertex shader puts each vertex. */
function drawn(o: THREE.Object3D, s: number): THREE.Vector3[] {
  const g = (o as THREE.Mesh).geometry, A = (n: string) => g.getAttribute(n) as THREE.BufferAttribute;
  return Array.from({ length: A('position').count }, (_, i) => {
    const n = new THREE.Vector3().fromBufferAttribute(A('aDirector'), i), h = A('aDirector').getW(i);
    const d = n.clone().addScaledVector(new THREE.Vector3().fromBufferAttribute(A('aTilt'), i), s).normalize();
    return new THREE.Vector3().fromBufferAttribute(A('position'), i).addScaledVector(n, -h).addScaledVector(new THREE.Vector3().fromBufferAttribute(A('aDisp'), i), s).addScaledVector(d, h);
  });
}

describe('a slab cut by its frame, drawn deformed', () => {
  it('has no gap between its pieces: every edge inside its top is shared by two triangles', () => {
    const { shells, nodes } = floor(6, 5, { net: true });
    const mesh = new DeformedShells(shells, wavy(nodes), { look: 'solid', curved: true, edgeColor: 0 }, { value: 1 }).group.children[0] as THREE.Mesh;
    const pts = drawn(mesh, 60), h = mesh.geometry.getAttribute('aDirector') as THREE.BufferAttribute;
    const edges = new Map<string, number>(), key = (p: THREE.Vector3) => p.toArray().map((v) => Math.round(v * 1e6)).join();
    for (let i = 0; i < pts.length; i += 3) {
      if ([0, 1, 2].some((k) => h.getW(i + k) < 0.05)) continue;
      const k = [0, 1, 2].map((j) => key(pts[i + j]!));
      if (new Set(k).size < 3) continue;
      for (let j = 0; j < 3; j++) { const [a, b] = [k[j]!, k[(j + 1) % 3]!].sort(); edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1); }
    }
    expect([...edges.values()].filter((n) => n === 1)).toHaveLength((6 + 5) * 2 * 6);
    expect([...edges.values()].filter((n) => n !== 1 && n !== 2)).toEqual([]);
  });

  it('carries the part of it past its shell\'s edge along with that edge', () => {
    const { shells, nodes } = floor(1, 1);
    const c = shells[0]!.corners;
    const out = c.map((p, k) => [p.x + (k === 1 || k === 2 ? 0.2 : 0), p.y] as [number, number]);
    shells[0]!.net = prismLayersGeometry([{ z0: 3.31, z1: 3.43, polygons: [{ outer: out, holes: [] }] }] as never)!;
    const sag = nodes.map((_, k) => ({ ...still(k + 1), uz: -0.01, ry: k % 2 ? 0.02 : -0.02 }));
    const z = drawn(new DeformedShells(shells, sag, { look: 'solid', curved: true, edgeColor: 0 }, { value: 1 }).group.children[0]!, 1).filter((p) => p.x > c[1]!.x + 0.15).map((p) => p.z);
    expect(Math.min(...z)).toBeCloseTo(3.31 - 0.01, 4);
    expect(Math.max(...z)).toBeCloseTo(3.43 - 0.01, 4);
  });
});

describe('what is drawn on the shells that carry it', () => {
  const box = (lo: P, hi: P) => {
    const g = new THREE.BoxGeometry(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z).toNonIndexed();
    g.translate((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
    return Array.from(g.getAttribute('position').array);
  };
  const build = (f: ReturnType<typeof floor>, d: Displacement3D[], details: ShellDetail[]) => new DeformedShells(f.shells, d, { look: 'solid', curved: true, edgeColor: 0 }, { value: 1 }, details);

  it('turns and moves with them: a step over a flight that goes round as a rigid body does the same', () => {
    fc.assert(fc.property(fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), (a, b, c) => {
      const f = floor(3, 2, { slope: 0.6, bare: true }), w = { x: a * 1e-4, y: b * 1e-4, z: c * 1e-4 }, t = { x: 0.01, y: -0.02, z: 0.03 }, o = { x: 1, y: 1, z: 3 };
      const step = box({ x: 1, y: 0.3, z: 3.9 }, { x: 1.4, y: 2, z: 4.2 });
      const s = build(f, rigid(f.nodes, o, w, t), [{ triangles: step, on: f.shells.map((q) => q.key), color: () => red }]);
      const at = (s.group.children[0] as THREE.Mesh).geometry.getAttribute('position');
      drawn(s.group.children[0]!, 1).forEach((p, i) => {
        const [x, y, z] = [at.getX(i) - o.x, at.getY(i) - o.y, at.getZ(i) - o.z];
        expect(p.distanceTo(new THREE.Vector3(at.getX(i) + t.x + w.y * z - w.z * y, at.getY(i) + t.y + w.z * x - w.x * z, at.getZ(i) + t.z + w.x * y - w.y * x))).toBeLessThan(2e-4);
      });
    }), { numRuns: 25 });
  });

  it('takes the place of the shells it covers, in its own colour, and at rest is what was given', () => {
    const f = floor(2, 2, { bare: true }), slab = box({ x: 0.2, y: 0.2, z: 3.2 }, { x: 2.4, y: 2.4, z: 3.43 });
    const g = (build(f, [], [{ triangles: slab, on: ['q0', 'q1', 'q2', 'q3'], color: () => red }]).group.children[0] as THREE.Mesh).geometry;
    const got = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
    [0.2, 0.2, 3.2, 2.4, 2.4, 3.43].forEach((v, k) => expect([...got.min.toArray(), ...got.max.toArray()][k]).toBeCloseTo(v, 5));
    expect([...new Set(Array.from(g.getAttribute('color').array))].sort()).toEqual([0, 1]);
    expect(g.getAttribute('color').getY(0)).toBe(0);
  });

  it('bends between its ends: a rib with no vertex in the middle still sags there', () => {
    const f = floor(4, 1, { bare: true }), sag = f.nodes.map((p, k) => ({ ...still(k + 1), uz: -0.1 * Math.sin((Math.PI * (p.x - 0.13)) / f.w) }));
    const rib = box({ x: 0.13, y: 0.5, z: 3.1 }, { x: 0.13 + f.w, y: 0.6, z: 3.3 });
    const low = Math.min(...drawn(build(f, sag, [{ triangles: rib, on: f.shells.map((q) => q.key), color: () => red }]).group.children[0]!, 1).map((p) => p.z));
    expect(low).toBeLessThan(3.1 - 0.095);
  });

  const composite = (f: ReturnType<typeof floor>, angle: number) => {
    const [x0, y0, x1, y1] = [0.13, 0.07, 0.13 + f.w, 0.07 + f.h];
    const [slab] = detailPieces([{ id: 1, outline: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], holes: [], top: 3.43, typology: 'composite', thickness: 0.12, angle }], []);
    const g = (build(f, wavy(f.nodes), [{ triangles: slab!.triangles, on: f.shells.map((q) => q.key), color: () => red }]).group.children[0] as THREE.Mesh).geometry;
    return { g, at: ['position', 'aDirector', 'aDisp', 'aTilt'].map((n) => g.getAttribute(n) as THREE.BufferAttribute) };
  };

  it('has no seam: where two triangles of its top meet they are given the very same numbers', () => {
    const { at } = composite(floor(7, 6, { bare: true }), 17), places = new Map<string, string>();
    let met = 0;
    for (let i = 0; i < at[0]!.count; i++) {
      if (Math.abs(at[0]!.getZ(i) - 3.43) > 1e-5) continue;
      const place = [0, 1].map((k) => Math.round(at[0]!.getComponent(i, k) * 1e4)).join(), all = at.flatMap((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k))).join();
      if (places.has(place)) { met++; expect(all).toBe(places.get(place)); } else places.set(place, all);
    }
    expect(met).toBeGreaterThan(300);
  });

  it('never runs a rib through the slab over it: each point of the rib moves as the slab does right above', () => {
    const { at: [P, , U] } = composite(floor(7, 6, { bare: true }), 17), tops: number[] = [], ribs: number[] = [];
    for (let i = 0; i < P!.count; i += 3) {
      const z = [0, 1, 2].map((k) => P!.getZ(i + k));
      if (z.every((v) => Math.abs(v - 3.43) < 1e-5)) tops.push(i); else if (z.some((v) => v < 3.36)) ribs.push(i, i + 1, i + 2);
    }
    let seen = 0;
    for (const r of ribs.filter((_, k) => k % 11 === 0)) for (const t of tops) {
      const [x, y] = [0, 1, 2].map((k) => P!.getX(t + k)).map((v, k) => [v, P!.getY(t + k)] as const).reduce<[number[], number[]]>((o, [a, b]) => { o[0].push(a); o[1].push(b); return o; }, [[], []]);
      const det = (x![1]! - x![0]!) * (y![2]! - y![0]!) - (x![2]! - x![0]!) * (y![1]! - y![0]!), dx = P!.getX(r) - x![0]!, dy = P!.getY(r) - y![0]!;
      const a = (dx * (y![2]! - y![0]!) - (x![2]! - x![0]!) * dy) / det, b = ((x![1]! - x![0]!) * dy - dx * (y![1]! - y![0]!)) / det;
      if (a < 0 || b < 0 || a + b > 1) continue;
      seen++;
      for (let k = 0; k < 3; k++) expect((1 - a - b) * U!.getComponent(t, k) + a * U!.getComponent(t + 1, k) + b * U!.getComponent(t + 2, k)).toBeCloseTo(U!.getComponent(r, k), 5);
      break;
    }
    expect(seen).toBeGreaterThan(200);
  });

  it('is left out when none of its shells is drawn', () => {
    expect((build(floor(1, 1), [], [{ triangles: box({ x: 0, y: 0, z: 9 }, { x: 1, y: 1, z: 10 }), on: ['q9'], color: () => red }]).group.children[0] as THREE.Mesh).geometry.boundingBox).toBeNull();
  });
});

describe('what a point stands on', () => {
  it('is the nearest of all the shells and lines', () => {
    const f = floor(5, 4, { slope: 0.3 }), field = new ShellField(f.shells, true);
    const lines = f.nodes.slice(0, 12).map((p) => ({ a: { ...p, z: 0 }, b: p }));
    const all = f.shells.map((_, i) => i), index = new CarrierIndex(field.frames, all, lines);
    fc.assert(fc.property(fc.double({ min: 0, max: 6, noNaN: true }), fc.double({ min: 0, max: 5, noNaN: true }), fc.double({ min: 2.5, max: 5, noNaN: true }), (x, y, z) => {
      const one = Math.min(...all.map((i) => new CarrierIndex(field.frames, [i]).nearest({ x, y, z })?.distance ?? Infinity), ...lines.map((l) => new CarrierIndex(field.frames, [], [l]).nearest({ x, y, z })?.distance ?? Infinity));
      expect(index.nearest({ x, y, z })!.distance).toBeCloseTo(one, 9);
    }), { numRuns: 60 });
  });
});

describe('what goes with the structure without turning', () => {
  const f = floor(3, 3), down = f.nodes.map((_, k) => ({ ...still(k + 1), ux: 0.002, uz: -0.01 }));
  const arrows = () => {
    const g = new THREE.Group(), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([1, 1, 4.4, 1, 1, 3.37, 2, 2, 4.4, 2, 2, 3.37], 3));
    const env = new THREE.BufferGeometry();
    env.setAttribute('position', new THREE.Float32BufferAttribute([1, 1, 4.4, 2, 2, 4.4], 3));
    const cone = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1);
    cone.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1, 1, 3.37));
    const value = new THREE.Sprite();
    value.position.set(1, 1, 4.4);
    g.add(new THREE.LineSegments(geo), new THREE.LineSegments(env), cone, value);
    return { g, geo, env, cone, value };
  };
  const numbers = (a: ReturnType<typeof arrows>) => [...a.geo.getAttribute('position').array, ...a.env.getAttribute('position').array, ...a.cone.instanceMatrix.array.slice(12, 15), ...a.value.position.toArray()];

  it('a load keeps its arrows, their heads, the line over them and its value on the slab, and is given back as it was', () => {
    const a = arrows(), before = numbers(a), r = new Riders(f.shells, [], true);
    r.add(a.g);
    r.move(down, new Map());
    r.to(100);
    numbers(a).forEach((v, i) => expect(v - before[i]!).toBeCloseTo([0.2, 0, -1][i % 3]!, 5));
    r.release();
    expect(numbers(a)).toEqual(before);
  });

  it('a load on a member follows the member between its ends', () => {
    const xi = Array.from({ length: 17 }, (_, i) => i / 16), u = new Float32Array(51);
    xi.forEach((t, i) => { u[i * 3 + 2] = -0.01 * Math.sin(Math.PI * t); });
    const r = new Riders([], [{ id: 7, a: { x: 0, y: 0, z: 0 }, b: { x: 8, y: 0, z: 0 } }], true), s = new THREE.Sprite(), g = new THREE.Group();
    s.position.set(4, 0, 0.1);
    g.add(s);
    r.add(g);
    r.move([], new Map([[7, { L: 8, xi, u } as unknown as MemberStations]]));
    r.to(50);
    expect(s.position.toArray()).toEqual([4, 0, expect.closeTo(0.1 - 0.5, 6)]);
  });

  it('a wall that is only a load stands between the floor under it and the one over it', () => {
    const up = floor(3, 3, { z: 6 }), both = [...f.shells, ...up.shells.map((q) => ({ ...q, nodes: q.nodes.map((n) => n + 100) }))];
    const r = new Riders(both, [], true), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([1, 1, 3.37, 1, 1, 4.685, 1, 1, 6], 3));
    r.addBetween(new THREE.Mesh(geo), (p) => ({ from: { ...p, z: 3.37 }, to: { ...p, z: 6 }, share: (p.z - 3.37) / 2.63 }));
    r.move([...f.nodes.map((_, k) => ({ ...still(k + 1), uz: -0.01 })), ...up.nodes.map((_, k) => ({ ...still(k + 101), uz: -0.03 }))], new Map());
    r.to(10);
    [3.27, 4.485, 5.7].forEach((z, i) => expect(geo.getAttribute('position').getZ(i)).toBeCloseTo(z, 5));
  });

  it('a wall with nothing over it goes with the floor it stands on, not with a beam beside its head', () => {
    const [wall] = detailPieces([], [], [{ id: 9, a: { x: 1, y: 1 }, b: { x: 3, y: 1 }, z0: 3.43, z1: 5.9, thickness: 0.1 }]);
    const beside = (y: number) => {
      const r = new Riders(f.shells, [{ id: 7, a: { x: 0, y, z: 6.2 }, b: { x: 6, y, z: 6.2 } }], true), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([2, 1, 3.43, 2, 1, 5.9], 3));
      r.addBetween(new THREE.Mesh(geo), wall!.between!);
      const u = new Float32Array(6);
      u[2] = u[5] = -0.05;
      r.move(down, new Map([[7, { L: 6, xi: [0, 1], u } as unknown as MemberStations]]));
      r.to(10);
      return [2, 5].map((k) => geo.getAttribute('position').array[k]!);
    };
    beside(2.4).forEach((z, i) => expect(z).toBeCloseTo([3.33, 5.8][i]!, 5));
    beside(1).forEach((z, i) => expect(z).toBeCloseTo([3.33, 5.4][i]!, 5));
  });

  it('a wall on the ground stays there while the beam over it goes down', () => {
    const [wall] = detailPieces([], [], [{ id: 9, a: { x: 1, y: 1 }, b: { x: 5, y: 1 }, z0: 0, z1: 2.5, thickness: 0.1 }]);
    const r = new Riders([], [{ id: 7, a: { x: 0, y: 1, z: 2.75 }, b: { x: 6, y: 1, z: 2.75 } }], true), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([3, 1, 0, 3, 1, 1.25, 3, 1, 2.5], 3));
    r.addBetween(new THREE.Mesh(geo), wall!.between!);
    const u = new Float32Array(6);
    u[2] = u[5] = -0.05;
    r.move([], new Map([[7, { L: 6, xi: [0, 1], u } as unknown as MemberStations]]));
    r.to(10);
    [0, 1, 2].forEach((_, i) => expect(geo.getAttribute('position').getZ(i)).toBeCloseTo([0, 1, 2][i]!, 5));
  });
});
