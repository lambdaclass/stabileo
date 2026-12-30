import { describe, expect, it } from 'vitest';
import { modelFeatures } from '../model-features';

const project = (o: { order?: 'linear' | 'pdelta'; rod?: string; uplift?: boolean; section?: { name: string; profileFamily?: string } } = {}) => modelFeatures({
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 3, y: 0, z: 0 }]],
  sections: [[1, { id: 1, shape: 'C', ...(o.section ?? { name: 'Pentaka C 180x100x30x3.2', profileFamily: 'PKC' }) }]],
  materials: [[1, { id: 1, name: 'F24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, family: 'steel' }]],
  elements: [
    [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    [2, { id: 2, type: 'truss', nodeI: 3, nodeJ: 2, materialId: 1, sectionId: 1, ...(o.rod ? { behaviour: o.rod } : {}) }],
  ],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d', ...(o.uplift ? { uplift: true } : {}) }]],
  analysis: { perCombination: o.order ?? 'pdelta' },
} as never).has('coldFormedOneWayPDelta');

describe('who is told that cold-formed steel was read on first-order forces', () => {
  it('a project with P-Delta chosen whose members or supports work in one sense only', () => {
    expect([project({ rod: 'tensionOnly' }), project({ rod: 'cable' }), project({ uplift: true })]).toEqual([true, true, true]);
  });
  it('nobody else', () => {
    expect([project(), project({ rod: 'tensionOnly', order: 'linear' }), project({ rod: 'tensionOnly', section: { name: 'IPE 200' } })]).toEqual([false, false, false]);
  });
});
