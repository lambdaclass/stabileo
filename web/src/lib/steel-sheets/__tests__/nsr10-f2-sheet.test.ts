import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { nsrClause } from '../../engine/design/nsr10-f2';

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

/** A 2 m beam of `name`, fixed at one end and pinned at the other, loaded across both its axes. */
function beam(name: string): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(2, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -0.2, -0.2, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, -0.1, 0, 0, undefined, undefined, 1);
  solve();
  return e;
}

const member = (code: 'nsr10-f2' | 'aisc360-22', id: number) => buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!;

describe('the steel sheets under NSR-10 F.2', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('a compact I beam: the AISC 360-22 ratios under NSR-10 clauses', () => {
    const e = beam('IPE 200');
    const us = member('aisc360-22', e), co = member('nsr10-f2', e);
    expect(co.verdict).toBe(us.verdict);
    const strength = (rows: typeof co.rows) => rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
    expect(strength(co.rows).map((r) => [r.clause, r.ratio])).toEqual(strength(us.rows).map((r) => [nsrClause(r.clause), r.ratio]));
    expect(co.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection').every((r) => r.code === 'nsr-10-f' && r.edition === '2010')).toBe(true);
    expect(co.rows.some((r) => r.clause === 'F.2.6.2')).toBe(true);
    const deflection = (rows: typeof co.rows) => rows.filter((r) => r.titleKey === 'steelSheet.check.deflection').map((r) => [r.ratio, r.status]);
    expect(deflection(co.rows)).toEqual(deflection(us.rows));
  });

  it('an angle bent about its legs is held under F.2.6.10, not checked with 360-22', () => {
    const e = beam('L 60x60x6');
    const co = member('nsr10-f2', e);
    const flexure = co.rows.find((r) => r.clause?.startsWith('F.2.6.10'));
    expect(flexure?.status).toBe('unsupported');
    expect(flexure?.ratio).toBeNull();
    expect(co.verdict === 'incomplete' || co.verdict === 'fail').toBe(true);
  });
});
