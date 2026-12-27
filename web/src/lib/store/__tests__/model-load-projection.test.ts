import { beforeEach, describe, expect, it } from 'vitest';
import { solvePDelta } from '../../engine/wasm-solver';
import { modelStore, uiStore } from '..';

const length = 2;
const qI = -4;
const qJ = -2;

beforeEach(() => {
  uiStore.analysisMode = '2d';
  modelStore.clear();
  modelStore.model.loadCases = [{ id: 1, name: 'Test load', type: 'D' }];
  modelStore.model.combinations = [{ id: 1, name: 'Test combination', factors: [{ caseId: 1, factor: 1 }] }];
});

function distributedCantilever(plane: 'xy' | 'xz' | 'yz') {
  const root = modelStore.addNode(0, 0, 0);
  const tip = modelStore.addNode(plane === 'yz' ? 0 : length, plane === 'yz' ? length : 0, 0);
  const member = modelStore.addElement(root, tip);
  modelStore.addSupportEntry({ nodeId: root, type: 'fixed' });
  return { root, tip, member };
}

async function expectProjectedLoad(
  plane: 'xy' | 'xz' | 'yz', root: number, member: number, interval?: { a: number; b: number },
) {
  const loadedLength = interval ? interval.b - interval.a : length;
  const reaction = -(qI + qJ) * loadedLength / 2;
  const expected = { reactions: [{ nodeId: root, rz: expect.closeTo(reaction, 12) }] };
  expect.soft(modelStore.solve(false, plane), 'linear').toMatchObject(expected);
  expect.soft(await modelStore.solveAsync(false, plane), 'async').toMatchObject(expected);

  const combined = modelStore.solveCombinations(false, plane);
  expect.soft(typeof combined === 'object' && combined?.perCase.get(1), 'load case').toMatchObject(expected);
  expect.soft(typeof combined === 'object' && combined?.perCombo.get(1), 'combination').toMatchObject(expected);

  const input = modelStore.buildSolverInput(false, plane);
  expect(input?.loads).toMatchObject([{ type: 'distributed', data: { elementId: member, qI, qJ, ...interval } }]);
  expect(solvePDelta(input!)).toMatchObject({ converged: true, results: expected });
}

it('uses qY for a spatial distributed load in XY', async () => {
  const { root, member } = distributedCantilever('xy');
  modelStore.addDistributedLoad3D(member, qI, qJ, 0, 0);
  await expectProjectedLoad('xy', root, member);
});

it.each(['local', 'global', 'projected'] as const)('preserves the span of a partial %s XY load', async frame => {
  const { root, member } = distributedCantilever('xy');
  const a = length / 4;
  const b = 3 * length / 4;
  modelStore.addDistributedLoad3D(member, qI, qJ, 0, 0, a, b, 1, { frame });
  await expectProjectedLoad('xy', root, member, { a, b });
});

it('still solves an authored planar load in XY', async () => {
  const { root, member } = distributedCantilever('xy');
  modelStore.addDistributedLoad(member, qI, qJ);
  await expectProjectedLoad('xy', root, member);
});

it.each(['xz', 'yz'] as const)('uses qZ for a spatial distributed load in %s', async plane => {
  const { root, member } = distributedCantilever(plane);
  modelStore.addDistributedLoad3D(member, 0, 0, qI, qJ);
  await expectProjectedLoad(plane, root, member);
});

it.each(['xy', 'xz', 'yz'] as const)('refuses to discard the other spatial load component in %s', async plane => {
  const { member } = distributedCantilever(plane);
  modelStore.addDistributedLoad3D(member, qI, qJ, qJ, qI, undefined, undefined, 1, { frame: 'global' });
  await expectProjectionRefused(plane);
});

async function expectProjectionRefused(plane: 'xy' | 'xz' | 'yz') {
  const refused = expect.stringMatching(/refus/i);
  expect.soft(modelStore.solve(false, plane)).toEqual(refused);
  expect.soft(await modelStore.solveAsync(false, plane)).toEqual(refused);
  expect.soft(modelStore.solveCombinations(false, plane)).toEqual(refused);
  expect(() => modelStore.buildSolverInput(false, plane)).toThrow(/refus/i);
}

it.each(['axial', 'roll', 'reversal', 'offset', 'inclined global'] as const)(
  'keeps the XY refusal when the %s load cannot be represented by qY',
  async variant => {
    const { root, tip, member } = distributedCantilever('xy');
    if (variant === 'roll') modelStore.updateElement(member, { rollAngle: 90 });
    if (variant === 'reversal') modelStore.updateElement(member, { nodeI: tip, nodeJ: root });
    if (variant === 'offset') modelStore.setElementOffset(member, { frame: 'global', j: { x: 0, y: length / 2, z: 0 } });
    if (variant === 'inclined global') modelStore.updateNode(tip, length, length / 2, 0);
    modelStore.addDistributedLoad3D(member, qI, qJ, 0, 0, undefined, undefined, 1, {
      ...(variant === 'axial' ? { qXI: qI, qXJ: -qI } : {}),
      frame: variant === 'inclined global' ? 'global' : 'local',
    });
    await expectProjectionRefused('xy');
  },
);

function planarCantilever(plane: 'xy' | 'xz' | 'yz') {
  const { root, tip, member } = distributedCantilever(plane);
  uiStore.analysisPlane2D = plane;
  return { root, tip, member };
}

type PlaneSolved = { reactions: Array<{ nodeId: number; rx: number; rz: number; my: number }> };

it.each(['xy', 'xz', 'yz'] as const)('a 5 kN tip load and 2 kN/m on the 2 m cantilever drawn in %s: 9 kN and 14 kN·m', (plane) => {
  const { root, tip, member } = planarCantilever(plane);
  modelStore.addNodalLoad(tip, 0, -5, 0);
  modelStore.addDistributedLoad(member, -2);
  const s = modelStore.solve(false, plane) as PlaneSolved;
  expect(s.reactions).toMatchObject([{ nodeId: root, rz: expect.closeTo(2 * length + 5, 12) }]);
  expect(Math.abs(s.reactions[0]!.my)).toBeCloseTo(2 * length * length / 2 + 5 * length, 12);
});

/** A planar nodal load is told in the drawing plane: across it, up it and in it. At the root of the 2 m cantilever its reactions are the load's own, by hand. */
const AT_THE_TIP = [
  ['a vertical force', [0, -5, 0]],
  ['a moment', [0, 0, 4]],
  ['a vertical force and a moment', [0, -5, 4]],
  ['a force along the member beside a vertical one', [7, -5, 0]],
  ['a force along the member alone', [7, 0, 0]],
] as const;

describe.each(['xy', 'xz', 'yz'] as const)('a planar nodal load on a cantilever drawn in %s', (plane) => {
  it.each(AT_THE_TIP)('%s acts in the plane, whole, by every way of solving', async (_what, [fx, fz, my]) => {
    const { root, tip } = planarCantilever(plane);
    modelStore.addNodalLoad(tip, fx, fz, my);
    const before = structuredClone(modelStore.snapshot().loads);
    const s = modelStore.solve(false, plane) as PlaneSolved;
    expect(s.reactions).toMatchObject([{ nodeId: root, rx: expect.closeTo(-fx, 12), rz: expect.closeTo(-fz, 12) }]);
    expect(Math.abs(s.reactions[0]!.my), 'the moment at the root: the couple and the force at 2 m').toBeCloseTo(Math.abs(my + length * fz), 12);
    expect(((await modelStore.solveAsync(false, plane)) as PlaneSolved).reactions).toEqual(s.reactions);
    expect(() => modelStore.buildSolverInput(false, plane)).not.toThrow();
    expect(modelStore.snapshot().loads, 'the load stays as it was entered').toEqual(before);
  });

  it('a load written with its older field names acts the same', () => {
    const { root, tip } = planarCantilever(plane);
    const load = modelStore.addNodalLoad(tip, 0, 0, 0);
    const saved = structuredClone(modelStore.snapshot());
    const older = { type: 'nodal', data: { id: load, nodeId: tip, fx: 0, fy: -5, mz: 4 } };
    modelStore.restore({ ...saved, loads: saved.loads.map((l) => (l.data.id === load ? older : l)) } as never);
    uiStore.analysisPlane2D = plane;
    const s = modelStore.solve(false, plane) as PlaneSolved;
    expect(s.reactions).toMatchObject([{ nodeId: root, rz: expect.closeTo(5, 12) }]);
    expect(Math.abs(s.reactions[0]!.my)).toBeCloseTo(6, 12);
  });
});

it('an older project that never said its plane: asked first, and then 9 kN and 14 kN·m in XZ as in XY', () => {
  const { tip, member } = planarCantilever('xy');
  modelStore.addNodalLoad(tip, 0, -5, 0);
  modelStore.addDistributedLoad(member, -2);
  const { drawPlane2D: _, ...older } = structuredClone(modelStore.snapshot());
  modelStore.clear();
  modelStore.restore(older as never);
  expect(uiStore.analysisPlane2D).toBeUndefined();
  expect(modelStore.solve(false)).toBe('Choose a drawing plane before analyzing this saved project.');

  for (const plane of ['xz', 'xy'] as const) {
    uiStore.drawPlane2D = plane;
    const s = modelStore.solve(false) as PlaneSolved;
    expect(s.reactions[0]!.rz, plane).toBeCloseTo(9, 12);
    expect(Math.abs(s.reactions[0]!.my), plane).toBeCloseTo(14, 12);
  }
});
