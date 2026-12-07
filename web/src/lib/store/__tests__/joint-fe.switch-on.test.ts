/**
 * A joint of the model handed to the engine's finite element analysis: a 4 m IPE cantilever from
 * the top of a 3 m column, loaded at its tip. The member forces the frame solve reports, placed
 * with the axes the solve used, must balance at the joint (no load acts on the node), and the root
 * moment is P·L by statics.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { profileToSectionFull, PROFILE_FAMILIES } from '../../data/steel-profiles';
import { publishCombinations3D } from '../active-results';
import { jointDesignStore } from '../joint-design.svelte';
import { defaultParams } from '../../connection/typology';
import { jointFeJson } from '../../connection/fe/kernel';
import { LIMIT_UP_TO, governingCase, jointFeSetup, jointFeStore } from '../joint-fe.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear(); jointFeStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

function cantileverOnColumn(tipLoad: number, factors: number[], solve = true) {
  const ipe = PROFILE_FAMILIES.IPE[10]!;
  const sid = modelStore.addSection({ name: ipe.name, profileFamily: ipe.family, ...profileToSectionFull(ipe) } as never);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3), tip = modelStore.addNode(4, 0, 3);
  const column = modelStore.addElement(base, top, 'frame'), beam = modelStore.addElement(top, tip, 'frame');
  for (const id of [column, beam]) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(base, 'fixed3d');
  const D = modelStore.model.loadCases[0]!.id;
  modelStore.addNodalLoad3D(tip, 0, 0, -tipLoad, 0, 0, 0, D);
  const combos = factors.map((f) => modelStore.addCombination(`${f}D`, [{ caseId: D, factor: f }]));
  if (solve) {
    const all = modelStore.solve3D(false, false, true);
    if (!all || typeof all === 'string') throw new Error(String(all));
    resultsStore.setResults3D(all);
    const solved = modelStore.solveCombinations3D(false, false, true);
    if (!solved || typeof solved === 'string') throw new Error(String(solved));
    publishCombinations3D(solved);
    resultsStore.activeView = 'single';
  }
  return { top, column, beam, combos };
}

const endPlate = (node: number) => jointDesignStore.set(node, { typology: { kind: 'endPlate', params: defaultParams('endPlate') } });

describe('the finite element analysis of a joint of the model', () => {
  it('says what is missing before it can analyse', () => {
    const { top, column, beam } = cantileverOnColumn(10, [1], false);
    expect(jointFeSetup(top, [column, beam])).toEqual({ blockedKey: 'jointFe.blocked.noTypology' });
    endPlate(top);
    expect(jointFeSetup(top, [column, beam])).toEqual({ blockedKey: 'jointFe.blocked.noResults' });
  });

  it('lays the joint out with one case per combination and the forces of the solve', () => {
    const { top, column, beam, combos } = cantileverOnColumn(10, [1, 1.5]);
    endPlate(top);
    const setup = jointFeSetup(top, [column, beam], 'fast');
    if (!('input' in setup)) throw new Error(setup.blockedKey);
    const { input } = setup;
    expect(input.members.map((m) => m.id).sort()).toEqual([`m${column}`, `m${beam}`].sort());
    expect(input.cases.map((c) => c.id)).toEqual(combos.map(String));
    expect(input.options?.meshFactor).toBe(1.6);
    const root = input.cases[1]!.forces.find((f) => f.member === `m${beam}`)!.forces;
    expect(Math.abs(root[2])).toBeCloseTo(15, 6);
    expect(Math.abs(root[4])).toBeCloseTo(60, 6);
    expect(input.plates?.map((p) => p.id)).toContain('endPlate');
  });

  it('analyses every combination, in balance at the joint, and names the one that governs', async () => {
    const { top, column, beam, combos } = cantileverOnColumn(5, [1, 1.5]);
    endPlate(top);
    const setup = jointFeSetup(top, [column, beam], 'fast');
    if (!('input' in setup)) throw new Error(setup.blockedKey);
    await jointFeStore.analyze(top, setup.input);
    const run = jointFeStore.runOf(top)!;
    expect(run.status, run.message).toBe('done');
    expect(run.key).toBe(jointFeJson(setup.input));
    expect(run.cases.map((c) => c?.id)).toEqual(combos.map(String));
    expect(run.geometry!.plates.some((p) => p.id === 'endPlate')).toBe(true);
    for (const c of run.cases) {
      expect(c!.analysis.loadFactor).toBe(1);
      expect(Math.hypot(...c!.unbalancedForce)).toBeLessThan(1e-6);
      expect(Math.hypot(...c!.unbalancedMoment)).toBeLessThan(1e-6);
      expect(c!.analysis.plates.length).toBeGreaterThan(6);
      expect(c!.analysis.bolts.length).toBeGreaterThan(3);
    }
    const [light, heavy] = run.cases as [NonNullable<(typeof run.cases)[0]>, NonNullable<(typeof run.cases)[0]>];
    expect(heavy.utilization).toBeGreaterThan(light.utilization);
    expect(governingCase(run.cases)!.id).toBe(heavy.id);
    const tension = (c: typeof heavy) => Math.max(...c.analysis.bolts.map((b) => b.tension));
    expect(tension(heavy)).toBeGreaterThan(tension(light));
  }, 240_000);

  it('looks for the joint\'s limit when asked, as a multiple of each combination\'s forces', async () => {
    const { top, column, beam } = cantileverOnColumn(5, [1, 1.5]);
    endPlate(top);
    expect((jointFeSetup(top, [column, beam], 'fast') as { input: { limitUpTo?: number } }).input.limitUpTo).toBeUndefined();
    const setup = jointFeSetup(top, [column, beam], 'fast', true);
    if (!('input' in setup)) throw new Error(setup.blockedKey);
    expect(setup.input.limitUpTo).toBe(LIMIT_UP_TO);
    await jointFeStore.analyze(top, setup.input);
    const [light, heavy] = jointFeStore.runOf(top)!.cases;
    expect(light!.limit!.factor).toBeGreaterThan(1);
    expect(light!.limit!.factor).toBeLessThanOrEqual(LIMIT_UP_TO);
    if (light!.limit!.reached && heavy!.limit!.reached) expect(light!.limit!.factor / heavy!.limit!.factor).toBeCloseTo(1.5, 0);
    else expect(heavy!.limit!.factor).toBeLessThanOrEqual(light!.limit!.factor);
  }, 300_000);

  it('stops on request and keeps what it had', async () => {
    const { top, column, beam } = cantileverOnColumn(5, [1, 1.5]);
    endPlate(top);
    const setup = jointFeSetup(top, [column, beam], 'fast');
    if (!('input' in setup)) throw new Error(setup.blockedKey);
    const pending = jointFeStore.analyze(top, setup.input);
    expect(jointFeStore.runOf(top)!.status).toBe('running');
    jointFeStore.stop(top);
    await pending;
    const run = jointFeStore.runOf(top)!;
    expect(run.status).toBe('stopped');
    expect(run.cases).toEqual([null, null]);
  });

  it('reports an input the engine refuses', async () => {
    const { top, column, beam } = cantileverOnColumn(5, [1]);
    endPlate(top);
    const setup = jointFeSetup(top, [column, beam]);
    if (!('input' in setup)) throw new Error(setup.blockedKey);
    await jointFeStore.analyze(top, { ...setup.input, options: { meshFactor: 9 } });
    const run = jointFeStore.runOf(top)!;
    expect(run.status).toBe('failed');
    expect(run.message).toMatch(/mesh factor/);
  });
});
