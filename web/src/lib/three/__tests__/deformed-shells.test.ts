import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DeformedShells, shellPieces, type ShellSolid } from '../deformed-shells';
import { cornerShares, patchBend } from '../shell-field';
import type { Displacement3D } from '../../engine/types-3d';

const P = (x: number, y: number, z = 0) => ({ x, y, z });
const grey = new THREE.Color(0x808080);
const quad = (key: string, nodes: number[], corners: ReturnType<typeof P>[], extra: Partial<ShellSolid> = {}): ShellSolid => ({ key, nodes, corners, thickness: 0.2, color: () => grey, ...extra });
const move = (nodeId: number, d: Partial<Displacement3D>): Displacement3D => ({ nodeId, ux: 0, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0, ...d }) as Displacement3D;
const ONE = quad('q1', [1, 2, 3, 4], [P(0, 0), P(4, 0), P(4, 4), P(0, 4)]);

/** What the vertex shader draws, from the same attributes. */
function drawn(o: THREE.Object3D, scale: number): THREE.Vector3[] {
  const g = (o as THREE.Mesh).geometry, at = (n: string) => g.getAttribute(n);
  return Array.from({ length: at('position').count }, (_, i) => {
    const n = new THREE.Vector3().fromBufferAttribute(at('aDirector') as THREE.BufferAttribute, i), h = at('aDirector').getW(i);
    const dir = n.clone().addScaledVector(new THREE.Vector3().fromBufferAttribute(at('aTilt') as THREE.BufferAttribute, i), scale).normalize();
    return new THREE.Vector3().fromBufferAttribute(at('position') as THREE.BufferAttribute, i).addScaledVector(n, -h)
      .addScaledVector(new THREE.Vector3().fromBufferAttribute(at('aDisp') as THREE.BufferAttribute, i), scale).addScaledVector(dir, h);
  });
}
const shells = (list: ShellSolid[], d: Displacement3D[], look: 'solid' | 'surface' = 'solid', curved = true) => new DeformedShells(list, d, { look, curved, edgeColor: 0 }, { value: 1 });

describe('a slab drawn deformed', () => {
  it('keeps its thickness, and at rest is the slab itself', () => {
    const pts = drawn(shells([ONE], []).group.children[0]!, 300);
    const box = new THREE.Box3().setFromPoints(pts);
    expect(box.min.toArray().map((v) => +v.toFixed(6))).toEqual([0, 0, -0.1]);
    expect(box.max.toArray().map((v) => +v.toFixed(6))).toEqual([4, 4, 0.1]);
  });

  it('moves a corner by its node\'s displacement times the scale', () => {
    const s = shells([ONE], [move(3, { uz: -0.01 })], 'surface', false);
    for (const scale of [100, 200]) {
      const corner = drawn(s.group.children[0]!, scale).filter((p) => p.x > 3.999 && p.y > 3.999);
      expect(corner.length).toBeGreaterThan(0);
      for (const p of corner) expect(p.z).toBeCloseTo(-0.01 * scale, 5);
    }
  });

  it('dishes between nodes that only turn, as the members on its edges do', () => {
    const d = [move(1, { ry: 0.01 }), move(2, { ry: -0.01 }), move(3, { ry: -0.01 }), move(4, { ry: 0.01 })];
    const lowest = Math.min(...drawn(shells([ONE], d, 'surface').group.children[0]!, 1).map((p) => p.z));
    expect(lowest).toBeCloseTo(-0.01, 6);
    expect(Math.min(...drawn(shells([ONE], d, 'surface', false).group.children[0]!, 1).map((p) => p.z))).toBeCloseTo(0, 9);
  });

  it('leaves no gap where two slabs meet, whatever the scale', () => {
    const next = quad('q2', [2, 5, 6, 3], [P(4, 0), P(8, 0), P(8, 4), P(4, 4)]);
    const d = [move(2, { uz: -0.01, rx: 0.004, ry: 0.003 }), move(3, { uz: -0.02, rx: -0.002, ry: 0.001 }), move(6, { uz: 0.01, ry: -0.004 })];
    const solid = shells([ONE, next], d).group.children[0] as THREE.Mesh;
    const pts = drawn(solid, 50), base = solid.geometry.getAttribute('position');
    const seam = new Map<string, THREE.Vector3>();
    let shared = 0;
    pts.forEach((p, i) => {
      if (Math.abs(base.getX(i) - 4) > 1e-6) return;
      const key = `${base.getY(i).toFixed(4)}|${base.getZ(i).toFixed(4)}`, other = seam.get(key);
      if (other) { shared++; expect(other.distanceTo(p)).toBeLessThan(1e-5); } else seam.set(key, p);
    });
    expect(shared).toBeGreaterThan(10);
  });

  it('draws a side only where the slab ends', () => {
    const next = quad('q2', [2, 5, 6, 3], [P(4, 0), P(8, 0), P(8, 4), P(4, 4)]);
    const sides = (list: ShellSolid[]) => {
      const n = (shells(list, []).group.children[0] as THREE.Mesh).geometry.getAttribute('normal');
      return Array.from({ length: n.count }, (_, i) => n.getZ(i)).filter((z) => Math.abs(z) < 0.5).length;
    };
    expect(sides([ONE, next])).toBe(1.5 * sides([ONE]));
    expect(sides([ONE, { ...next, thickness: 0.3 }])).toBe(2 * sides([ONE]));
  });

  it('takes its volume as built when beams cut it', () => {
    const net = new THREE.BoxGeometry(3, 3, 0.2).translate(2, 2, -0.1);
    const pts = drawn(shells([{ ...ONE, net }], [1, 2, 3, 4].map((n) => move(n, { uz: -0.01 }))).group.children[0]!, 100);
    const box = new THREE.Box3().setFromPoints(pts);
    expect(box.min.toArray().map((v) => +v.toFixed(5))).toEqual([0.5, 0.5, -1.2]);
    expect(box.max.toArray().map((v) => +v.toFixed(5))).toEqual([3.5, 3.5, -1]);
  });

  it('draws triangles, and moves the same mesh by another field', () => {
    const tri = quad('p1', [1, 2, 3], [P(0, 0), P(4, 0), P(4, 4)]);
    const s = shells([tri], [], 'surface');
    const geometry = (s.group.children[0] as THREE.Mesh).geometry;
    s.setDisplacements([move(1, { uz: 1 }), move(2, { uz: 1 }), move(3, { uz: 1 })]);
    expect((s.group.children[0] as THREE.Mesh).geometry).toBe(geometry);
    for (const p of drawn(s.group.children[0]!, 2)) expect(p.z).toBeCloseTo(2, 6);
  });

  it('cuts a large model\'s slabs into fewer pieces', () => {
    expect(shellPieces(16, true)).toBe(6);
    expect(shellPieces(19_000, true)).toBe(1);
    expect(shellPieces(16, false)).toBe(1);
  });

  it('shares out the corners and never bends at one', () => {
    for (const n of [3, 4]) for (const [a, b] of [[0, 0], [1, 0], [0, 1]] as const) {
      expect(cornerShares(n, a, b).reduce((x, y) => x + y, 0)).toBe(1);
      expect(patchBend(Array.from({ length: n }, () => [0.3, -0.2, 4]).flat(), 0, n, a, b)).toBeCloseTo(0, 12);
    }
  });
});
