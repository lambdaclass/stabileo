import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'planar-nodal-load-off-drawing-plane';

function cantilever(over: Partial<FeatureSnapshot> & { loads?: unknown[] }): FeatureSnapshot {
  return {
    analysisMode: '2d',
    nodes: [[1, { x: 0, y: 0 }], [2, { x: 3, y: 0 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed' }]],
    materials: [[1, { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iz: 0.00008356 }]],
    ...over,
  } as FeatureSnapshot;
}

const told = (snapshot: FeatureSnapshot) => assessProject(snapshot, null, '2d').changes.map((change) => change.id);
const tip = (data: Record<string, number>) => ({ type: 'nodal', data: { id: 1, nodeId: 2, ...data } });

describe('who is told that a planar nodal load now acts in its drawing plane', () => {
  it.each([
    ['xz', { fx: 0, fz: -5, my: 0 }],
    ['xz', { fx: 0, fz: 0, my: 4 }],
    ['xz', { fx: 0, fy: -5 }],
    ['yz', { fx: 7, fz: 0, my: 0 }],
    ['yz', { fx: 0, fz: -5, my: 0 }],
    ['yz', { fx: 0, fz: 0, my: 4 }],
  ] as const)('a project in %s with %j', (drawPlane2D, load) => {
    expect(told(cantilever({ drawPlane2D, loads: [tip(load)] }))).toContain(ID);
  });

  it('a project that stored no plane and whose data fit none', () => {
    expect(told(cantilever({ loads: [tip({ fx: 0, fz: -5, my: 0 })] }))).toContain(ID);
  });

  it.each([
    ['in XY, where the load acts in full', { drawPlane2D: 'xy', loads: [tip({ fx: 0, fz: -5, my: 4 })] }],
    ['in XZ with a load across alone, which was read as it is', { drawPlane2D: 'xz', loads: [tip({ fx: 7, fz: 0, my: 0 })] }],
    ['with a load of nothing but rounding', { drawPlane2D: 'xz', loads: [tip({ fx: 0, fz: 1e-16, my: 0 })] }],
    ['with a load that has no forces written', { drawPlane2D: 'yz', loads: [{ type: 'nodal', data: { id: 1, nodeId: 2 } }] }],
    ['with member loads only', { drawPlane2D: 'xz', loads: [{ type: 'distributed', data: { id: 1, elementId: 1, qI: -2, qJ: -2 } }] }],
    ['with a null row among its loads', { drawPlane2D: 'xz', loads: [null] }],
    ['whose geometry settles XY', { nodes: [[1, { x: 0, y: 0 }], [2, { x: 3, y: 1 }]], loads: [tip({ fx: 0, fz: -5, my: 0 })] }],
  ] as const)('not a project %s', (_what, over) => {
    expect(told(cantilever(over as never))).not.toContain(ID);
  });

  it('not a space project', () => {
    const snapshot = cantilever({ analysisMode: '3d', loads: [tip({ fx: 0, fz: -5, my: 0 })] });
    expect(assessProject(snapshot, null, '3d').changes.map((change) => change.id)).not.toContain(ID);
  });
});
