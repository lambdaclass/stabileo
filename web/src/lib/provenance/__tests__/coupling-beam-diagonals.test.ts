import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (o: { code?: string; seismic?: boolean; wall?: boolean }) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 1, y: 0, z: 0 }], [3, { x: 1, y: 0, z: 1 }], [4, { x: 0, y: 0, z: 1 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 4, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '40×40', a: 0.16, iz: 0.00213, iy: 0.00213, b: 0.4, h: 0.4, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-30', e: 25743, nu: 0.2, rho: 25, fc: 30 }]],
  quads: o.wall === false ? [] : [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]],
  designData: { designOptions: { seismic: o.seismic ?? true }, rcSheets: { adopted: {}, ...(o.code ? { code: o.code } : {}) } },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'coupling-beam-diagonals');

describe('who is told of the diagonal bars of coupling beams', () => {
  it('a project with walls designed for earthquakes under CIRSOC 201', () => {
    expect(told({})).toBe(true);
    expect(told({ code: 'cirsoc201-2025' })).toBe(true);
  });
  it('not one without seismic design, without walls, or under another code', () => {
    expect(told({ seismic: false })).toBe(false);
    expect(told({ wall: false })).toBe(false);
    expect(told({ code: 'aci318-19' })).toBe(false);
  });
});
