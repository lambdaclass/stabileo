import { beforeAll, beforeEach, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { planModalResult } from '../seismic-modes';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

it('a dead load in a case of its own weighs in the modes as in the first one; a pattern of the live load does not', () => {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(5, 0, 3), d = modelStore.addNode(5, 0, 0);
  modelStore.addElement(a, b, 'frame'); const beam = modelStore.addElement(b, c, 'frame'); modelStore.addElement(c, d, 'frame');
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'fixed3d');
  const periods = (...loads: object[]) => {
    const r = planModalResult({ distributed: loads.map((l) => ({ elementId: beam, q: -20, ...l })), surface: [] } as never, 0.3) as { result: { modes: { period: number }[] } };
    return r.result.modes.map((m) => m.period);
  };
  const dead = periods({ caseType: 'D' });
  expect(dead[0]).toBeGreaterThan(0);
  expect(periods({ caseType: 'D', caseIndex: 3 })).toEqual(dead);
  expect(periods({ caseType: 'D' }, { caseType: 'L', caseIndex: 4 })).toEqual(dead);
  expect(periods({ caseType: 'D' }, { caseType: 'L' })[0]).toBeGreaterThan(dead[0]!);
});
