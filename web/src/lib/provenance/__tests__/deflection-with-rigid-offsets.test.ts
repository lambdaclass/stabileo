import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (element: object) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...element }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }]],
  sections: [[1, { id: 1, name: 'S', a: 0.01, iy: 1e-4, iz: 1e-4 }]],
  loads: [],
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'deflection-with-rigid-offsets');

describe('who is told that deflections follow the member between its rigid offsets', () => {
  it.each([
    ['at its start', { offset: { frame: 'global', i: { x: 0.3, y: 0, z: 0 } } }],
    ['at its end, in its own axes', { offset: { frame: 'local', j: { x: -0.3, y: 0, z: 0 } } }],
  ])('a member with an offset %s', (_what, element) => expect(told(element)).toBe(true));
  it.each([
    ['no offset', {}],
    ['an offset of zero', { offset: { frame: 'global', i: { x: 0, y: 0, z: 0 } } }],
    ['one that carries axial force alone', { type: 'truss', offset: { frame: 'global', i: { x: 0.3, y: 0, z: 0 } } }],
  ])('not a member with %s', (_what, element) => expect(told(element)).toBe(false));
});
