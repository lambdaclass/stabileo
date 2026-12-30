import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };
const disc = { shape: 'CHS', b: 0.4, h: 0.4, a: Math.PI * 0.04 }, tube = { ...disc, t: 0.05, a: Math.PI * (0.04 - 0.0225) };

function told(section: object, o: { beam?: boolean; material?: object } = {}): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, o.beam ? { x: 5, y: 0, z: 0 } : { x: 0, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', iy: 1.2566e-3, iz: 1.2566e-3, ...section }]],
    loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'round-columns-in-sheets');
}

describe('who is told that the sheets design round columns', () => {
  it('a project with one of concrete', () => expect(told(disc)).toBe(true));
  it('not one with a tube, a rectangle, a round beam or a round bar of steel', () => {
    expect(told(tube)).toBe(false);
    expect(told({ shape: 'rect', b: 0.4, h: 0.4, a: 0.16 })).toBe(false);
    expect(told(disc, { beam: true })).toBe(false);
    expect(told(disc, { material: S235 })).toBe(false);
  });
});
