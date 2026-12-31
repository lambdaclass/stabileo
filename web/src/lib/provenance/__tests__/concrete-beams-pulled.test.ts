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
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'concrete-beams-pulled');

describe('who is told of the bending strength of pulled concrete beams', () => {
  it('a project with concrete members under CIRSOC 201 or ACI 318-19', () => {
    expect(told({})).toBe(true);
    expect(told({ role: 'aci-aisc' })).toBe(true);
    expect(told({ role: 'eurocode', sheets: 'aci318-19' })).toBe(true);
    expect(told({ role: 'eurocode', loads: 'asce7-22-basis' })).toBe(true);
  });
  it('not one under another code, nor one of steel', () => {
    expect(told({ role: 'eurocode' })).toBe(false);
    expect(told({ role: 'nbr6118-2023', sheets: 'nbr6118-2023' })).toBe(false);
    expect(told({ steel: true })).toBe(false);
  });
});
