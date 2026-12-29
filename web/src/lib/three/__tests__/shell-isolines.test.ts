import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { chainIsolines, isolineLayout, isolineLevels, isolineSegments, isolineValueText, labelFrame, niceStep, shellVertexValues } from '../shell-isolines';

describe('shell isolines', () => {
  it('follow round values over the range, or the band edges of a banded map', () => {
    expect(niceStep(7, 10)).toBe(1);
    expect(niceStep(1011, 10)).toBe(200);
    expect(isolineLevels(0, 6.99, 0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(isolineLevels(-3, 3, 0)).toEqual([-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5]);
    expect(isolineLevels(0, 10, 4)).toEqual([2.5, 5, 7.5]);
    expect(isolineLevels(1, 1, 0)).toEqual([]);
  });

  it('cut a face along a level where its interpolated field takes that value', () => {
    // A unit square in two triangles, the field rising from 0 at x = 0 to 10 at x = 1.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    const mesh = new THREE.Mesh(geo);
    const values = shellVertexValues(geo, [0, 10, 10, 0], true);
    expect([...values]).toEqual([0, 10, 10, 0, 10, 0]);
    const segments = isolineSegments(mesh, values, [5]);
    expect(segments.length).toBe(2);
    for (const s of segments) { expect(s.a.x).toBeCloseTo(0.5, 12); expect(s.b.x).toBeCloseTo(0.5, 12); }
  });

  it('join a level\'s segments into lines and label them at even distances, with a gap under each label', () => {
    const N = new THREE.Vector3(0, 0, 1);
    // Level 1: a straight line 0 → 40 along x in 40 unit segments, given out of order and reversed.
    const segs = Array.from({ length: 40 }, (_, k) => ({ level: 1, a: new THREE.Vector3(k + 1, 0, 0), b: new THREE.Vector3(k, 0, 0), normal: N }));
    const shuffled = [...segs.filter((_, k) => k % 2), ...segs.filter((_, k) => !(k % 2))];
    const chains = chainIsolines([...shuffled, { level: 2, a: new THREE.Vector3(0, 5, 0), b: new THREE.Vector3(1, 5, 0), normal: N }]);
    expect(chains.map((c) => [c.level, c.points.length])).toEqual([[1, 41], [2, 2]]);
    const { spots, segments } = isolineLayout(chains, { width: () => 2, gap: 10 });
    // Four labels at 5, 15, 25 and 35 along the long line; the short one, under twice a label, is left bare.
    expect(spots.filter((s) => s.level === 1).map((s) => Math.round(s.at.x)).sort((p, q) => p - q)).toEqual([5, 15, 25, 35]);
    expect(spots.filter((s) => s.level === 2)).toHaveLength(0);
    const drawn = segments.filter((s) => s.level === 1).reduce((sum, s) => sum + s.a.distanceTo(s.b), 0);
    expect(drawn).toBeCloseTo(40 - 4 * 2.2, 9);
    expect(segments.some((s) => s.level === 1 && Math.min(s.a.x, s.b.x) < 5 && Math.max(s.a.x, s.b.x) > 5)).toBe(false);
  });

  it('draw a level that runs along the triangles\' edges once', () => {
    // N = 6 subdivisions: the level 5 of a field rising 0 → 10 lies on the vertices at u = 3/6.
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [], w: number[][] = [];
    for (const [u0, u1] of [[0, 0.5], [0.5, 1]]) {
      for (const [u, v] of [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]]) { pos.push(u!, v!, 0); w.push([(1 - u!) * (1 - v!), u! * (1 - v!), u! * v!, (1 - u!) * v!]); }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.userData.vertexNodeWeights = w;
    const segments = isolineSegments(new THREE.Mesh(geo), shellVertexValues(geo, [0, 10, 10, 0], true), [5]);
    expect(segments.length).toBeGreaterThan(0);
    for (const s of segments) { expect(s.a.x).toBeCloseTo(0.5, 12); expect(s.b.x).toBeCloseTo(0.5, 12); }
    const along = segments.map((s) => [s.a.y, s.b.y].sort().join(','));
    expect(new Set(along).size).toBe(along.length);
  });

  it('write a level with three significant figures in the legend\'s unit', () => {
    expect(isolineValueText(0.0200000001, 'MPa')).toBe('0.02 MPa');
    expect(isolineValueText(-1e-17)).toBe('0');
    expect(isolineValueText(0.15)).toBe('0.15');
    expect(isolineValueText(-12.5, 'kN·m/m')).toBe('-12.5 kN·m/m');
    expect(isolineValueText(1500, 'kN/m')).toBe('1500 kN/m');
    expect(isolineValueText(0, 'MPa')).toBe('0 MPa');
  });

  it('print a label along its line, upright on a wall and left to right on a slab, whichever way the line runs', () => {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const dir of [V(1, 0, 0.2), V(-1, 0, -0.2)]) {
      const wall = labelFrame(dir, V(0, 1, 0));
      expect(wall.up.z).toBeGreaterThan(0);
      expect(Math.abs(wall.along.dot(V(0, 1, 0)))).toBeLessThan(1e-12);
      expect(wall.along.clone().cross(wall.up).dot(wall.normal)).toBeCloseTo(1, 12);
    }
    for (const n of [V(0, 0, 1), V(0, 0, -1)]) {
      const slab = labelFrame(V(-1, 0.3, 0), n);
      expect(slab.along.x).toBeGreaterThan(0);
      expect(slab.along.clone().cross(slab.up).dot(slab.normal)).toBeCloseTo(1, 12);
    }
  });
});
