import { expect, it } from 'vitest';
import { modelStore, uiStore } from '..';

it.fails('#3125 a 6 m truss 1 m high with 10 kN on its apex, braced across X–Z, stands on its two feet in 2D', () => {
  modelStore.clear();
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
  const left = modelStore.addNode(0, 0, 0), right = modelStore.addNode(6, 0, 0), apex = modelStore.addNode(3, 0, 1);
  for (const [i, j] of [[left, right], [left, apex], [apex, right]] as const) modelStore.addElement(i, j, 'truss');
  for (const [nodeId, tx, tz] of [[left, true, true], [right, false, true], [apex, false, false]] as const) {
    modelStore.addSupportEntry({ nodeId, type: 'custom3d', dofFrame: 'global', dofRestraints: { tx, ty: true, tz, rx: false, ry: false, rz: false } } as never);
  }
  modelStore.addNodalLoad3D(apex, 0, 0, -10, 0, 0, 0);
  uiStore.analysisPlane2D = 'xz';
  const { reactions, elementForces } = modelStore.solve(false, 'xz') as { reactions: Array<{ nodeId: number; rz: number }>; elementForces: Array<{ nStart: number }> };
  const up = (node: number) => reactions.find((r) => r.nodeId === node)?.rz ?? 0;
  expect([up(left), up(right), up(apex)]).toEqual([expect.closeTo(5, 9), expect.closeTo(5, 9), expect.closeTo(0, 9)]);
  const forces = elementForces.map((f) => Math.abs(f.nStart)).sort((a, b) => a - b);
  expect(forces).toEqual([expect.closeTo(15, 6), expect.closeTo(5 * Math.sqrt(10), 6), expect.closeTo(5 * Math.sqrt(10), 6)]);
});
