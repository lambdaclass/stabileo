import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (o: { cases?: Array<{ type: string; spectral?: boolean }>; sheets?: Record<string, unknown>; footings?: boolean }) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '40×40', a: 0.16, iz: 0.00213, iy: 0.00213, b: 0.4, h: 0.4, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-30', e: 25743, nu: 0.2, rho: 25, fc: 30 }]],
  loadCases: (o.cases ?? [{ type: 'D' }, { type: 'E' }]).map((c, i) => ({ id: i + 1, name: c.type, ...c })),
  footings: o.footings ? [[1, { id: 1, nodeId: 1, B: 2, L: 2, thickness: 0.5 }]] : [],
  designData: { rcSheets: { adopted: {}, ...o.sheets } },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'footings-off-their-base');

describe('who is told of footings verified off their base', () => {
  it('a project with a foundation of the sheets and an earthquake or a wind', () => {
    expect(told({ sheets: { adopted: { 'footing:n1': {} } } })).toBe(true);
    expect(told({ sheets: { foundationSystem: 'footings' }, cases: [{ type: 'D' }, { type: 'W' }] })).toBe(true);
    expect(told({ footings: true })).toBe(true);
    expect(told({ sheets: { code: 'aci318-19', foundationSystem: 'mat' } })).toBe(true);
  });
  it('not one with gravity alone, with no foundation, or under a code whose sheets design none', () => {
    expect(told({ footings: true, cases: [{ type: 'D' }, { type: 'L' }] })).toBe(false);
    expect(told({})).toBe(false);
    expect(told({ footings: true, sheets: { code: 'nbr6118-2023' } })).toBe(false);
  });
});
