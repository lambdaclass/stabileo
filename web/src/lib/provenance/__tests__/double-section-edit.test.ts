import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'double-section-edit-keeps-properties';
const composition = { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 };

const told = (section: object) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 4, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'truss', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }]],
  sections: [[1, { id: 1, name: 'S', iy: 1e-5, iz: 1e-5, ...section }]],
  loads: [],
} as unknown as FeatureSnapshot, null, 'pro').changes.map((change) => change.id);

describe('who is told that a double section was stored as a rectangle', () => {
  it('a project whose pair has the area of its overall box', () => {
    expect(told({ a: 0.2132 * 0.1016, b: 0.2132, h: 0.1016, composition })).toContain(ID);
  });

  it.each([
    ['a pair with its own area', { a: 0.00487, b: 0.2132, h: 0.1016, composition }],
    ['a rectangle', { a: 0.18, b: 0.3, h: 0.6, shape: 'rect' }],
    ['a single profile that fills its box', { a: 0.01, b: 0.1, h: 0.1, composition: { ...composition, arrangement: 'single' } }],
    ['a pair with no overall box', { a: 0.00487, composition }],
  ])('not one with %s', (_what, section) => expect(told(section)).not.toContain(ID));
});
