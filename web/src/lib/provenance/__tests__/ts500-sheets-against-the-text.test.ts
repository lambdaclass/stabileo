import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };

function told(code: string | undefined, o: { role?: string; material?: object } = {}): string[] {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 5, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', shape: 'rect', b: 0.3, h: 0.5, a: 0.15, iy: 3.125e-3, iz: 1.125e-3 }]],
    loads: [],
    ...(code ? { designData: { rcSheets: { code } } } : {}),
    ...(o.role ? { regulations: { roles: { concrete: { adapterId: o.role, state: 'selected' } } } } : {}),
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.map((c) => c.id).filter((id) => id === 'ts500-sheets-against-the-text' || id === 'flange-widths-of-each-code');
}

describe('who is told to design the sheets again', () => {
  it('a concrete project whose sheets use TS 500, by their own code or by the project’s', () => {
    expect(told('ts500-2000')).toEqual(['ts500-sheets-against-the-text']);
    expect(told(undefined, { role: 'ts500-2000' })).toEqual(['ts500-sheets-against-the-text']);
  });
  it('one under NBR 6118 or IS 456, of the flanges alone', () => {
    expect(told('nbr6118-2023')).toEqual(['flange-widths-of-each-code']);
    expect(told('is456-2000')).toEqual(['flange-widths-of-each-code']);
  });
  it('not one under another code, nor one of steel', () => {
    expect(told('cirsoc201-2025')).toEqual([]);
    expect(told('ts500-2000', { material: S235 })).toEqual([]);
  });
});
