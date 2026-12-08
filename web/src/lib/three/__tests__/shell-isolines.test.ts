import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isolineLabelSpots, isolineLevels, isolineSegments, isolineValueText, niceStep, shellVertexValues } from '../shell-isolines';

describe('shell isolines', () => {
  it('follow round values over the range, or the band edges of a banded map', () => {
    expect(niceStep(7, 10)).toBe(1);
    expect(niceStep(1011, 10)).toBe(200);
    expect(isolineLevels(0, 6.99, 0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(isolineLevels(-3, 3, 0)).toEqual([-2, -1, 0, 1, 2]);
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

  it('write each value on its longest segments, apart from one another', () => {
    const seg = (level: number, x0: number, x1: number, y: number) => ({ level, a: new THREE.Vector3(x0, y, 0), b: new THREE.Vector3(x1, y, 0) });
    const spots = isolineLabelSpots([seg(1, 0, 4, 0), seg(1, 0, 3, 0.1), seg(1, 10, 12, 0), seg(2, 0, 4, 5)], 1, 2);
    expect(spots.filter((s) => s.level === 1).map((s) => s.at.x)).toEqual([2, 11]);
    expect(spots.filter((s) => s.level === 2)).toHaveLength(1);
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
    expect(isolineValueText(-12.5, 'kN·m/m')).toBe('-12.5 kN·m/m');
    expect(isolineValueText(1500, 'kN/m')).toBe('1500 kN/m');
    expect(isolineValueText(0, 'MPa')).toBe('0 MPa');
  });
});
