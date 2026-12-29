import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'deflection-on-solved-inertia';
const composite = { version: 1, refMaterialId: 2, parts: [{ id: 1, materialId: 1 }, { id: 2 }] };

function beam(element: object, section: object = {}): FeatureSnapshot {
  return {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...element }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }], [2, { id: 2, name: 'H-25', e: 25000, nu: 0.2, rho: 25, fc: 25 }]],
    sections: [[1, { id: 1, name: 'S', a: 0.01, iy: 1e-4, iz: 1e-4, ...section }]],
    loads: [],
  } as unknown as FeatureSnapshot;
}
const told = (snapshot: FeatureSnapshot) => assessProject(snapshot, null, 'pro').changes.map((change) => change.id);

describe('who is told that deflections use the inertia of the solve', () => {
  it.each([
    ['a reduced Iy', beam({ stiffness: { iy: 0.35 } })],
    ['a reduced Iz', beam({ stiffness: { iz: 0.7 } })],
    ['a composite section referred to another material', beam({}, { drawn: composite })],
  ])('a member with %s', (_what, snapshot) => expect(told(snapshot)).toContain(ID));

  it.each([
    ['no factor', beam({})],
    ['factors of 1', beam({ stiffness: { iy: 1, iz: 1 } })],
    ['a factor on A or J alone', beam({ stiffness: { a: 0.5, j: 0.1 } })],
    ['a composite section referred to its own material', beam({ materialId: 2 }, { drawn: composite })],
    ['a drawn section of one material', beam({}, { drawn: { version: 1, refMaterialId: 2, parts: [{ id: 1 }] } })],
  ])('not a member with %s', (_what, snapshot) => expect(told(snapshot)).not.toContain(ID));
});
