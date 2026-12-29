import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (kind: string, corners: number[][]) => assessProject({
  analysisMode: 'pro',
  nodes: corners.map(([x, y, z], i) => [i + 1, { x, y, z }]),
  elements: [], supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], sections: [], loads: [],
  materials: [[1, { id: 1, name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 }]],
  groups: [[1, { id: 1, name: 'L1', kind: 'physicalMember', members: { nodes: [1, 2, 3, 4] }, data: { kind, provenance: 'declared', surface: { loops: [4], materialId: 1, thickness: 0.2, mesh: { size: 0.5 } } } }]],
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'slab-stood-up-by-mode-change');

const standing = [[0, 0, 0], [6, 0, 0], [6, 0, 4], [0, 0, 4]];

describe('who is told that a slab was stood up by a change of mode', () => {
  it('a project with a slab standing at y = 0', () => expect(told('slab', standing)).toBe(true));
  it('not one with a wall there', () => expect(told('wall', standing)).toBe(false));
  it('not one with the slab lying', () => expect(told('slab', standing.map(([x, , z]) => [x!, z!, 0]))).toBe(false));
  it('not one with a sloped slab off that plane', () => expect(told('slab', [[0, 0, 0], [6, 0, 0], [6, 4, 2], [0, 4, 2]])).toBe(false));
});
