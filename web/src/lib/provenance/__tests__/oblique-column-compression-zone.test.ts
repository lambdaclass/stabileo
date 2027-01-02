import { describe, expect, it } from 'vitest';
import { FAMILY_STACKS, type LoadFamilyChoice } from '../../codes/families/stacks';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'oblique-column-compression-zone';
const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 };

interface Project { concrete?: string; revision?: number; sheets?: string; loads?: LoadFamilyChoice; material?: object; shape?: 'column' | 'wall' | 'slab' }

function told({ concrete, revision = 1, sheets, loads, material = C25, shape = 'column' }: Project): boolean {
  const bound = (adapterId: string, appliedAtRevision: number) => ({ state: 'applied', adapterId, appliedAtRevision });
  const up = shape === 'slab' ? { y: 3, z: 0 } : { y: 0, z: 3 };
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 2, y: 0, z: 0 }], [3, { x: 2, ...up }], [4, { x: 0, ...up }]],
    elements: shape === 'column' ? [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 4, materialId: 1, sectionId: 1 }]] : [],
    quads: shape === 'column' ? [] : [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]],
    groups: shape === 'wall' ? [[1, { id: 1, name: 'T1', data: { kind: 'wall', shells: [1] } }]] : [],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...material }]],
    sections: [[1, { id: 1, name: '40x40', a: 0.16, iy: 2.13e-3, iz: 2.13e-3, b: 0.4, h: 0.4, shape: 'rect' }]],
    loads: [], regulations: { roles: { ...(loads && { basis: bound(FAMILY_STACKS[loads].basis!, 1) }), ...(concrete && { concrete: bound(concrete, revision) }) } },
    ...(sheets && { designData: { rcSheets: { code: sheets } } }),
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === ID);
}

describe('who is told that columns integrate the concrete\'s own law', () => {
  it.each(['nbr6118-2023', 'is456-2000'])('concrete projects under %s', (concrete) => expect(told({ concrete })).toBe(true));
  it.each(['aci-aisc', 'eurocode', 'cirsoc', 'ts500-2000'])('not those under %s', (concrete) => expect(told({ concrete })).toBe(false));
  it.each(['brazil', 'india'] as const)('those that take the code from the loads of %s', (loads) => {
    expect(told({ loads })).toBe(true);
    expect(told({ loads, concrete: 'cirsoc', revision: 0 })).toBe(true);
    expect(told({ loads, concrete: 'eurocode' })).toBe(false);
  });
  it('by the code the sheets carry on their own, whatever the regulations say', () => {
    expect(told({ concrete: 'aci-aisc', sheets: 'nbr6118-2023' })).toBe(true);
    expect(told({ concrete: 'nbr6118-2023', sheets: 'aci318-19' })).toBe(false);
  });
  it('those with walls modelled as shells alone, and not those with slabs alone', () => {
    expect(told({ concrete: 'nbr6118-2023', shape: 'wall' })).toBe(true);
    expect(told({ concrete: 'aci-aisc', shape: 'wall' })).toBe(false);
    expect(told({ concrete: 'nbr6118-2023', shape: 'slab' })).toBe(false);
  });
  it('not a steel one, in members or in shells', () => {
    expect(told({ concrete: 'nbr6118-2023', material: S235 })).toBe(false);
    expect(told({ concrete: 'nbr6118-2023', material: S235, shape: 'wall' })).toBe(false);
  });
});
