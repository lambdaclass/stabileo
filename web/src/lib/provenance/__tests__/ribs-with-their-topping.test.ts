import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (typology: string, o: { steel?: boolean; mode?: '2d' } = {}) => assessProject({
  analysisMode: o.mode ?? 'pro',
  nodes: [[1, { x: 0, y: 0, z: 3 }], [2, { x: 1, y: 0, z: 3 }], [3, { x: 1, y: 1, z: 3 }], [4, { x: 0, y: 1, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.05 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '12×25', a: 0.03, iz: 0.00016, iy: 0.00004, b: 0.12, h: 0.25, shape: 'rect' }]],
  materials: [[1, o.steel ? { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } : { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
  groups: [[1, { id: 1, name: 'S1', kind: 'physical', members: { quads: [1] }, data: { kind: 'slab', typology } }]],
} as unknown as FeatureSnapshot, null, o.mode ?? 'pro').changes.some((change) => change.id === 'ribs-with-their-topping');

describe('who is told that the ribs are designed with their topping', () => {
  it('a concrete project with a ribbed or a waffle slab', () => {
    for (const typology of ['joist', 'waffle']) expect(told(typology), typology).toBe(true);
  });
  it('not one with other slabs, a steel one, nor a plane one', () => {
    for (const typology of ['solid', 'flat', 'hollowCore', 'composite']) expect(told(typology), typology).toBe(false);
    expect(told('joist', { steel: true })).toBe(false);
    expect(told('joist', { mode: '2d' })).toBe(false);
  });
});
