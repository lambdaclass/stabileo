/**
 * Every joint of the simple shed example, a portal of I columns with a roof truss of angles,
 * purlins and bracing, taken as a study and analysed under its first combination: each is laid
 * out and analysed, or refused with a reason the reader is told, and no analysis breaks.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { jointStudies, modelJoints } from '../joint-studies.svelte';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { PRO_EXAMPLES } from '../../data/pro-examples';

beforeAll(async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (solved && typeof solved !== 'string') publishCombinations3D(solved);
  resultsStore.activeView = 'single';
}, 300_000);

describe('the joints of the simple shed', () => {
  it('are laid out and analysed, or refused with a reason', () => {
    const ids = jointStudies.addFromModel(modelJoints(), (n) => `N${n}`);
    expect(ids).toHaveLength(80);
    const outcomes = new Map<string, number>();
    for (const id of ids) {
      const built = jointStudies.build(id)!;
      let key: string;
      if ('input' in built) {
        const result = analyzeJointFe({ ...built.input, cases: built.input.cases.slice(0, 1), options: { meshFactor: 1.6 }, limitUpTo: undefined });
        key = `analysed ${result.cases[0]!.analysis.stop === 'completed' ? 'whole' : 'in part'}`;
      } else {
        key = built.blockedKey === 'jointFe.failed' ? `engine ${/(Hole|Bolt|inverted|meshed|Weld)/.exec(built.message ?? '')?.[1] ?? built.message}` : built.blockedKey;
      }
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
    }
    expect(outcomes.get('analysed whole') ?? 0).toBeGreaterThanOrEqual(40);
    for (const key of outcomes.keys()) expect(key).toMatch(/^(analysed (whole|in part)|jointFe\.unsupported\.\w+|engine (Hole|Bolt|inverted|meshed))$/);
  }, 900_000);
});
