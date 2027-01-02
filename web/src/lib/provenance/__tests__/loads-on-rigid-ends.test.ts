import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import { ANALYSIS_KINDS, type FeatureSnapshot } from '../model-features';
import { unknownStamp } from '../solve-stamp';

const beam = (offset: unknown, loads: unknown[]) => ({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 3 }], [2, { x: 6, y: 0, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(offset ? { offset } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'fixed3d' }]], loads,
  sections: [[1, { id: 1, name: '30x60', a: 0.18, iz: 1.35e-3, iy: 5.4e-3, b: 0.3, h: 0.6, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25 }]],
}) as unknown as FeatureSnapshot;
const told = (snapshot: FeatureSnapshot) =>
  assessProject(snapshot, { ...unknownStamp(), resultsVersion: 1, analyses: ['linear'], recorded: ANALYSIS_KINDS } as never, 'pro').changes.some((change) => change.id === 'loads-on-rigid-ends');
const line = { type: 'distributed3d', data: { id: 1, elementId: 1, frame: 'global', qYI: 0, qYJ: 0, qZI: -10, qZJ: -10, caseId: 1 } };
const point = { type: 'pointOnElement3d', data: { id: 1, elementId: 1, a: 2, py: 0, pz: -10, frame: 'global', vehicleAxle: true, caseId: 1 } };

describe('who is told of the loads on rigid ends', () => {
  const rigid = { frame: 'local', i: { x: 0.5, y: 0, z: 0 }, j: { x: -0.5, y: 0, z: 0 } };
  it('a model with a line or a point load on a member with rigid ends', () => {
    expect(told(beam(rigid, [line]))).toBe(true);
    expect(told(beam(rigid, [point]))).toBe(true);
    expect(told(beam({ frame: 'global', i: { x: 0.5, y: 0, z: 0 } }, [line]))).toBe(true);
  });
  it('not one whose member is set off only across, has no offset or carries no member load', () => {
    expect(told(beam({ frame: 'global', i: { x: 0, y: 0, z: -0.3 }, j: { x: 0, y: 0, z: -0.3 } }, [line]))).toBe(false);
    expect(told(beam(null, [line]))).toBe(false);
    expect(told(beam(rigid, [{ type: 'nodal3d', data: { id: 1, nodeId: 1, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } }]))).toBe(false);
  });
});
