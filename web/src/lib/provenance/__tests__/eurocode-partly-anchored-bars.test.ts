import { describe, expect, it } from 'vitest';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const EUROCODE = ['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete'];
const told = (sheets: string) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '25×55', a: 0.1375, iz: 0.0007, iy: 0.0035, b: 0.25, h: 0.55, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
  designData: { rcSheets: { adopted: {}, code: sheets } },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'eurocode-partly-anchored-bars');

describe('who is told of the bars partly anchored', () => {
  it('a concrete project under the Eurocode or one of its national versions', () => {
    for (const id of SHEET_CODE_LIST) expect(told(id), id).toBe(EUROCODE.includes(id));
  });
});
