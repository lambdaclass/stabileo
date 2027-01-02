import { describe, expect, it } from 'vitest';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (sheets: string, o: { steel?: boolean; mode?: '2d' } = {}) => assessProject({
  analysisMode: o.mode ?? 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '25×55', a: 0.1375, iz: 0.0007, iy: 0.0035, b: 0.25, h: 0.55, shape: 'rect' }]],
  materials: [[1, o.steel ? { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } : { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
  designData: { rcSheets: { adopted: {}, code: sheets } },
} as unknown as FeatureSnapshot, null, o.mode ?? 'pro').changes.some((change) => change.id === 'beam-stations-every-code');

describe('who is told that the beam sheets read every combination', () => {
  it('a concrete project under every code but CIRSOC 201 and ACI 318-19', () => {
    for (const id of SHEET_CODE_LIST) expect(told(id), id).toBe(!/^(cirsoc|aci318-19)/.test(id));
  });
  it('not a steel project, nor a plane one', () => {
    expect(told('nsr10-c-2010', { steel: true })).toBe(false);
    expect(told('nsr10-c-2010', { mode: '2d' })).toBe(false);
  });
});
