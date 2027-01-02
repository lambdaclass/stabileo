import { describe, expect, it } from 'vitest';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (sheets: string, designData: object = {}) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '25×55', a: 0.1375, iz: 0.0007, iy: 0.0035, b: 0.25, h: 0.55, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'M25', e: 25000, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
  designData: { rcSheets: { adopted: {}, code: sheets }, ...designData },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'torsion-along-the-line-is456');

describe('who is told of the torsion along the beams of IS 456', () => {
  it('a concrete project under IS 456 and no other code', () => {
    for (const id of SHEET_CODE_LIST) expect(told(id), id).toBe(id === 'is456-2000');
  });

  it('only where its torsion is needed for equilibrium', () => {
    expect(told('is456-2000', { designOptions: { torsion: 'equilibrium' } })).toBe(true);
    expect(told('is456-2000', { designOptions: { torsion: 'compatibility' } })).toBe(false);
    expect(told('is456-2000', { rcSheets: { adopted: {}, code: 'is456-2000', torsion: 'compatibility' } })).toBe(false);
  });
});
