import { describe, it, expect, beforeAll } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { jointStudies, modelJoints } from '../joint-studies.svelte';
import { isWhole } from '../../joint-study/verification';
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

describe('the joints of the gallery shed, whose purlins and girts are lipped channels', () => {
  it('are laid out, and each one a lipped channel reaches is told as not whole', () => {
    const joints = modelJoints();
    const ids = jointStudies.addFromModel(joints, (n) => `N${n}`);
    expect(ids).toHaveLength(96);
    const lipped = new Set([...modelStore.sections.values()].filter((s) => s.shape === 'C').map((s) => s.id));
    const reached = new Set([...modelStore.elements.values()].filter((e) => lipped.has(e.sectionId)).flatMap((e) => [e.nodeI, e.nodeJ]));
    expect(reached.size).toBeGreaterThan(40);
    for (const id of ids) {
      const study = jointStudies.get(id)!;
      const built = jointStudies.build(id)!;
      expect('input' in built, `N${study.source!.nodeId}: ${JSON.stringify(built).slice(0, 200)}`).toBe(true);
      expect(isWhole(study), `N${study.source!.nodeId}`).toBe(!reached.has(study.source!.nodeId));
    }
  }, 300_000);
});
