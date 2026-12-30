import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'staad-double-angles';
const told = (composition?: object) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 4, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
  sections: [[1, { id: 1, name: 'S', a: 0.00484, iy: 4.6e-6, iz: 1.95e-5, ...(composition ? { composition } : {}) }]],
  loads: [],
} as unknown as FeatureSnapshot, null, 'pro').changes.map((change) => change.id);

describe('who is told that double AISC angles were misread', () => {
  it('a project with a pair of AISC angles', () => {
    expect(told({ profileName: 'AISC L4x4x1/2', arrangement: 'doubleBack', gapMm: 9.525 })).toContain(ID);
  });

  it.each([
    ['a pair of European angles', { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 }],
    ['one AISC angle', { profileName: 'AISC L4x4x1/2', arrangement: 'single', gapMm: 0 }],
    ['no composition', undefined],
  ])('not one with %s', (_what, composition) => expect(told(composition)).not.toContain(ID));
});
