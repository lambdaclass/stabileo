/** The steel design reads the stability analysis of NBR 8800 while it is fresh, and only under that code. */
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../index';
import { directAnalysis } from '../direct-analysis.svelte';
import { regulationsStore } from '../regulations.svelte';
import { steelDemandBasis } from '../steel-demand-basis';
import { stationDemandBasis } from '../active-results';
import { initSolver } from '../../engine/wasm-solver';

const useSteel = (id: string) => { regulationsStore.requestChange('steel', id); regulationsStore.applyPending('designRegulation'); };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); directAnalysis.reset(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; useSteel('nbr8800-2024'); });

function solved() {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 4);
  modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addNodalLoad3D(b, 1, 1, -30, 0, 0, 0);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const id = modelStore.addCombination('D', [{ caseId: 1, factor: 1 }]);
  const r = modelStore.solveCombinations3D(false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return id;
}
const moment = (b: ReturnType<typeof steelDemandBasis>, id: number) => { const f = b.perCombo.get(id)!.elementForces[0]!; return Math.hypot(f.myStart, f.mzStart); };

it('second-order moments reach the design, and an edit or another code takes them back', async () => {
  const id = solved();
  const linear = moment(stationDemandBasis(), id);
  expect(moment(steelDemandBasis(), id)).toBe(linear);
  directAnalysis.settings.method = 'nbr8800';
  await directAnalysis.run();
  expect(directAnalysis.result!.sway).toBeDefined();
  expect(moment(steelDemandBasis(), id)).toBeGreaterThan(linear * 1.05);
  expect(moment(stationDemandBasis(), id)).toBe(linear);
  useSteel('aisc360-22');
  expect(moment(steelDemandBasis(), id)).toBe(linear);
  useSteel('nbr8800-2024');
  expect(moment(steelDemandBasis(), id)).toBeGreaterThan(linear * 1.05);
  uiStore.includeSelfWeight = true;
  expect(moment(steelDemandBasis(), id)).toBe(linear);
});

it('the direct analysis run by its own button does not keep the method of NBR 8800', async () => {
  solved();
  directAnalysis.settings.method = 'nbr8800';
  await directAnalysis.run();
  expect(directAnalysis.result!.sway).toBeDefined();
  useSteel('aisc360-22');
  await directAnalysis.runDirectMethod();
  expect(directAnalysis.settings.method).toBeUndefined();
  expect(directAnalysis.result!.sway).toBeUndefined();
});
