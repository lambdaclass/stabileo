import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { deflectionChecks } from '../serviceability';
import { serviceDeflections } from '../service-deflection';
import { verificationStore } from '../verification.svelte';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const DEAD = 1, LIVE = 2;

function beam(n: number, extra: (e: number) => void, dead = true): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  stateSuiteCovers();
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const sec = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  if (dead) modelStore.addDistributedLoad3D(e, 0, 0, -15, -15, undefined, undefined, DEAD);
  modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, LIVE);
  extra(e);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const serviceEnvelope = (caseIds: number[]) => vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => ({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds }] }) as never);

function chord(e: number, results: AnalysisResults3D): number {
  return serviceDeflections([e], [{ id: 0, name: '', results }]).get(e)!.max;
}

describe('#2670 a case no solve covers on its own is not a gravity case the deflection check waits for', () => {
  it('a reference live case taken by a composite: the beam is checked, not "not verified"', () => {
    const e = beam(300, (el) => {
      const ref = modelStore.addLoadCase('L ref', 'L');
      modelStore.addDistributedLoad3D(el, 0, 0, -4, -4, undefined, undefined, ref);
      modelStore.updateLoadCaseFields(ref, { reference: true });
      const comp = modelStore.addLoadCase('Comp', 'L');
      modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 1 }] });
    });
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
    expect(verificationStore.serviceabilityFails(e)).toBe(run.rows.get(e)!.check.status === 'fail');
  });

  it('a flat-roof snow case the load plan marks solve:false, outside every combination: the beam is checked', () => {
    const e = beam(300, (el) => {
      const snow = modelStore.addLoadCase('S flat', 'S', { snowBasis: 'flatRoof' });
      modelStore.addDistributedLoad3D(el, 0, 0, -2, -2, undefined, undefined, snow);
      modelStore.updateLoadCaseFields(snow, { solve: false });
    });
    expect(resultsStore.perCase3D.size).toBeGreaterThan(0);
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
  });

  it('a loaded live case the solve covers but has no result still refuses, naming it', () => {
    const e = beam(300, () => {});
    const m = new Map(resultsStore.perCase3D); m.delete(LIVE);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: [modelStore.loadCases.find((c) => c.id === LIVE)!.name] });
  });
});

describe('#2670 Tabla 24.2.2 with no dead load: the zero baseline, not the long-term total', () => {
  it('self-weight off and only floor live load, ℓ/360: the immediate live deflection δ(L) − 0', () => {
    const e = beam(360, () => {}, false);
    serviceEnvelope([LIVE]);
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('immediateLive');
    const live = chord(e, resultsStore.perCase3D.get(LIVE)!);
    expect(live).toBeGreaterThan(0);
    expect(row.check.deltaTotal).toBeCloseTo(live, 12);
  });
});

describe('#2670 a refused sum refuses only the readings that read it', () => {
  function withUnsolvedSnow(n: number) {
    let snow = 0;
    const e = beam(n, (el) => {
      snow = modelStore.addLoadCase('Nieve', 'S');
      modelStore.addDistributedLoad3D(el, 0, 0, -3, -3, undefined, undefined, snow);
    });
    serviceEnvelope([DEAD]);
    const m = new Map(resultsStore.perCase3D); m.delete(snow);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
    return { e, snow };
  }

  it('ℓ/360 (floor live load) reads δ(D + L) − δ(D) with the snow case unsolved', () => {
    const { e } = withUnsolvedSnow(360);
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    const row = run.rows.get(e)!;
    expect(row.reading).toBe('immediateLive');
    const pc = resultsStore.perCase3D;
    const dl = wasmSolver.combineResults3D([{ caseId: DEAD, factor: 1 }, { caseId: LIVE, factor: 1 }], pc as Map<number, AnalysisResults3D>, modelStore.plates) as AnalysisResults3D;
    expect(row.check.deltaTotal).toBeCloseTo(chord(e, dl) - chord(e, pc.get(DEAD)!), 12);
  });

  it('ℓ/240 (every load) is not verified, naming the snow case', () => {
    const { e } = withUnsolvedSnow(240);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['Nieve'] });
  });

  it('ℓ/360 with the live case itself unsolved is still not verified', () => {
    const { e } = withUnsolvedSnow(360);
    const m = new Map(resultsStore.perCase3D); m.delete(LIVE);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)!.cases).toContain(modelStore.loadCases.find((c) => c.id === LIVE)!.name);
  });
});
