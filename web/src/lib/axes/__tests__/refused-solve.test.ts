/** What a refused analysis says did not add up is named and signed along the axes chosen. */
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { buildSolverInput3D } from '../../engine/solver-service';
import * as offsets from '../../engine/member-offsets';
import { axesStore } from '../axes.svelte';
import { allChoices, makeFrame, pseudoToUser, toUser } from '../frame';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); axesStore.reset(); });
afterEach(() => { vi.restoreAllMocks(); axesStore.reset(); modelStore.clear(); });

it('in all 48', () => {
  const base = modelStore.addNode(0, 1, 0), a = modelStore.addNode(0, 1, 3), b = modelStore.addNode(4, 1, 3);
  modelStore.addElement(base, a, 'frame');
  const member = modelStore.addElement(a, b, 'frame'), shift = { x: 0, y: 0.5, z: 0 };
  modelStore.addSupport(base, 'fixed3d');
  modelStore.updateElement(member, { offset: { frame: 'global', i: shift, j: shift } });
  modelStore.addDistributedLoad3D(member, 0, 0, -1, -1, undefined, undefined, 1, { frame: 'global' });
  vi.spyOn(offsets, 'expandMemberOffsets').mockReturnValue(new Set());
  const said = () => {
    try { buildSolverInput3D(modelStore.model, false, false, { plateCases: true }); } catch (e) { return /, ([^,]*?(F|M)([xyz]))\. \D*?([−-]?[\d.e-]+), \D*?([−-]?[\d.e-]+)\.$/.exec((e as Error).message)!; }
    throw new Error('not refused');
  };
  const [, , kind, letter, entered, assembled] = said(), axis = 'xyz'.indexOf(letter!);
  expect(Number(entered)).not.toBe(Number(assembled));
  const at = (v: number) => [0, 1, 2].map((i) => (i === axis ? v : 0)) as [number, number, number];
  for (const choice of allChoices()) {
    axesStore.choice = choice;
    const f = makeFrame(choice), turned = (v: number) => (kind === 'M' ? pseudoToUser : toUser)(f, at(v)), now = said();
    const k = turned(1).findIndex((v) => v !== 0);
    expect(`${now[2]}${now[3]}`).toBe(`${kind}${'xyz'[k]}`);
    expect([Number(now[4]), Number(now[5])].map((v) => v + 0)).toEqual([turned(Number(entered))[k]! + 0, turned(Number(assembled))[k]! + 0]);
  }
});
