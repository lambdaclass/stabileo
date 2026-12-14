import { expect, it } from 'vitest';
import { modelFeatures, type FeatureSnapshot } from '../model-features';
import change from '../result-changes/rotated-joint-shear.json';

function affected(y: number, rise: number, beamConcrete: boolean, rotation = 0, columnLean = 0) {
  const snapshot: FeatureSnapshot = {
    analysisMode: 'pro', materials: [[1, { id: 1, name: 'H30', fc: 30, fy: 30, e: 25000 }], [2, { id: 2, name: 'steel', fy: 250, e: 200000 }]],
    sections: [[1, { id: 1, a: 0.1, rotation }], [2, { id: 2, a: 0.1 }]],
    elements: [[1, { id: 1, materialId: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1 }], [2, { id: 2, materialId: beamConcrete ? 1 : 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 2 }]],
    nodes: [[1, { x: columnLean, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }], [3, { x: 4, y, z: 3 + rise }]],
  };
  const features = modelFeatures(snapshot);
  return change.when.all.every(key => features.has(key as never));
}

it('known wrong result: #2670 screens the rotated-joint change on a concrete joint with affected orientation', () => {
  expect(affected(2, 0, true)).toBe(true);
  expect(affected(0, 0, true, 25)).toBe(true);
  expect(affected(0, 0.5, true)).toBe(true);
  expect(affected(0, 0, true, 0, 0.1)).toBe(true);
  expect(affected(0, 0, true)).toBe(false);
  expect(affected(2, 0, false)).toBe(false);
});
