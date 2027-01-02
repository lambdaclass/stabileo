import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { computeLocalAxes3D } from '../../engine/local-axes-3d';
import { punchingDemands } from '../demands';

type V = [number, number, number];
const BELOW = { my: 40, mz: 10 };
const ABOVE_GLOBAL: V = [-5, 15, 0];

const P = (id: number, x: number, y: number, z: number) => ({ id, x, y, z });
const joint = (roll: number, reversed: boolean) => {
  const nodes = new Map([P(1, 0, 0, 0), P(2, 0, 0, 3), P(3, 0, 0, 6), P(4, 3, 0, 3), P(5, 3, 3, 3), P(6, 0, 3, 3)].map((p) => [p.id, p]));
  const above: { id: number; nodeI: number; nodeJ: number; sectionId: number; rollAngle?: number } = reversed ? { id: 2, nodeI: 3, nodeJ: 2, sectionId: 1, rollAngle: roll } : { id: 2, nodeI: 2, nodeJ: 3, sectionId: 1, rollAngle: roll };
  const lower = computeLocalAxes3D(nodes.get(1)!, nodes.get(2)!);
  const ax = computeLocalAxes3D(nodes.get(above.nodeI)!, nodes.get(above.nodeJ)!, undefined, roll);
  const dot = (a: V, b: readonly number[]) => a[0] * b[0]! + a[1] * b[1]! + a[2] * b[2]!;
  const s = reversed ? -1 : 1;
  const global: V = [0, 1, 2].map((k) => ABOVE_GLOBAL[0] * lower.ey[k]! + ABOVE_GLOBAL[1] * lower.ez[k]!) as V;
  const my = s * dot(global, ax.ey), mz = s * dot(global, ax.ez);
  const f = (id: number, m: { my: number; mz: number }) => ({
    elementId: id, length: 3, nStart: -500, nEnd: -500, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: m.my, myEnd: m.my, mzStart: m.mz, mzEnd: m.mz,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  });
  const [d] = punchingDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }], [2, above]]), sections: new Map([[1, { id: 1, b: 0.4, h: 0.4 }]]),
    supportNodes: new Set([1]), shells: { nodes, quads: new Map([[10, { id: 10, nodes: [2, 4, 5, 6], thickness: 0.2 }]]) },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1, 2], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [f(1, BELOW), f(2, { my, mz })] } as unknown as AnalysisResults3D }],
  } as never);
  const k = d!.joint.forces[0]!;
  return { x: k.unbalancedMomentX, y: k.unbalancedMomentY };
};

it('subtracts the moment of an upper column with the same axes', () => {
  const r = joint(0, false);
  expect(r.x).toBeCloseTo(BELOW.mz - ABOVE_GLOBAL[1], 9);
  expect(r.y).toBeCloseTo(-(BELOW.my - ABOVE_GLOBAL[0]), 9);
});

it.each([[90, false], [37, false], [0, true], [90, true]])('subtracts the same physical moment of an upper column rolled %s° (reversed: %s)', (roll, reversed) => {
  const r = joint(roll as number, reversed as boolean);
  expect(r.x).toBeCloseTo(BELOW.mz - ABOVE_GLOBAL[1], 9);
  expect(r.y).toBeCloseTo(-(BELOW.my - ABOVE_GLOBAL[0]), 9);
});
