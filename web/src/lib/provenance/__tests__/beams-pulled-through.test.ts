import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (o: { role?: string; sheets?: string; loads?: string; steel?: boolean }) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '30×50', a: 0.15, iz: 0.003125, iy: 0.001125, b: 0.3, h: 0.5, shape: 'rect' }]],
  materials: [[1, o.steel ? { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } : { id: 1, name: 'H-30', e: 25743, nu: 0.2, rho: 25, fc: 30, fy: 30 }]],
  ...(o.role || o.loads ? { regulations: { roles: {
    ...(o.role ? { concrete: { state: 'applied', adapterId: o.role, appliedAtRevision: o.loads ? 0 : 1 } } : {}),
    ...(o.loads ? { basis: { state: 'applied', adapterId: o.loads } } : {}),
  } } } : {}),
  designData: { rcSheets: { adopted: {}, ...(o.sheets ? { code: o.sheets } : {}) } },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'beams-pulled-through');

describe('who is told that beams were read on one face', () => {
  it('a project with concrete members, under any concrete code', () => {
    expect(told({})).toBe(true);
    for (const role of ['aci-aisc', 'eurocode', 'nbr6118-2023', 'ts500-2000', 'is456-2000']) expect(told({ role, sheets: role }), role).toBe(true);
  });
  it('not one of steel', () => {
    expect(told({ steel: true })).toBe(false);
  });
});
