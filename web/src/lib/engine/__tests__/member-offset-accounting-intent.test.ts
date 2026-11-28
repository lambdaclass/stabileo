import { beforeAll, beforeEach, afterEach, expect, it, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { initSolver } from '../wasm-solver';
import { buildSolverInput3D } from '../solver-service';
import { SolveAccountingError } from '../plate-accounting';
import * as offsets from '../member-offsets';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

function model() {
  const base = modelStore.addNode(0, 1, 0);
  const a = modelStore.addNode(0, 1, 3);
  const b = modelStore.addNode(4, 1, 3);
  modelStore.addElement(base, a, 'frame');
  const member = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(base, 'fixed3d');
  const shift = { x: 0, y: 0.5, z: 0 };
  modelStore.updateElement(member, { offset: { frame: 'global', i: shift, j: shift } });
  modelStore.addDistributedLoad3D(member, 0, 0, -1, -1, undefined, undefined, 1, { frame: 'global' });
  return { data: modelStore.model, member, a };
}

it.skip.each([true, false])('known wrong result: #2670 account for the authored load arm despite missing wire expansion (plate cases %s)', plateCases => {
  const { data } = model();
  vi.spyOn(offsets, 'expandMemberOffsets').mockReturnValue(new Set());
  expect(() => buildSolverInput3D(data, false, false, { plateCases })).toThrow(SolveAccountingError);
});

it.skip('known wrong result: #2670 respect the intentional offset mode in both directions', () => {
  const { data, member, a } = model();
  const expanded = buildSolverInput3D(data);
  expect(expanded?.elements.get(member)?.nodeI).toBeDefined();
  expect(expanded!.elements.get(member)!.nodeI).not.toBe(a);
  for (const plateCases of [true, false]) {
    const original = buildSolverInput3D(data, false, false, { expandMemberOffsets: false, plateCases });
    expect(original?.elements.get(member)?.nodeI).toBe(a);
  }
});
