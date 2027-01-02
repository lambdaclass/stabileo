import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import { ANALYSIS_KINDS, type FeatureSnapshot } from '../model-features';
import { unknownStamp } from '../solve-stamp';

const strut = (mode: string, more: object = {}, offset?: unknown) => ({
  analysisMode: mode,
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 4, y: 0, z: 0 }], [3, { x: 4, y: 4, z: 0 }], [4, { x: 0, y: 4, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(offset ? { offset } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: 'HEB 200', a: 0.00781, iz: 5.696e-5, iy: 2.003e-5, b: 0.2, h: 0.2, shape: 'H', tw: 0.009, tf: 0.015 }]],
  materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  ...more,
}) as unknown as FeatureSnapshot;

const ASIDE = { frame: 'local', i: { x: 0, y: 0, z: 0.15 }, j: { x: 0, y: 0, z: 0.15 } };
const told = (snapshot: FeatureSnapshot, mode: string, run: string[]) =>
  assessProject(snapshot, { ...unknownStamp(), resultsVersion: 1, analyses: run, recorded: ANALYSIS_KINDS } as never, mode as never).changes.some((change) => change.id === 'offsets-in-basic-analyses');

describe('who is told that Basic 3D left the offsets out of its second-order and dynamic analyses', () => {
  it.each(['pdelta', 'modal', 'buckling'])('a member off its nodes that ran %s', (run) => {
    expect(told(strut('3d', {}, ASIDE), '3d', [run])).toBe(true);
  });
  it('a shell off its nodes', () => {
    const slab = { quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2, offset: { frame: 'local', x: 0, y: 0, z: -0.1 } }]] };
    expect(told(strut('3d', slab), '3d', ['modal'])).toBe(true);
  });
  it('not a linear run, a model on its nodes or an offset of nothing', () => {
    expect(told(strut('3d', {}, ASIDE), '3d', ['linear'])).toBe(false);
    expect(told(strut('3d'), '3d', ['pdelta', 'modal', 'buckling'])).toBe(false);
    expect(told(strut('3d', {}, { frame: 'local', i: { x: 0, y: 0, z: 0 } }), '3d', ['pdelta'])).toBe(false);
  });
  it('not PRO, which refused them', () => {
    expect(told(strut('pro', {}, ASIDE), 'pro', ['pdelta', 'modal', 'buckling'])).toBe(false);
  });
});
