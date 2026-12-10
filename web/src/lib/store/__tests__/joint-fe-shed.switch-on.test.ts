/**
 * The shipped industrial shed through the finite element joint analysis: a lattice structure of
 * double-angle chords, single-angle diagonals, channel purlins, round ties and box columns, with
 * up to eleven members at a node. Every steel joint either assembles into a model the layout meant
 * or is refused with its reason; none reaches the engine as something it cannot assemble.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { jointDesignStore } from '../joint-design.svelte';
import { proposeAllJoints, steelJoints } from '../joint-typology';
import { jointFeSetup } from '../joint-fe.svelte';
import { analyzeJointFe } from '../../connection/fe/kernel';

beforeAll(async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  await modelStore.loadExample('3d-nave-industrial');
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (solved && typeof solved !== 'string') publishCombinations3D(solved);
  resultsStore.activeView = 'single';
  proposeAllJoints();
}, 300_000);

describe('the joints of the industrial shed', () => {
  it('assemble as the layout meant or are refused with a reason', () => {
    const outcomes = new Map<string, number>();
    for (const j of steelJoints()) {
      const kind = jointDesignStore.choicesFor(j.nodeId).typology?.kind ?? 'none';
      const setup = jointFeSetup(j.nodeId, j.elementIds, 'fast');
      const key = 'input' in setup ? `${kind}: laid out` : `${kind}: ${setup.blockedKey}`;
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
    }
    const total = [...outcomes.values()].reduce((a, b) => a + b, 0);
    expect(total).toBe(226);
    expect([...outcomes.keys()].filter((k) => k.includes('jointFe.failed'))).toEqual([]);
    expect(outcomes.get('endPlate: laid out')).toBe(24);
    expect(outcomes.get('basePinned: laid out')).toBe(22);
    expect(outcomes.get('gusset: laid out') ?? 0).toBeGreaterThanOrEqual(60);
    for (const key of outcomes.keys()) expect(key).toMatch(/: (laid out|jointFe\.unsupported\.(section|support|loose|crowded|skew|mainShape|webClearance|boltEdge))$/);
  }, 300_000);

  it('carry their forces: a purlin on a box column, a base under an angle and a brace on a gusset', () => {
    for (const node of [193, 1, 138]) {
      const j = steelJoints().find((x) => x.nodeId === node)!;
      const setup = jointFeSetup(node, j.elementIds, 'fast');
      if (!('input' in setup)) throw new Error(`${node}: ${setup.blockedKey}`);
      const c = analyzeJointFe({ ...setup.input, cases: setup.input.cases.slice(0, 1) }).cases[0]!;
      expect(c.analysis.stop, `${node}: ${c.analysis.failure}`).toBe('completed');
      expect(c.passes, `${node}: η ${c.utilization}`).toBe(true);
      expect(c.checks.length).toBeGreaterThan(3);
    }
  }, 300_000);
});
