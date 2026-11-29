import { it, expect } from 'vitest';
import { modelJointChecks } from '../joint-check';
import type { ElementForces3D } from '../../types-3d';

const side = 0.4;
const depth = 0.45;
const fc = 30;
const endMoment = 400;
const demand = endMoment / (0.875 * depth);
const cirsoc201UnconfinedCapacity = 0.75 * Math.sqrt(fc) * side ** 2 * 1000;
const forceRecord = (elementId: number, length: number, myStart: number): ElementForces3D => ({
  elementId, length, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0,
  mxStart: 0, mxEnd: 0, myStart, myEnd: 0, mzStart: 0, mzEnd: 0,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false,
  releaseTStart: false, releaseTEnd: false, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0,
  distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
});

function joint(beamAngle: number, columnRoll: number, sectionRotation = 0, beamMoment = endMoment) {
  const angle = beamAngle * Math.PI / 180;
  return modelJointChecks({
    nodes: new Map([
      [1, { id: 1, x: 0, y: 0, z: 0 }],
      [2, { id: 2, x: 0, y: 0, z: 3 }],
      [3, { id: 3, x: 5 * Math.cos(angle), y: 5 * Math.sin(angle), z: 3 }],
    ]),
    elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, rollAngle: columnRoll, sectionId: 1 }], [2, { id: 2, nodeI: 2, nodeJ: 3 }]]),
    sections: new Map([[1, { rotation: sectionRotation }]]),
    members: new Map([
      [1, { id: 1, kind: 'column', b: side, h: side, d: 0.35, fc, axis: 'My' }],
      [2, { id: 2, kind: 'beam', b: 0.3, h: 0.5, d: depth, fc, axis: 'My' }],
    ]),
    perCombo: new Map([[1, { displacements: [], reactions: [], elementForces: [forceRecord(1, 3, 0), forceRecord(2, 5, beamMoment)] }]]),
  });
}

it.each([0, 90, 25, 26, 45, -45, 135])('#2242 joint shear demand and resistance at %s°', angle => {
  expect(demand).toBeGreaterThan(cirsoc201UnconfinedCapacity);
  for (const result of [joint(angle, angle), joint(angle, 0, angle)]) {
    expect(result.map(row => row.check)).toEqual([expect.objectContaining({
      Vu: expect.closeTo(demand, 9), phiVn: expect.closeTo(cirsoc201UnconfinedCapacity, 9), status: 'FAIL',
    })]);
  }
});

it('reports a skew joint and still verifies a lightly loaded face-aligned joint', () => {
  expect(joint(45, 0).map(row => row.check.status)).toEqual(['UNSUPPORTED']);
  expect(joint(45, 45, 0, 1).map(row => row.check.status)).toEqual(['OK']);
});
