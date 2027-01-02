import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };
const SIDE = 5, at = (i: number, j: number) => 1 + i * (SIDE + 1) + j, span = [...Array(SIDE).keys()], lines = [...Array(SIDE + 1).keys()];

function told(gone: (i: number, j: number) => boolean, material: object = C25): boolean {
  const nodes = lines.flatMap((i) => lines.map((j) => [at(i, j), { x: i, y: j, z: 3 }]));
  const cells = span.flatMap((i) => span.filter((j) => !gone(i, j)).map((j) => [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]));
  const snapshot = {
    analysisMode: 'pro',
    nodes: [...nodes, [900, { x: 2, y: 2, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 900, nodeJ: at(2, 2), materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 900, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...material }]],
    sections: [[1, { id: 1, name: 's', a: 0.16, iy: 2e-3, iz: 2e-3, b: 0.4, h: 0.4, shape: 'rect' }]],
    quads: cells.map((n, k) => [k + 1, { id: k + 1, nodes: n, materialId: 1, thickness: 0.2 }]), loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'slab-integrity-bars-at-openings');
}

describe('who is told that the bars an opening cuts do not hold the slab at a column', () => {
  it('a project with concrete columns and a slab with an opening', () => expect(told((i, j) => i === 3 && j === 3)).toBe(true));
  it('not one whose slab has none, nor one on steel columns', () => {
    expect(told(() => false)).toBe(false);
    expect(told((i, j) => i === 3 && j === 3, S235)).toBe(false);
  });
});
