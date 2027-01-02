import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const hold = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
const told = (o: { element?: object; support?: object; joints?: boolean }) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 4 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...o.element }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d', ...o.support }]], loads: [],
  sections: [1, 2].map((id) => [id, { id, name: `I ${id}`, a: 0.01, iz: 0.00002, iy: 0.0002, b: 0.2, h: 0.2 * id, tf: 0.015, tw: 0.008, shape: 'I' }]),
  materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  ...(o.joints === false ? {} : { jointDesigns: [[1, { typology: { kind: 'basePinned', params: {} } }]] }),
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'joint-member-ends');

describe('who is told that joints were read at the wrong end', () => {
  it('a project with joints of its own, and a taper, a release or a support stated by its restraints or a spring', () => {
    expect(told({ element: { variableSection: { sectionJ: 2 } } })).toBe(true);
    expect(told({ element: { releaseJ: { my: true, mz: false, t: false } } })).toBe(true);
    expect(told({ support: { type: 'custom3d', dofRestraints: hold } })).toBe(true);
    expect(told({ support: { type: 'spring3d', krx: 100 } })).toBe(true);
    expect(told({ support: { type: 'pinned' } })).toBe(true);
  });
  it('not one of plain members on fixed supports, nor one without joints', () => {
    expect(told({})).toBe(false);
    expect(told({ support: { type: 'pinned3d' } })).toBe(false);
    expect(told({ joints: false, element: { variableSection: { sectionJ: 2 } } })).toBe(false);
  });
});
