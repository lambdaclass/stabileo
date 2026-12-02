import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { deflectionChecks } from '../serviceability';
import { serviceSets, serviceDeflections } from '../service-deflection';
import { readServiceGroups as readServiceGroupsForTest } from '../rc-sheets-service';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const DEAD = 1, LIVE = 2;
const SPAN = 6, E_KPA = 23500e3, IY = 0.0054;
const PROPPED = (39 + 55 * Math.sqrt(33)) / 65536;
const handDelta = (q: number) => PROPPED * q * SPAN ** 4 / (E_KPA * IY);

interface Opts { dead?: number; live?: number; rho?: number; mode?: 'pro' | '3d'; selfWeight?: boolean }
function beam(n: number, extra: (e: number) => void, o: Opts = {}): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = o.mode ?? 'pro';
  uiStore.includeSelfWeight = !!o.selfWeight;
  stateSuiteCovers();
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: o.rho ?? 0, fy: 25, fc: 25 });
  const sec = modelStore.addSection({ name: '30×60', a: 0.18, iy: IY, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(SPAN, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  if (o.dead !== 0) modelStore.addDistributedLoad3D(e, 0, 0, -(o.dead ?? 15), -(o.dead ?? 15), undefined, undefined, DEAD);
  if (o.live !== 0) modelStore.addDistributedLoad3D(e, 0, 0, -(o.live ?? 10), -(o.live ?? 10), undefined, undefined, LIVE);
  extra(e);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(!!o.selfWeight, false, (o.mode ?? 'pro') === 'pro');
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const chord = (e: number, results: AnalysisResults3D) => serviceDeflections([e], [{ id: 0, name: '', results }]).get(e)!.max;

function referenceIn(el: number, q: number, type: string, factor = 1, alsoTake: number[] = []): { ref: number; comp: number } {
  const ref = modelStore.addLoadCase(`${type} ref`, type);
  modelStore.addDistributedLoad3D(el, 0, 0, -q, -q, undefined, undefined, ref);
  modelStore.updateLoadCaseFields(ref, { reference: true });
  const comp = modelStore.addLoadCase(`${type} comp`, type);
  modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor }, ...alsoTake.map((caseId) => ({ caseId, factor: 1 }))] });
  return { ref, comp };
}

describe('#2670 a load carried only through a composite is in every service sum, once', () => {
  it('D = 15, L = 10, reference L = 4 in a composite: the gravity set is δ(D + L + Comp), not max(δ(D + L), δ(Comp))', () => {
    const e = beam(300, (el) => { referenceIn(el, 4, 'L'); });
    const svc = serviceSets();
    expect(svc.basis).toBe('gravity');
    const gravity = svc.sets.find((s) => s.name.includes('+'))!;
    expect(gravity.name).toBe(`${modelStore.loadCases.find((c) => c.id === DEAD)!.name} + ${modelStore.loadCases.find((c) => c.id === LIVE)!.name} + L comp`);
    const dead = chord(e, resultsStore.perCase3D.get(DEAD)!);
    expect(dead).toBeCloseTo(handDelta(15), 4);
    expect(chord(e, gravity.results) / dead).toBeCloseTo(29 / 15, 9);
    expect(chord(e, gravity.results)).toBeCloseTo(handDelta(29), 4);
    expect(deflectionChecks().rows.get(e)!.deflection.max).toBeCloseTo(handDelta(29), 4);
  });

  it('ℓ/360: the immediate live deflection takes the composite live load, δ(D + L + Comp) − δ(D) = δ(14 kN/m)', () => {
    const e = beam(360, (el) => { referenceIn(el, 4, 'L'); });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('immediateLive');
    expect(row.cracked).toBeUndefined();
    const dead = chord(e, resultsStore.perCase3D.get(DEAD)!);
    expect(row.check.deltaTotal / dead).toBeCloseTo(14 / 15, 9);
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(14), 4);
  });

  it('dead load only through a composite, ℓ/240: λΔ·δ(all) + δ(all) − δ(D) with D = 15 kN/m, not the zero baseline', () => {
    const e = beam(240, (el) => { referenceIn(el, 15, 'D'); }, { dead: 0 });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    expect(row.cracked).toBeUndefined();
    const comp = modelStore.loadCases.find((c) => c.name === 'D comp')!.id;
    const dead = chord(e, resultsStore.perCase3D.get(comp)!);
    expect(dead).toBeCloseTo(handDelta(15), 4);
    expect(row.check.deltaTotal / dead).toBeCloseTo((2 * 25 + 10) / 15, 9);
  });

  it('the sheets\' service groups take the composite: live group = δ(L + Comp)', () => {
    const e = beam(300, (el) => { referenceIn(el, 4, 'L'); });
    const { sets, refusal } = readServiceGroupsForTest();
    expect(refusal).toBeUndefined();
    expect(sets!.names.live).toBe(`${modelStore.loadCases.find((c) => c.id === LIVE)!.name} + L comp`);
    expect(chord(e, sets!.results.live!)).toBeCloseTo(handDelta(14), 4);
    expect(chord(e, sets!.results.dead!)).toBeCloseTo(handDelta(15), 4);
  });

  it('a reference case in a composite at another factor refuses, naming it, in the check and the sheets', () => {
    const e = beam(300, (el) => { referenceIn(el, 4, 'L', 1.6); });
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'composite', cases: ['L ref'] });
    expect(readServiceGroupsForTest()).toEqual({ sets: null, refusal: { cases: ['L ref'], composite: true } });
  });

  it('a composite that also takes an ordinary solved case refuses: adding it would count that case twice', () => {
    const e = beam(300, (el) => { referenceIn(el, 4, 'L', 1, [LIVE]); });
    expect(deflectionChecks().unverified.get(e)).toEqual({ kind: 'composite', cases: ['L ref'] });
  });

  it('a reference case taken by two composites refuses', () => {
    const e = beam(300, (el) => {
      const { ref } = referenceIn(el, 4, 'L');
      const twice = modelStore.addLoadCase('L comp 2', 'L');
      modelStore.updateLoadCaseFields(twice, { includes: [{ caseId: ref, factor: 1 }] });
    });
    expect(deflectionChecks().unverified.get(e)).toEqual({ kind: 'composite', cases: ['L ref'] });
  });

  it('a composite of dead and live reference cases is read for D + L but refuses the dead-only sum ℓ/240 needs', () => {
    const e = beam(360, (el) => {
      const d = modelStore.addLoadCase('D ref', 'D');
      modelStore.addDistributedLoad3D(el, 0, 0, -6, -6, undefined, undefined, d);
      modelStore.updateLoadCaseFields(d, { reference: true });
      const l = modelStore.addLoadCase('L ref', 'L');
      modelStore.addDistributedLoad3D(el, 0, 0, -4, -4, undefined, undefined, l);
      modelStore.updateLoadCaseFields(l, { reference: true });
      const c = modelStore.addLoadCase('D+L comp', 'D');
      modelStore.updateLoadCaseFields(c, { includes: [{ caseId: d, factor: 1 }, { caseId: l, factor: 1 }] });
    });
    expect(serviceSets().basis).toBe('gravity');
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'composite', cases: ['D ref'] });
  });

  it('negative: a reference case no composite takes is in no solve, and the check reads δ(D + L) as before', () => {
    const e = beam(360, (el) => {
      const ref = modelStore.addLoadCase('L ref', 'L');
      modelStore.addDistributedLoad3D(el, 0, 0, -4, -4, undefined, undefined, ref);
      modelStore.updateLoadCaseFields(ref, { reference: true });
    });
    const row = deflectionChecks().rows.get(e)!;
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(10), 4);
  });
});

describe('#2670 the zero dead baseline only where no dead load acts', () => {
  it('Basic mode with self-weight in the dead case and no dead loads: ℓ/240 reads the self-weight as D', () => {
    const e = beam(240, () => {}, { dead: 0, rho: 25, mode: '3d', selfWeight: true });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    const dead = chord(e, resultsStore.perCase3D.get(DEAD)!);
    const live = chord(e, resultsStore.perCase3D.get(LIVE)!);
    expect(dead).toBeGreaterThan(0.1 * live);
    expect(row.check.deltaTotal).toBeCloseTo(2 * (dead + live) + live, 9);
  });

  it('a loaded dead case with Solve unticked and no combination taking it refuses, naming it', () => {
    const e = beam(360, () => { modelStore.updateLoadCaseFields(DEAD, { solve: false }); });
    const combos = modelStore.combinations.map((c) => ({ ...c, factors: c.factors.filter((f) => f.caseId !== DEAD) }));
    vi.spyOn(modelStore, 'combinations', 'get').mockImplementation(() => combos);
    const name = modelStore.loadCases.find((c) => c.id === DEAD)!.name;
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: [name] });
  });

  it('a live sum that gives no deflection for the member refuses ℓ/360 instead of reading zero demand', () => {
    const e = beam(360, () => {});
    const real = wasmSolver.combineResults3D;
    vi.spyOn(wasmSolver, 'combineResults3D').mockImplementation((factors, perCase, plates) => {
      const r = real(factors, perCase, plates) as AnalysisResults3D | null;
      return (r && factors.some((f) => f.caseId === LIVE) ? { ...r, elementForces: r.elementForces.filter((f) => f.elementId !== e) } : r) as never;
    });
    const names = [DEAD, LIVE].map((id) => modelStore.loadCases.find((c) => c.id === id)!.name);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unread', cases: names });
  });
});

describe('#2670 the immediate deflection due to a load is the peak of the pointwise difference', () => {
  it('uniform dead load and a triangular live load peaking at different points: ℓ/360 reads max δ(L)(x), not max δ(D + L) − max δ(D)', () => {
    const e = beam(360, (el) => { modelStore.addDistributedLoad3D(el, 0, 0, 0, -30, undefined, undefined, LIVE); }, { live: 0 });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('immediateLive');
    expect(row.cracked).toBeUndefined();
    const pc = resultsStore.perCase3D as Map<number, AnalysisResults3D>;
    const live = chord(e, pc.get(LIVE)!);
    const dl = wasmSolver.combineResults3D([{ caseId: DEAD, factor: 1 }, { caseId: LIVE, factor: 1 }], pc, modelStore.plates) as AnalysisResults3D;
    const peaks = chord(e, dl) - chord(e, pc.get(DEAD)!);
    expect(live - peaks).toBeGreaterThan(1e-4 * live);
    expect(row.check.deltaTotal).toBeCloseTo(live, 12);
  });
});
