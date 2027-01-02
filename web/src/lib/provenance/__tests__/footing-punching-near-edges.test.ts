import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (o: { role?: string; sheets?: Record<string, unknown>; footings?: boolean }) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '40×40', a: 0.16, iz: 0.00213, iy: 0.00213, b: 0.4, h: 0.4, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-30', e: 25743, nu: 0.2, rho: 25, fc: 30 }]],
  loadCases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'L', type: 'L' }],
  footings: o.footings ? [[1, { id: 1, nodeId: 1, B: 2, L: 2, thickness: 0.5 }]] : [],
  ...(o.role ? { regulations: { roles: { concrete: { adapterId: o.role, appliedAtRevision: 1 } } } } : {}),
  designData: { rcSheets: { adopted: {}, ...o.sheets } },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'footing-punching-near-edges');

describe('who is told of the punching of footings near an edge or a corner', () => {
  it('a project with a foundation of the sheets, under gravity alone too', () => {
    expect(told({ footings: true })).toBe(true);
    expect(told({ sheets: { foundationSystem: 'mat' } })).toBe(true);
    expect(told({ sheets: { adopted: { 'footing:n1': {} } } })).toBe(true);
    expect(told({ footings: true, role: 'aci318-19' })).toBe(true);
  });
  it('not one with no foundation, or under a code whose sheets design none', () => {
    expect(told({})).toBe(false);
    expect(told({ sheets: { adopted: { 'beam:1': {} } } })).toBe(false);
    expect(told({ footings: true, role: 'nbr6118-2023' })).toBe(false);
  });
});
