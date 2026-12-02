import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { runSteelCheck } from '../steel-check';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const IPE300 = { fabrication: 'rolled', name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8, h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107, j: 20.1e-8, shape: 'I', profileFamily: 'IPE' };

function steelBeam(n: number): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  const mat = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never);
  const sec = modelStore.addSection(IPE300 as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.updateElement(e, { steelLoadHeight: 'web' });
  modelStore.addDistributedLoad3D(e, 0, 0, -3, -3, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  expect(runSteelCheck()).toEqual({ checked: 1 });
  expect(verificationStore.steelMap.has(e)).toBe(true);
  return e;
}

describe('#2670 the deflection hold reaches the verdict of a steel member its CIRSOC 301 check verified', () => {
  it('a lenient limit: the steel verdict passes and carries no deflection hold', () => {
    const e = steelBeam(100);
    expect(deflectionChecks().rows.get(e)!.check.status).not.toBe('fail');
    const v = verificationStore.memberVerdict(e);
    expect(v.local).toBe('ok');
    expect(v.holds.filter((h) => h.kind === 'deflection')).toEqual([]);
    expect(v.status).toBe('ok');
  });

  it('a live case the engine has no result for: not verified, with the reason, never ok', () => {
    const e = steelBeam(100);
    const m = new Map(resultsStore.perCase3D); m.delete(2);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m as Map<number, AnalysisResults3D>);
    const v = verificationStore.memberVerdict(e);
    expect(v.local).toBe('ok');
    const hold = v.holds.find((h) => h.key === 'verdict.hold.deflectionUnverified');
    expect(String(hold?.params?.reason)).toContain(modelStore.loadCases.find((c) => c.id === 2)!.name);
    expect(hold?.kind).toBe('deflectionUnverified');
    expect(v.status).toBe('unavailable');
    expect(verificationStore.getDisplayStatus(e)).toBe(v.status);
  });

  it('a limit the beam exceeds: the steel verdict fails on its deflection', () => {
    const e = steelBeam(100000);
    expect(deflectionChecks().rows.get(e)!.check.status).toBe('fail');
    const v = verificationStore.memberVerdict(e);
    expect(v.local).toBe('ok');
    expect(v.holds.map((h) => h.key)).toContain('verdict.hold.deflection');
    expect(v.status).toBe('fail');
  });
});
