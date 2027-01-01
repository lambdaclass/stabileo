import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

type Off = { frame: 'global' | 'local'; x: number; y: number; z: number };

const told = (o: { member?: Off; wall?: Off; type?: string }) => assessProject({
  analysisMode: 'pro',
  nodes: [[0, 0, 0], [0, 0, 3], [5, 0, 3], [5, 0, 0]].map(([x, y, z], i) => [i + 1, { x, y, z }]),
  elements: [[1, { id: 1, type: o.type ?? 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(o.member ? { offset: { frame: o.member.frame, i: o.member, j: o.member } } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: '20×70', a: 0.14, iz: 0.0057, iy: 0.0005, b: 0.2, h: 0.7, shape: 'rect' }]],
  materials: [[1, { id: 1, name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 }]],
  groups: o.wall ? [[1, { id: 1, name: 'T1', kind: 'physicalMember', members: { nodes: [1, 4, 3, 2] }, data: { kind: 'wall', provenance: 'declared', surface: { loops: [4], materialId: 1, thickness: 0.2, mesh: {}, offset: o.wall } } }]] : [],
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'supports-where-they-stand');

describe('who is told that members off their nodes were read as standing on them', () => {
  it('a project with a column moved in plan', () => expect(told({ member: { frame: 'global', x: 0.35, y: 0, z: 0 } })).toBe(true));
  it('one with a member moved along its own axes', () => expect(told({ member: { frame: 'local', x: 0, y: 0, z: 0.35 } })).toBe(true));
  it('one with a wall moved in plan', () => expect(told({ wall: { frame: 'global', x: 0, y: 0.1, z: 0 } })).toBe(true));
  it('not one whose members stand on their nodes, or are only lowered', () => {
    expect(told({})).toBe(false);
    expect(told({ member: { frame: 'global', x: 0, y: 0, z: -0.25 } })).toBe(false);
    expect(told({ wall: { frame: 'global', x: 0, y: 0, z: -0.1 } })).toBe(false);
  });
  it('not one where only a truss bar is moved', () => expect(told({ type: 'truss', member: { frame: 'global', x: 0.1, y: 0, z: 0 } })).toBe(false));
});
