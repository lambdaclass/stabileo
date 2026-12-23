/**
 * Every joint of a rolled steel shed, portals of I columns with a roof truss of angles,
 * channel purlins and bracing, taken as a study: each is laid out and assembled by the engine, or refused
 * with a reason the reader is told. The joints of the first frame, which the others repeat, are
 * analysed under their first combination and no analysis breaks.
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
import { deserializeProjectOrThrow } from '../file';
import shed from '../../../__tests__/fixtures/rolled-shed.json';

beforeAll(async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  expect(deserializeProjectOrThrow(JSON.stringify(shed))).toBe(true);
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (solved && typeof solved !== 'string') publishCombinations3D(solved);
  resultsStore.activeView = 'single';
}, 300_000);

describe('the joints of the rolled shed', () => {
  it('are laid out and analysed, or refused with a reason', () => {
    const ids = jointStudies.addFromModel(modelJoints(), (n) => `N${n}`);
    expect(ids).toHaveLength(80);
    const outcomes = new Map<string, number>();
    const failed: string[] = [];
    for (const id of ids) {
      const built = jointStudies.build(id)!;
      let key: string;
      if ('input' in built && jointStudies.get(id)!.source!.nodeId > 20) key = 'built';
      else if ('input' in built) {
        try {
          const result = analyzeJointFe({ ...built.input, cases: built.input.cases.slice(0, 1), options: { ...built.input.options, meshFactor: 2.5 }, limitUpTo: undefined });
          key = `analysed ${result.cases[0]!.analysis.stop === 'completed' ? 'whole' : 'in part'}`;
        } catch (e) {
          key = 'analysis failed';
          failed.push(`N${jointStudies.get(id)!.source!.nodeId}: ${e instanceof Error ? e.message : String(e)}`);
        }
      } else {
        key = built.blockedKey === 'jointFe.failed' ? `engine ${/(Hole|Bolt|inverted|meshed|Weld)/.exec(built.message ?? '')?.[1] ?? built.message}` : built.blockedKey;
      }
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
    }
    const built = (outcomes.get('built') ?? 0) + (outcomes.get('analysed whole') ?? 0) + (outcomes.get('analysed in part') ?? 0) + failed.length;
    expect(built, JSON.stringify([...outcomes])).toBe(80);
    expect(failed, failed.join('\n')).toEqual([]);
    expect(outcomes.get('analysed whole') ?? 0, JSON.stringify([...outcomes])).toBeGreaterThanOrEqual(10);
    for (const key of outcomes.keys()) expect(key).toMatch(/^(built|analysed (whole|in part)|jointFe\.unsupported\.\w+|engine (Hole|Bolt|inverted|meshed))$/);
  }, 900_000);
});
