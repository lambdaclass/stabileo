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

  it('a reference case taken by two solved composites at the same factor is read once, as with one composite', () => {
    const once = beam(300, (el) => { referenceIn(el, 4, 'L'); });
    const single = deflectionChecks().rows.get(once)!.check.deltaTotal;
    const e = beam(300, (el) => {
      const { ref } = referenceIn(el, 4, 'L');
      const twice = modelStore.addLoadCase('L comp 2', 'L');
      modelStore.updateLoadCaseFields(twice, { includes: [{ caseId: ref, factor: 1 }] });
    });
    const run = deflectionChecks();
    expect(run.unverified.get(e)).toBeUndefined();
    expect(run.rows.get(e)!.check.deltaTotal).toBe(single);
  });

  it.each([360, 240])('a composite of dead and live reference cases is read for D + L but refuses the dead-only sum both readings need, ℓ/%i', (n) => {
    const e = beam(n, (el) => {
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

const combine = (factors: Array<{ caseId: number; factor: number }>) =>
  wasmSolver.combineResults3D(factors, resultsStore.perCase3D as Map<number, AnalysisResults3D>, modelStore.plates) as AnalysisResults3D;
const caseId = (name: string) => modelStore.loadCases.find((c) => c.name === name)!.id;

function liveReferenceInCombination(el: number) {
  const ref = modelStore.addLoadCase('L2 ref', 'L');
  modelStore.addDistributedLoad3D(el, 0, 0, -4, -4, undefined, undefined, ref);
  modelStore.updateLoadCaseFields(ref, { reference: true });
  modelStore.addCombination('1.2D + 1.6L + 1.6L2', [{ caseId: DEAD, factor: 1.2 }, { caseId: LIVE, factor: 1.6 }, { caseId: ref, factor: 1.6 }]);
}

describe('#2670 round 128: every load a solve applies is in the service sums once', () => {
  it('a reference case a combination takes directly, in no composite, has no listed result: every service sum refuses naming it instead of leaving its 4 kN/m out', () => {
    const e = beam(300, liveReferenceInCombination);
    expect(resultsStore.perCase3D.has(caseId('L2 ref'))).toBe(false);
    const svc = serviceSets();
    expect(svc.basis).toBe('refused');
    expect(svc.refusal).toEqual({ kind: 'unsolved', cases: ['L2 ref'] });
    expect(deflectionChecks().rows.has(e)).toBe(false);
    const e2 = beam(360, liveReferenceInCombination);
    const run = deflectionChecks();
    expect(run.rows.has(e2)).toBe(false);
    expect(run.unverified.get(e2)).toEqual({ kind: 'unsolved', cases: ['L2 ref'] });
    expect(readServiceGroupsForTest()).toEqual({ sets: null, refusal: { cases: ['L2 ref'] } });
  });

  it('negative: the same reference case unticked as reference is listed and summed: gravity δ(29), ℓ/360 δ(14)', () => {
    const e = beam(360, (el) => { liveReferenceInCombination(el); modelStore.updateLoadCaseFields(caseId('L2 ref'), { reference: false }); });
    const row = deflectionChecks().rows.get(e)!;
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(14), 4);
    const e2 = beam(300, (el) => { liveReferenceInCombination(el); modelStore.updateLoadCaseFields(caseId('L2 ref'), { reference: false }); });
    const gravity = serviceSets().sets.find((s) => s.name.includes('+'))!;
    expect(chord(e2, gravity.results)).toBeCloseTo(handDelta(29), 4);
  });

  function unloadedDeadAndLoadedLive(el: number) {
    const d = modelStore.addLoadCase('D ref', 'D');
    modelStore.updateLoadCaseFields(d, { reference: true });
    const l = modelStore.addLoadCase('L ref', 'L');
    modelStore.addDistributedLoad3D(el, 0, 0, -4, -4, undefined, undefined, l);
    modelStore.updateLoadCaseFields(l, { reference: true });
    const c = modelStore.addLoadCase('D+L comp', 'L');
    modelStore.updateLoadCaseFields(c, { includes: [{ caseId: d, factor: 1 }, { caseId: l, factor: 1 }] });
  }

  it('an unloaded dead and a loaded live reference in one composite: ℓ/360 reads δ(4 kN/m), not a null immediate deflection', () => {
    const e = beam(360, unloadedDeadAndLoadedLive, { live: 0 });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('immediateLive');
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(4), 4);
    expect(row.check.steps.some((x) => x.includes('nula'))).toBe(false);
  });

  it('the same composite at ℓ/240: (1 + λΔ)·δ(19) − δ(15) with λΔ = 2', () => {
    const e = beam(240, unloadedDeadAndLoadedLive, { live: 0 });
    const row = deflectionChecks().rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    expect(row.cracked).toBeUndefined();
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(3 * 19 - 15), 4);
  });

  it('ℓ/240 combines the fields pointwise: dead and live triangles peaking at opposite ends read max (2D + 3L)(x), not 3·max δ(all) − max δ(D)', () => {
    const e = beam(240, (el) => {
      modelStore.addDistributedLoad3D(el, 0, 0, 0, -30, undefined, undefined, DEAD);
      modelStore.addDistributedLoad3D(el, 0, 0, -30, 0, undefined, undefined, LIVE);
    }, { dead: 0, live: 0 });
    const row = deflectionChecks().rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    expect(row.cracked).toBeUndefined();
    const pointwise = chord(e, combine([{ caseId: DEAD, factor: 2 }, { caseId: LIVE, factor: 3 }]));
    const peaks = 3 * chord(e, combine([{ caseId: DEAD, factor: 1 }, { caseId: LIVE, factor: 1 }])) - chord(e, resultsStore.perCase3D.get(DEAD)!);
    expect(Math.abs(pointwise - peaks)).toBeGreaterThan(1e-4 * pointwise);
    expect(row.check.deltaTotal).toBeCloseTo(pointwise, 12);
  });

  it('ℓ/240 with an uplift live load opposing the dead load: max (2D + 3L)(x)', () => {
    const e = beam(240, (el) => {
      modelStore.addDistributedLoad3D(el, 0, 0, 20, 0, undefined, undefined, LIVE);
    }, { live: 0 });
    const row = deflectionChecks().rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    const pointwise = chord(e, combine([{ caseId: DEAD, factor: 2 }, { caseId: LIVE, factor: 3 }]));
    const peaks = 3 * chord(e, combine([{ caseId: DEAD, factor: 1 }, { caseId: LIVE, factor: 1 }])) - chord(e, resultsStore.perCase3D.get(DEAD)!);
    expect(Math.abs(pointwise - peaks)).toBeGreaterThan(1e-4 * pointwise);
    expect(row.check.deltaTotal).toBeCloseTo(pointwise, 12);
  });

  it('a composite of dead cases with Solve unticked counts like reference cases: ℓ/240 = 3·δ(35) − δ(25)', () => {
    const e = beam(240, (el) => {
      const parts = [['D1', 6], ['D2', 4]].map(([name, q]) => {
        const id = modelStore.addLoadCase(name as string, 'D');
        modelStore.addDistributedLoad3D(el, 0, 0, -(q as number), -(q as number), undefined, undefined, id);
        modelStore.updateLoadCaseFields(id, { solve: false });
        return id;
      });
      const total = modelStore.addLoadCase('D total', 'D');
      modelStore.updateLoadCaseFields(total, { includes: parts.map((id) => ({ caseId: id, factor: 1 })) });
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeCloseTo(handDelta(3 * 35 - 25), 4);
  });

  it('an unsolved composite that carries a reference load refuses, naming the composite', () => {
    const e = beam(360, (el) => {
      const { comp } = referenceIn(el, 4, 'L');
      modelStore.updateLoadCaseFields(comp, { solve: false });
    });
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['L comp'] });
  });

  it('a zero-factor inclusion is skipped before the purity check: ℓ/360 = δ(14)', () => {
    const e = beam(360, (el) => {
      const { comp, ref } = referenceIn(el, 4, 'L');
      modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 1 }, { caseId: DEAD, factor: 0 }] });
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeCloseTo(handDelta(14), 4);
  });

  it('PRO with no stated self-weight rule: the dead case carries the self-weight as the solver applies it, ℓ/240 = 2·(δD + δL) + δL', () => {
    const e = beam(240, () => {}, { dead: 0, rho: 25, selfWeight: true });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const dead = chord(e, resultsStore.perCase3D.get(DEAD)!);
    const live = chord(e, resultsStore.perCase3D.get(LIVE)!);
    expect(dead).toBeGreaterThan(0.1 * live);
    expect(run.rows.get(e)!.check.deltaTotal).toBeCloseTo(2 * (dead + live) + live, 9);
  });
});

describe('#2670 round 130: each loaded reference counts once in the composite that carries it', () => {
  it('a composite taking the same loaded reference twice at factor 1 refuses, naming it, in the check, the gravity set and the sheets', () => {
    const e = beam(360, (el) => {
      const { comp, ref } = referenceIn(el, 4, 'L');
      modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 1 }, { caseId: ref, factor: 1 }] });
    });
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'composite', cases: ['L ref'] });
    expect(serviceSets().refusal).toEqual({ kind: 'composite', cases: ['L ref'] });
    expect(readServiceGroupsForTest()).toEqual({ sets: null, refusal: { cases: ['L ref'], composite: true } });
  });

  it('negative: the same reference taken twice at 0.5 has an effective factor of 1, ℓ/360 = δ(14)', () => {
    const e = beam(360, (el) => {
      const { comp, ref } = referenceIn(el, 4, 'L');
      modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 0.5 }, { caseId: ref, factor: 0.5 }] });
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeCloseTo(handDelta(14), 4);
  });

  it('an unused composite with Solve unticked beside the solved one that carries the reference: ℓ/360 = δ(14)', () => {
    const e = beam(360, (el) => {
      const { ref } = referenceIn(el, 4, 'L');
      const idle = modelStore.addLoadCase('L comp idle', 'L');
      modelStore.updateLoadCaseFields(idle, { includes: [{ caseId: ref, factor: 1 }], solve: false });
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeCloseTo(handDelta(14), 4);
  });

  it('a composite with Solve unticked that a combination takes, beside the solved one that carries the reference, refuses naming the composite without a result', () => {
    const e = beam(360, (el) => {
      const { ref } = referenceIn(el, 4, 'L');
      const idle = modelStore.addLoadCase('L comp idle', 'L');
      modelStore.updateLoadCaseFields(idle, { includes: [{ caseId: ref, factor: 1 }], solve: false });
      modelStore.addCombination('1.2D + 1.6 L comp idle', [{ caseId: 1, factor: 1.2 }, { caseId: idle, factor: 1.6 }]);
    });
    expect(deflectionChecks().unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['L comp idle'] });
  });

  it('the reference only in composites with Solve unticked still refuses, naming them', () => {
    const e = beam(360, (el) => {
      const { ref, comp } = referenceIn(el, 4, 'L');
      modelStore.updateLoadCaseFields(comp, { solve: false });
      const idle = modelStore.addLoadCase('L comp idle', 'L');
      modelStore.updateLoadCaseFields(idle, { includes: [{ caseId: ref, factor: 1 }], solve: false });
    });
    expect(deflectionChecks().unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['L comp', 'L comp idle'] });
  });

  it('a loaded dead and an empty live reference in one dead composite: ℓ/240 = (1 + λΔ)·δ(25) − δ(15) with λΔ = 2', () => {
    const e = beam(240, (el) => {
      const d = modelStore.addLoadCase('D ref', 'D');
      modelStore.addDistributedLoad3D(el, 0, 0, -15, -15, undefined, undefined, d);
      modelStore.updateLoadCaseFields(d, { reference: true });
      const l = modelStore.addLoadCase('L ref', 'L');
      modelStore.updateLoadCaseFields(l, { reference: true });
      const c = modelStore.addLoadCase('D+L comp', 'D');
      modelStore.updateLoadCaseFields(c, { includes: [{ caseId: d, factor: 1 }, { caseId: l, factor: 1 }] });
    }, { dead: 0 });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('afterAttachment');
    expect(row.check.deltaTotal).toBeCloseTo(handDelta(3 * 25 - 15), 4);
  });
});
