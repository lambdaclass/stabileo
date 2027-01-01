import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { is800Clause, IS800_GAMMA } from '../../engine/design/is800';
import { STEEL_SHEET_CODES } from '../codes';

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

/** A 2 m beam of `name`, fixed at one end and pinned at the other, loaded across both its axes. */
function beam(name: string): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'E250', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 410 } as never);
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

const member = (code: 'is800-2007' | 'en1993-1-1', id: number) => buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!;

describe('IS 800:2007 maps EN 1993-1-1 clause by clause', () => {
  it('names each check by its IS 800 clause', () => {
    expect(is800Clause('6.3.1')).toBe('7.1.2');
    expect(is800Clause('6.3.2')).toBe('8.2.2');
    expect(is800Clause('6.2.6')).toBe('8.4');
    expect(is800Clause('6.61')).toBe('9.3.2.2');
    expect(is800Clause('6.2.9.1')).toBe('9.3.1.1');
    expect(is800Clause('6.3.4')).toBe('EN 1993-1-1 6.3.4');
    expect(is800Clause(is800Clause('6.3.4'))).toBe('EN 1993-1-1 6.3.4');
    expect(is800Clause(is800Clause('6.3.1.4'))).toBe('7.1.2.1');
    expect(STEEL_SHEET_CODES['is800-2007']).toMatchObject({ country: 'IN', regulation: 'is-800', edition: '2007' });
  });
});

describe('the steel sheets under IS 800:2007', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('a compact I beam: the EN 1993-1-1 resistances over γm0 = 1.10, under IS 800 clauses, bending limited by 8.2.1.2', () => {
    const e = beam('IPE 200');
    const eu = member('en1993-1-1', e), is = member('is800-2007', e);
    const strength = (rows: typeof is.rows) => rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
    expect(strength(is.rows).every((r) => r.code === 'is-800' && r.edition === '2007')).toBe(true);
    expect(strength(is.rows).map((r) => r.clause)).toEqual(strength(eu.rows).map((r) => is800Clause(r.clause)));
    const shear = (rows: typeof is.rows) => rows.find((r) => r.titleKey === 'steelSheet.check.shear')!.ratio!;
    expect(shear(is.rows)).toBeCloseTo(IS800_GAMMA.m0 * shear(eu.rows), 6);
    const weak = (rows: typeof is.rows) => rows.find((r) => r.titleKey === 'steelSheet.check.flexureWeak')!.ratio!;
    expect(weak(is.rows)).toBeGreaterThan(IS800_GAMMA.m0 * weak(eu.rows) * 1.2);
    const strong = (rows: typeof is.rows) => rows.find((r) => r.titleKey === 'steelSheet.check.flexureStrong')!.ratio!;
    expect(strong(is.rows)).toBeGreaterThanOrEqual(strong(eu.rows) - 1e-9);
  });

  it('an angle bent over its length, unbraced: the parts the adapter adds beside the checker, under IS 800 and over γm0', () => {
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
    const mat = modelStore.addMaterial({ name: 'E250', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 410 } as never);
    const p = profileByName('L 50x50x5')!;
    const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(1.5, 0, 3);
    modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.addDistributedLoad3D(e, 0, 0, -0.3, -0.3, undefined, undefined, 1);
    modelStore.addNodalLoad3D(b, -5, 0, 0, 0, 0, 0);
    solve();
    const eu = member('en1993-1-1', e), is = member('is800-2007', e);
    const general = (rows: typeof is.rows, clause: string) => rows.find((r) => r.clause === clause)!;
    expect(general(is.rows, 'EN 1993-1-1 6.3.4').ratio!).toBeCloseTo(IS800_GAMMA.m0 * general(eu.rows, '6.3.4').ratio!, 9);
    expect(is.rows.some((r) => r.clause?.startsWith('EN 1993-1-1 EN'))).toBe(false);
  });
});
