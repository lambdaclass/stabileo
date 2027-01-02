import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const TEE = { id: 1, name: 'T 60×55', a: 0.1795, iz: 0.0026, iy: 0.005, b: 0.6, h: 0.55, tw: 0.25, tf: 0.12, shape: 'T' };
const RECT = { id: 1, name: '25×55', a: 0.1375, iz: 0.0007, iy: 0.0035, b: 0.25, h: 0.55, shape: 'rect' };
const told = (o: { section?: object; steel?: boolean; flange?: boolean; legacy?: boolean; beams?: number[]; legacyBeams?: number[]; sheets?: string; mode?: '2d' }) => assessProject({
  analysisMode: o.mode ?? 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [], sections: [[1, o.section ?? RECT]],
  materials: [[1, o.steel ? { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } : { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25, fy: 25 }]],
  designData: {
    ...(o.flange === undefined ? {} : { designOptions: { flange: o.flange, ...(o.beams ? { flangeBeams: o.beams } : {}) } }),
    rcSheets: { adopted: {}, ...(o.sheets ? { code: o.sheets } : {}), ...(o.legacy ? { flange: true } : {}), ...(o.legacyBeams ? { flangeBeams: o.legacyBeams } : {}) },
  },
} as unknown as FeatureSnapshot, null, o.mode ?? 'pro').changes.some((change) => change.id === 'flanged-beams-axial-force');

describe('who is told of beams with a flange and an axial force', () => {
  it('a project with a concrete T or inverted L, under any concrete code', () => {
    for (const sheets of [undefined, 'cirsoc201-2025', 'en1992-1-1', 'nbr6118-2023', 'nsr10-c-2010']) for (const shape of ['T', 'invL']) expect(told({ section: { ...TEE, shape }, sheets }), `${shape} ${sheets}`).toBe(true);
  });
  it('one whose beams take the slab as their flange under CIRSOC 201 or ACI 318-19, wherever the option is kept', () => {
    for (const sheets of [undefined, 'cirsoc201-2025', 'aci318-19']) expect(told({ flange: true, sheets }), sheets).toBe(true);
    expect(told({ legacy: true })).toBe(true);
  });
  it('one that lists the beams that take it, and not one whose list is empty', () => {
    expect(told({ flange: true })).toBe(true);
    expect(told({ flange: true, beams: [3] })).toBe(true);
    expect(told({ flange: true, beams: [] })).toBe(false);
    expect(told({ legacy: true, legacyBeams: [3] })).toBe(true);
    expect(told({ legacy: true, legacyBeams: [] })).toBe(false);
    expect(told({ flange: true, legacyBeams: [] })).toBe(true);
    expect(told({ section: TEE, flange: true, beams: [] })).toBe(true);
  });
  it('not the other concrete projects, nor the same slab under another code, nor a steel T', () => {
    expect(told({})).toBe(false);
    expect(told({ flange: false, legacy: true })).toBe(false);
    for (const sheets of ['en1992-1-1', 'nsr10-c-2010', 'ts500-2000']) expect(told({ flange: true, sheets }), sheets).toBe(false);
    expect(told({ section: TEE, steel: true })).toBe(false);
    expect(told({ section: TEE, mode: '2d' })).toBe(false);
  });
});
