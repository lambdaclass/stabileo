import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const PILES = { count: 4, diameter: 0.5, length: 12, spacing: 2.5 };

function told({ code = 'aci318-19', system, footing = {}, adopted }: { code?: string; system?: string; footing?: object | null; adopted?: Record<string, unknown> }): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, name: 'C25', e: 28000, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
    sections: [[1, { id: 1, name: 's', a: 0.16, iy: 2e-3, iz: 2e-3, b: 0.4, h: 0.4, shape: 'rect' }]],
    footings: footing ? [[1, { id: 1, nodeId: 1, B: 3, L: 3, thickness: 0.8, ...footing }]] : [],
    designData: { rcSheets: { code, ...(system ? { foundationSystem: system } : {}), ...(adopted ? { adopted } : {}) } }, loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'pile-cap-size-effect');
}

describe('who is told that the shear of pile caps counts their size effect', () => {
  it('a project with a cap in the model, in the sheets, or founded on piles by them', () => {
    expect(told({ footing: { kind: 'pileCap', piles: PILES } })).toBe(true);
    expect(told({ footing: null, adopted: { 'footing:n1': { B: 3, L: 3, h: 0.8, piles: { diameter: 0.5 } } } })).toBe(true);
    expect(told({ footing: null, system: 'piles' })).toBe(true);
    expect(told({ footing: null, system: 'auto' })).toBe(true);
    expect(told({ code: 'cirsoc201-2025', footing: { kind: 'pileCap', piles: PILES } })).toBe(true);
  });

  it('not one on footings, nor one whose code the sheets do not design caps with', () => {
    expect(told({})).toBe(false);
    expect(told({ footing: null, system: 'footings' })).toBe(false);
    expect(told({ footing: null, adopted: { 'footing:n1': { B: 2, L: 2, h: 0.5 }, 'beam:1': { piles: {} } } })).toBe(false);
    expect(told({ code: 'en1992-1-1', footing: { kind: 'pileCap', piles: PILES } })).toBe(false);
  });
});
