import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store';
import { initSolver } from '../wasm-solver';
import { onCaseSolved } from '../solver-pool';
import { onSolveStep } from '../solve-steps';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); historyStore.clear(); });
afterEach(() => { onCaseSolved(null); onSolveStep(null); });

/** A braced bay with tension-only diagonals, three cases (one empty) and combinations, one of them of the empty case alone. */
function bay() {
  const n1 = modelStore.addNode(0, 0, 0), n2 = modelStore.addNode(4, 0, 0);
  const n3 = modelStore.addNode(0, 0, 3), n4 = modelStore.addNode(4, 0, 3);
  for (const [a, b] of [[n1, n3], [n2, n4], [n3, n4]]) modelStore.addElement(a!, b!, 'frame');
  for (const id of [modelStore.addElement(n1, n4, 'frame'), modelStore.addElement(n2, n3, 'frame')]) modelStore.updateElement(id, { behaviour: 'tensionOnly' } as never);
  for (const n of [n1, n2]) modelStore.addSupport(n, 'fixed3d');
  const a = modelStore.model.loadCases[0]!.id;
  const b = modelStore.addLoadCase('W', 'W');
  const empty = modelStore.addLoadCase('E', 'E');
  modelStore.addNodalLoad3D(n3, 0, 0, -10, 0, 0, 0, a);
  modelStore.addNodalLoad3D(n3, 10, 0, 0, 0, 0, 0, b);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('1', [{ caseId: a, factor: 1.2 }]);
  modelStore.addCombination('2', [{ caseId: a, factor: 1 }, { caseId: b, factor: 1 }]);
  modelStore.addCombination('3', [{ caseId: a, factor: 1 }, { caseId: b, factor: -1 }]);
  modelStore.addCombination('only the empty case', [{ caseId: empty, factor: 1 }]);
}

describe('a nonlinear solve says how far it is', () => {
  it('counts the cases it solves, then the combinations it solves whole, never past their totals and ending at them', async () => {
    bay();
    const cases: Array<[number, number]> = [], combos: Array<[number, number]> = [];
    onCaseSolved((d, t) => cases.push([d, t]));
    onSolveStep((step, d, t) => { if (step === 'combineEach') combos.push([d, t]); });
    const r = await modelStore.solveCombinations3DParallel(false, false, true);
    expect(typeof r === 'object' && r !== null).toBe(true);
    // Two cases carry loads; the empty one is not solved.
    expect(cases.at(-1)).toEqual([2, 2]);
    expect(cases.every(([d, t]) => d <= t && t === 2)).toBe(true);
    // Three combinations are solved whole; the one of the empty case alone is not.
    expect(combos.at(-1)).toEqual([3, 3]);
    expect(combos.every(([d, t]) => d <= t && t === 3)).toBe(true);
    expect(combos.map(([d]) => d)).toEqual([...combos.map(([d]) => d)].sort((x, y) => x - y));
  });
});
