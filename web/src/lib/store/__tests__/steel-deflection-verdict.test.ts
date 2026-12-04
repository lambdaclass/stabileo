import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { runSteelCheck } from '../steel-check';
import { deskMembers, finalReport } from '../design-desk';
import { deflectionCheckRows } from '../memoria-inputs';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { DEFAULT_BEAM_RULE } from '../../engine/deflection-limits';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const L = 4;
const E_MPA = 200000;
const ipe300 = () => {
  const p = profileByName('IPE 300');
  if (!p) throw new Error('IPE 300 not in the catalogue');
  return { name: p.name, fabrication: 'rolled', profileFamily: p.family, ...profileToSectionFull(p) };
};
const n = DEFAULT_BEAM_RULE.n;
const limit = (2 * L) / n;
const tipLoadFor = (delta: number) => (3 * E_MPA * 1e3 * ipe300().iy * delta) / L ** 3;

function cantilever(P: number): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const mat = modelStore.addMaterial({ name: 'F-24', e: E_MPA, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never);
  const sec = modelStore.addSection(ipe300() as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(L, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.updateElement(e, { steelLoadHeight: 'web' });
  modelStore.addNodalLoad3D(b, 0, 0, -P, 0, 0, 0, 1);
  const r = modelStore.solve3D(false, false, true);
  if (typeof r === 'string' || !r) throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  expect(runSteelCheck()).toEqual({ checked: 1 });
  expect(verificationStore.steelMap.has(e)).toBe(true);
  return e;
}

function measured(e: number): number {
  const row = deflectionChecks().rows.get(e);
  if (!row) throw new Error('no deflection row');
  expect(row.family).toBe('steel');
  expect(row.deflection.cantilever).toBe(true);
  return row.check.deltaTotal;
}

describe('a steel member that fails its deflection limit fails its verdict', () => {
  it.fails('known wrong result: the IPE 300 cantilever past L/n over 2L: deflection fails, and so do the verdict, the desk status and the report counts', () => {
    const e = cantilever(tipLoadFor(1.05 * limit));
    const delta = measured(e);
    expect(delta / (1.05 * limit)).toBeCloseTo(1, 1);
    expect(deflectionChecks().rows.get(e)!.check.status).toBe('fail');
    expect(deflectionCheckRows().get(e)?.status).toBe('fail');
    const v = verificationStore.memberVerdict(e);
    expect(['ok', 'warn']).toContain(v.local);
    expect(v.holds.map((h) => h.key)).toContain('verdict.hold.deflection');
    expect(v.status).toBe('fail');
    expect(verificationStore.getDisplayStatus(e)).toBe('fail');
    expect(verificationStore.serviceabilityFails(e)).toBe(true);
    expect(deskMembers().find((m) => m.id === e)?.status).toBe('fail');
    const report = finalReport();
    expect(report.reduce((n, l) => n + l.counts.fail, 0)).toBe(1);
    expect(report.flatMap((l) => l.failing.map((m) => m.id))).toContain(e);
  });

  it.fails('known wrong result: just past the limit: fails', () => {
    const e = cantilever(tipLoadFor(1.01 * limit));
    expect(measured(e)).toBeGreaterThan(limit);
    expect(verificationStore.memberVerdict(e).status).toBe('fail');
  });

  it('just within the limit: not failed on deflection', () => {
    const e = cantilever(tipLoadFor(0.99 * limit));
    expect(measured(e)).toBeLessThan(limit);
    expect(deflectionChecks().rows.get(e)!.check.status).not.toBe('fail');
    const v = verificationStore.memberVerdict(e);
    expect(v.holds.filter((h) => h.kind === 'deflection')).toEqual([]);
    expect(v.status).toBe(v.local);
  });

  it('well within the limit: ok, no hold', () => {
    const e = cantilever(tipLoadFor(0.5 * limit));
    const v = verificationStore.memberVerdict(e);
    expect(v.holds).toEqual([]);
    expect(v.status).toBe('ok');
    expect(deskMembers().find((m) => m.id === e)?.status).toBe('ok');
    expect(finalReport().reduce((n, l) => n + l.counts.fail, 0)).toBe(0);
  });
});
