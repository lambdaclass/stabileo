import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { punchingDemands } from '../demands';

const P = (id: number, x: number, y: number, z: number) => ({ id, x, y, z });
const force = (id: number) => ({
  elementId: id, length: 3, nStart: -500, nEnd: -500, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
  myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
});
type Arm = { to: [number, number, number]; type?: 'truss' };
const joint = (arms: Arm[]) => {
  const nodes = new Map([P(1, 0, 0, 0), P(2, 0, 0, 3), P(4, 3, 0, 3), P(5, 3, 3, 3), P(6, 0, 3, 3), ...arms.map((a, i) => P(20 + i, ...a.to))].map((p) => [p.id, p]));
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; type?: string }>([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]);
  arms.forEach((a, i) => elements.set(10 + i, { id: 10 + i, nodeI: 2, nodeJ: 20 + i, sectionId: 1, ...(a.type ? { type: a.type } : {}) }));
  return punchingDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.4, h: 0.4 }]]),
    supportNodes: new Set([1]), shells: { nodes, quads: new Map([[30, { id: 30, nodes: [2, 4, 5, 6], thickness: 0.2 }]]) },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [force(1), ...arms.map((_, i) => force(10 + i))] } as unknown as AnalysisResults3D }],
  } as never);
};

describe('#2670 a slab-column joint is spared punching only where beams frame it along two perpendicular directions', () => {
  it('a truss member along one axis does not stand for a beam', () => {
    expect(joint([{ to: [3, 0, 3] }, { to: [0, 3, 3], type: 'truss' }])).toHaveLength(1);
  });

  it('two beams that are not perpendicular, binned to x and y, do not spare it', () => {
    expect(joint([{ to: [3, 0, 3] }, { to: [3, 3.05, 3] }])).toHaveLength(1);
  });

  it('an inclined brace does not stand for a beam', () => {
    expect(joint([{ to: [3, 0, 3] }, { to: [0, 3, 6] }])).toHaveLength(1);
  });

  it('beams along x and y spare it, and along x and -x they do not', () => {
    expect(joint([{ to: [3, 0, 3] }, { to: [0, 3, 3] }])).toHaveLength(0);
    expect(joint([{ to: [3, 0, 3] }, { to: [0, -3, 3] }])).toHaveLength(0);
    expect(joint([{ to: [3, 0, 3] }, { to: [-3, 0, 3] }])).toHaveLength(1);
    expect(joint([])).toHaveLength(1);
  });

  it('a skewed grid with perpendicular beams spares it', () => {
    expect(joint([{ to: [3, 1, 3] }, { to: [-1, 3, 3] }])).toHaveLength(0);
  });

  it('a beam 9° off square spares it, 11° off does not', () => {
    const off = (deg: number): [number, number, number] => [-3 * Math.sin((deg * Math.PI) / 180), 3 * Math.cos((deg * Math.PI) / 180), 3];
    expect(joint([{ to: [3, 0, 3] }, { to: off(9) }])).toHaveLength(0);
    expect(joint([{ to: [3, 0, 3] }, { to: off(11) }])).toHaveLength(1);
  });
});

describe('a tier: a slab inclined on its raker and a ring beam', () => {
  const tier = (arms: Array<[number, number, number]>) => {
    const nodes = new Map([P(1, 0, 0, 0), P(2, 0, 0, 3), P(4, 3, 0, 3), P(5, 3, 3, 4.2), P(6, 0, 3, 4.2), ...arms.map((to, i) => P(20 + i, ...to))].map((p) => [p.id, p]));
    const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number }>([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]);
    arms.forEach((_, i) => elements.set(10 + i, { id: 10 + i, nodeI: 2, nodeJ: 20 + i, sectionId: 1 }));
    return punchingDemands({
      nodes, elements, sections: new Map([[1, { id: 1, b: 0.4, h: 0.4 }]]),
      supportNodes: new Set([1]), shells: { nodes, quads: new Map([[30, { id: 30, nodes: [2, 4, 5, 6], thickness: 0.2 }]]) },
      groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
      sets: [{ name: 'U1', result: { elementForces: [force(1), ...arms.map((_, i) => force(10 + i))] } as unknown as AnalysisResults3D }],
    } as never);
  };

  it('is framed both ways by the raker up its slope and the ring beam across it', () => {
    expect(tier([[3, 0, 3], [0, 3, 4.2]])).toHaveLength(0);
  });

  it('is punched where only the ring beam reaches the column', () => {
    expect(tier([[3, 0, 3]])).toHaveLength(1);
  });
});
