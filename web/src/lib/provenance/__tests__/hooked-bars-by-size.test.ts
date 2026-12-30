import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };

function told(rcSheets: object | undefined, o: { role?: string; material?: object } = {}): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 5, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', shape: 'rect', b: 0.3, h: 0.5, a: 0.15, iy: 3.125e-3, iz: 1.125e-3 }]],
    loads: [],
    ...(rcSheets ? { designData: { rcSheets } } : {}),
    ...(o.role ? { regulations: { roles: { concrete: { adapterId: o.role, state: 'selected' } } } } : {}),
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((c) => c.id === 'hooked-bars-of-aci-318-19');
}
const beam = (dia: number) => ({ 'beam:1': { bottom: [{ count: 2, dia: 16 }], top: [{ count: 3, dia }], stirrups: { dia: 8, legs: 2, spacing: 0.2 } } });

describe('who is told of the longer hooks', () => {
  it('a concrete project whose sheets use ACI 318-19, by their own code or by the project’s', () => {
    expect(told({ code: 'aci318-19' })).toBe(true);
    expect(told(undefined, { role: 'aci-aisc' })).toBe(true);
    expect(told({ code: 'cirsoc201-2025' }, { role: 'aci-aisc' })).toBe(false);
  });
  it('one under CIRSOC 201 with an adopted bar over 25 mm', () => {
    expect(told({ code: 'cirsoc201-2025', adopted: beam(32) })).toBe(true);
    expect(told({ adopted: beam(32) })).toBe(true);
    expect(told({ code: 'cirsoc201-2025', adopted: beam(25) })).toBe(false);
  });
  it('not one under another code, nor one of steel', () => {
    expect(told({ code: 'en1992-1-1', adopted: beam(32) })).toBe(false);
    expect(told({ code: 'aci318-19' }, { material: S235 })).toBe(false);
  });
});
