import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'oblique-column-compression-zone';

function told(code: string, material: object, sheets?: string): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...material }]],
    sections: [[1, { id: 1, name: '40x40', a: 0.16, iy: 2.13e-3, iz: 2.13e-3, b: 0.4, h: 0.4, shape: 'rect' }]],
    loads: [], regulations: { roles: { concrete: { state: 'applied', adapterId: code } } },
    ...(sheets && { designData: { rcSheets: { code: sheets } } }),
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === ID);
}

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 };

describe('who is told that columns integrate the concrete\'s own law', () => {
  it.each(['nbr6118-2023', 'is456-2000'])('concrete projects under %s', (code) => expect(told(code, C25)).toBe(true));
  it.each(['aci318-19', 'en1992-1-1', 'cirsoc201-2025', 'ts500-2000'])('not those under %s', (code) => expect(told(code, C25)).toBe(false));
  it('and those whose sheets carry the code on their own', () => expect(told('aci318-19', C25, 'nbr6118-2023')).toBe(true));
  it('nor a steel one', () => expect(told('nbr6118-2023', { name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 })).toBe(false));
});
