import { expect, it } from 'vitest';
import { writeDxf, DXF_CONTENTS, type DxfContents, type DxfModel } from '../writer';
import type { AnalysisResults3D } from '../../engine/types-3d';

const contents = { ...Object.fromEntries(DXF_CONTENTS.map((k) => [k, false])), deformed: true } as unknown as DxfContents;

/** A 6 m member with a rigid offset of 0.50 m at its start, its end moved down. */
function deformedX(flat: boolean): number[] {
  const still = { ux: 0, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 };
  const model = {
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 6, y: 0, z: 0 }]]),
    elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, offset: { frame: 'global', i: { x: 0.5, y: 0, z: 0 } } }]]),
    supports: new Map(), plates: new Map(), quads: new Map(),
    sections: new Map([[1, { id: 1, name: 'S', a: 0.01, iy: 2e-4, iz: 1e-4 }]]), materials: new Map([[1, { id: 1, name: 'S', e: 200_000, nu: 0.3, rho: 0 }]]),
    loads: [], loadCases: [], flat,
  } as unknown as DxfModel;
  const results = {
    displacements: [{ nodeId: 1, ...still }, { nodeId: 2, ...still, uz: -0.01 }], reactions: [],
    elementForces: [{ elementId: 1, length: flat ? 6 : 5.5, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, hingeStart: false, hingeEnd: false, pointLoadsY: [], pointLoadsZ: [], distributedLoadsY: [], distributedLoadsZ: [] }],
  } as unknown as AnalysisResults3D;
  const l = writeDxf(model, { projection: 'space', units: 'm', contents, results }, (k) => k).split('\n');
  return l.flatMap((v, i) => (v === 'VERTEX' ? [Number(l[l.indexOf('10', i) + 1])] : []));
}

it('the deformed shape starts at the member, off its joint by the rigid offset', () => {
  expect(Math.min(...deformedX(false))).toBeCloseTo(0.5, 6);
  expect(Math.max(...deformedX(false))).toBeCloseTo(6, 6);
});

it('a plane model takes no offsets, as in its solve', () => {
  expect(Math.min(...deformedX(true))).toBeCloseTo(0, 6);
});
