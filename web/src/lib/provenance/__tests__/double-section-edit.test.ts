import { describe, expect, it } from 'vitest';
import { ALL_PROFILES } from '../../data/steel-profiles';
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
  it.each([
    ['whose pair has the area of its overall box', composition],
    ['whose pair replaced the single angle of a generator, which left it called single', { profileName: '2x L 102x102x12.7 ][ (h=10mm)', arrangement: 'single', gapMm: 0 }],
  ])('a project %s', (_what, made) => {
    expect(told({ a: 0.2132 * 0.1016, b: 0.2132, h: 0.1016, composition: made })).toContain(ID);
  });

  it('no profile of the catalogue fills its box, so none can be taken for one', () => {
    const share = ALL_PROFILES.map((p) => (p.a * 100) / (p.b * p.h)).filter(Number.isFinite);
    expect(share.length).toBeGreaterThan(1000);
    expect(Math.max(...share)).toBeLessThan(0.8);
  });

  it.each([
    ['a pair with its own area', { a: 0.00487, b: 0.2132, h: 0.1016, composition }],
    ['a rectangle', { a: 0.18, b: 0.3, h: 0.6, shape: 'rect' }],
    ['a rectangle with no shape, as a table types it', { a: 0.18, b: 0.3, h: 0.6 }],
    ['a single profile', { a: 0.00244, b: 0.1016, h: 0.1016, shape: 'L', composition: { profileName: 'L 102x102x12.7', arrangement: 'single', gapMm: 0 } }],
    ['a pair with no overall box', { a: 0.00487, composition }],
  ])('not one with %s', (_what, section) => expect(told(section)).not.toContain(ID));
});
