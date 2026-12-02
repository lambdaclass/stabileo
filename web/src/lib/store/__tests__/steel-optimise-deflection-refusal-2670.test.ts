import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { steelOptimise } from '../steel-optimise.svelte';
import { profileToSectionFull, PROFILE_FAMILIES } from '../../data/steel-profiles';
import { deflectionChecks } from '../serviceability';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => { vi.restoreAllMocks(); steelOptimise.clearApplied(); });

const WITHHELD = { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE WITHHELD THIS CASE' };
const liveName = () => modelStore.loadCases.find((c) => c.id === 2)!.name;

function frame(): { beam: number; column: number } {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  stateSuiteCovers();
  const mat = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const ipe = PROFILE_FAMILIES.IPE.find((p) => p.name === 'IPE 300')!;
  const sec = modelStore.addSection({ name: ipe.name, profileFamily: ipe.family, ...profileToSectionFull(ipe) } as never);
  const g = modelStore.addNode(0, 0, 0), a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(g, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const column = modelStore.addElement(g, a, 'frame');
  const beam = modelStore.addElement(a, b, 'frame');
  for (const e of [column, beam]) { modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec); }
  modelStore.addDistributedLoad3D(beam, 0, 0, -15, -15, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(beam, 0, 0, -10, -10, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return { beam, column };
}

function refuseLive() {
  const m = new Map(resultsStore.perCase3D);
  m.set(2, { ...m.get(2)!, structuredDiagnostics: [WITHHELD] } as AnalysisResults3D);
  vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
}

describe('#2670 the steel optimiser refuses its deflection criterion only for the members it sizes, on every path', () => {
  it('a project-wide refusal does not stop sizing a column no deflection rule covers', () => {
    const { beam, column } = frame();
    refuseLive();
    expect(deflectionChecks().unverified.has(beam)).toBe(true);
    expect(deflectionChecks().unverified.has(column)).toBe(false);
    steelOptimise.run('member', [column], { deflection: true });
    expect(steelOptimise.error).toBeNull();
    expect(steelOptimise.rows.map((r) => r.elementIds)).toEqual([[column]]);
  });

  it('the beam the refusal covers is refused, naming the case', () => {
    const { beam } = frame();
    refuseLive();
    steelOptimise.run('member', [beam], { deflection: true });
    expect(steelOptimise.error).toBe('opt.deflectionUnverified');
    expect(steelOptimise.errorDetail).toContain(liveName());
    expect(steelOptimise.rows).toEqual([]);
  });

  it('the series of a row proposed before the refusal is refused, not read without the deflection limit', () => {
    const { beam } = frame();
    steelOptimise.run('member', [beam], { deflection: true });
    expect(steelOptimise.error).toBeNull();
    const key = steelOptimise.rows[0]!.key;
    expect(steelOptimise.series(key).length).toBeGreaterThan(0);
    refuseLive();
    expect(steelOptimise.series(key)).toEqual([]);
    expect(steelOptimise.error).toBe('opt.deflectionUnverified');
    expect(steelOptimise.errorDetail).toContain(liveName());
  });

  it('a recheck after the refusal says unchecked, never holds or lighter', () => {
    const { beam } = frame();
    steelOptimise.run('member', [beam], { deflection: true });
    const row = steelOptimise.rows[0]!;
    expect(row.result.chosen).toBeTruthy();
    steelOptimise.apply([row.key]);
    expect(steelOptimise.applied.length).toBe(1);
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    steelOptimise.recheck();
    expect(steelOptimise.applied.map((a) => a.status)).not.toEqual(['unchecked']);
    refuseLive();
    steelOptimise.recheck();
    expect(steelOptimise.applied.map((a) => a.status)).toEqual(['unchecked']);
    expect(steelOptimise.error).toBe('opt.deflectionUnverified');
    expect(steelOptimise.errorDetail).toContain(liveName());
  });
});

describe('#2670 a ruled member with no deflection row is not verified, never skipped', () => {
  function noCurveFor(id: number) {
    const m = new Map([...resultsStore.perCase3D].map(([k, r]) => [k, { ...r, elementForces: r.elementForces.filter((f) => f.elementId !== id) } as AnalysisResults3D]));
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
  }

  it('the check lists it as not verified and the optimiser refuses to size it with the deflection criterion', () => {
    const { beam } = frame();
    noCurveFor(beam);
    const run = deflectionChecks();
    expect(run.rows.has(beam)).toBe(false);
    expect(run.unverified.get(beam)?.kind).toBe('unread');
    steelOptimise.run('member', [beam], { deflection: true });
    expect(steelOptimise.error).toBe('opt.deflectionUnverified');
    expect(steelOptimise.rows).toEqual([]);
  });

  it('negative: with its curve, the beam is checked and sized', () => {
    const { beam } = frame();
    const run = deflectionChecks();
    expect(run.rows.has(beam)).toBe(true);
    expect(run.unverified.size).toBe(0);
    steelOptimise.run('member', [beam], { deflection: true });
    expect(steelOptimise.error).toBeNull();
    expect(steelOptimise.rows.map((r) => r.elementIds)).toEqual([[beam]]);
    expect(steelOptimise.rows[0]!.result.chosen).toBeTruthy();
  });
});
