import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import { leavesAnOpening } from '../slab-openings';
import type { FeatureSnapshot } from '../model-features';

const SIDE = 5;
const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };
const at = (i: number, j: number) => 1 + i * (SIDE + 1) + j;
type Cells = (i: number, j: number) => boolean;

function mesh(gone: Cells, upright = false) {
  const nodes: Array<[number, { x: number; y: number; z: number }]> = [], quads: Array<[number, { id: number; nodes: number[]; materialId: number; thickness: number }]> = [];
  for (let i = 0; i <= SIDE; i++) for (let j = 0; j <= SIDE; j++) nodes.push([at(i, j), upright ? { x: i, y: 0, z: 3 + j } : { x: i, y: j, z: 3 }]);
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) if (!gone(i, j)) quads.push([quads.length + 1, { id: quads.length + 1, nodes: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], materialId: 1, thickness: 0.2 }]);
  return { nodes, quads };
}

function told(gone: Cells, o: { material?: object; upright?: boolean } = {}): boolean {
  const { nodes, quads } = mesh(gone, o.upright);
  const snapshot = {
    analysisMode: 'pro',
    nodes: [...nodes, [900, { x: 2, y: 2, z: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 900, nodeJ: at(2, 2), materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 900, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', a: 0.16, iy: 2e-3, iz: 2e-3, b: 0.4, h: 0.4, shape: 'rect' }]],
    quads, loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'punching-with-openings-near');
}
const shells = (gone: Cells) => { const m = mesh(gone); return [m.quads.map(([, q]) => q.nodes), new Map(m.nodes)] as const; };

describe('who is told that punching reads the openings near a column', () => {
  it('a project with a concrete column and a slab with a shell left out', () => expect(told((i, j) => i === 3 && j === 3)).toBe(true));
  it('not one whose slab is whole, or only notched at its edge', () => {
    expect(told(() => false)).toBe(false);
    expect(told((i, j) => i === 4 && j === 2)).toBe(false);
  });
  it('nor one with a hole in a wall, or a slab on steel columns', () => {
    expect(told((i, j) => i === 3 && j === 3, { upright: true })).toBe(false);
    expect(told((i, j) => i === 3 && j === 3, { material: S235 })).toBe(false);
  });
});

describe('the openings a set of flat shells leaves', () => {
  it('are found in any of its sheets, and two sheets with none are none', () => {
    const split: Cells = (i) => i === 2;
    expect(leavesAnOpening(...shells(split))).toBe(false);
    expect(leavesAnOpening(...shells((i, j) => split(i, j) || (i === 4 && j === 0)))).toBe(false);
    expect(leavesAnOpening(...shells((i, j) => (i > 0 && i < 4 && j > 0 && j < 4)))).toBe(true);
  });
  it('are none without shells', () => expect(leavesAnOpening([], new Map())).toBe(false));
});
