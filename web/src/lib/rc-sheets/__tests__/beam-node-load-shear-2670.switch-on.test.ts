import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamDemands } from '../demands';

const piece = (id: number, L: number, v: number, m0: number) => ({
  elementId: id, length: L, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: v, vzEnd: v, mxStart: 0, mxEnd: 0,
  myStart: m0, myEnd: m0 - v * L, mzStart: 0, mzEnd: 0,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
});

const shearStations = (d: ReturnType<typeof beam>) => {
  const st = (d.combos[0]?.stations ?? []).filter((s) => s.shear);
  expect(st.length).toBeGreaterThan(0);
  return st;
};

const beam = (at: number, v1: number, v2: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: at, y: 0, z: 3 }], [3, { id: 3, x: 5, y: 0, z: 3 }]]);
  const elements = new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }], [2, { id: 2, nodeI: 2, nodeJ: 3, sectionId: 1 }]]);
  return beamDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]), supportNodes: new Set([1, 3]), shells: { nodes },
    faces: true, faceOffset: () => 0.15,
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [piece(1, at, v1, 0), piece(2, 5 - at, v2, -v1 * at)] } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

it('keeps the shear at the face where a node between the face and d carries a concentrated load', () => {
  const d = beam(0.3, 200, 100);
  expect(d.vu.value).toBeCloseTo(200, 9);
  expect(beam(0.3, -100, -200).vu.value).toBeCloseTo(200, 9);
});

it('still reads the shear at d where the node between carries no load', () => {
  const d = beam(0.3, 200, 200);
  expect(d.faces).toMatchObject({ start: 0.15, shearAt: 0.45 });
  expect(d.vu.value).toBeCloseTo(200, 9);
  expect(shearStations(d).every((s) => s.x >= 0.6 - 1e-9 && s.x <= 4.4 + 1e-9)).toBe(true);
});

it('reads the shear at d where the loaded node lies beyond d', () => {
  const d = beam(1, 200, 100);
  expect(shearStations(d).every((s) => s.x >= 0.6 - 1e-9)).toBe(true);
});
