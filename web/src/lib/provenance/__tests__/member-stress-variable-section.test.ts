import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'member-stress-variable-section';

function told(element: object, mode = 'pro'): boolean {
  const section = (id: number, h: number) => [id, { id, name: `R${h}`, shape: 'rect', a: 0.2 * h, iy: 0.2 * h ** 3 / 12, iz: h * 0.2 ** 3 / 12, b: 0.2, h }];
  const snapshot = {
    analysisMode: mode,
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...element }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }]],
    sections: [section(1, 0.6), section(2, 0.2)],
    loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, mode as 'pro').changes.some((change) => change.id === ID);
}

describe('who is told that a member of variable section takes the section at each point', () => {
  it.each(['pro', '3d'])('a project with one, in %s', (mode) => expect(told({ variableSection: { sectionJ: 2 } }, mode)).toBe(true));

  it.each([
    ['one section along the member', {}],
    ['the same section at both ends', { variableSection: { sectionJ: 1 } }],
    ['a truss bar, solved with end I\'s section', { type: 'truss', variableSection: { sectionJ: 2 } }],
    ['a cable, solved with end I\'s section', { behaviour: 'tensionOnly', variableSection: { sectionJ: 2 } }],
  ])('not one with %s', (_what, element) => expect(told(element)).toBe(false));
});
