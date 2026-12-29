import { beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { NTC_STEEL } from '../../engine/design/ec3-national';
import { buildSheet } from '../sheet';
import type { SteelSheetCode } from '../codes';

/** A `length` m beam of S275, fixed at one end and pinned at the other, bent about its strong axis and lightly about the weak one. */
function beam(name: string, length: number, q: number, n = 0): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'S275', e: 210000, nu: 0.3, rho: 0, fy: 275, fu: 430 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(length, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -q, -q, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, -q / 10, 0, 0, undefined, undefined, 1);
  if (n) modelStore.addNodalLoad3D(b, n, 0, 0, 0, 0, 0);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const strength = (code: SteelSheetCode, id: number) => buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
const ratio = (rows: ReturnType<typeof strength>, kind: string) => rows.find((r) => r.titleKey === `steelSheet.check.${kind}`)!.ratio!;

describe('the steel sheets of Spain and Italy', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('Código Estructural: EN 1993-1-1 over 1.05, with the same clauses under its own code', () => {
    const e = beam('IPE 200', 2, 1), eu = strength('en1993-1-1', e), es = strength('ce2021-steel', e);
    expect(es.map((r) => r.clause)).toEqual(eu.map((r) => r.clause));
    expect(es.every((r) => r.code === 'codigo-estructural-a22' && r.edition === '2021')).toBe(true);
    for (const kind of ['shear', 'flexureWeak']) expect(ratio(es, kind), kind).toBeCloseTo(1.05 * ratio(eu, kind), 6);
  });

  it('NTC 2018: the clauses of 4.2.4.1, and a lower lateral-torsional curve for a rolled section', () => {
    const e = beam('IPE 200', 6, 1), es = strength('ce2021-steel', e), it = strength('ntc2018-steel', e);
    expect(it.map((r) => r.clause)).toEqual(es.map((r) => NTC_STEEL.clause(r.clause)));
    expect(it.find((r) => r.titleKey === 'steelSheet.check.shear')).toMatchObject({ code: 'ntc-it', edition: '2018', clause: '4.2.4.1.2.4' });
    expect(ratio(it, 'shear')).toBeCloseTo(ratio(es, 'shear'), 6);
    expect(ratio(it, 'flexureStrong')).toBeGreaterThan(ratio(es, 'flexureStrong') * 1.02);
    expect(['a', 'b', 'c', 'd'].map((c) => NTC_STEEL.curveLt(c as never, true))).toEqual(['b', 'c', 'c', 'd']);
  });

  it('names EN 1993-1-1 once where the NTC send to it, and keeps torsional buckling of an angle', () => {
    const e = beam('L 50x50x5', 1.5, 0.3, -5), eu = strength('en1993-1-1', e), it = strength('ntc2018-steel', e);
    const general = (rows: typeof it, clause: string) => rows.find((r) => r.clause === clause)!;
    expect(general(it, 'EN 1993-1-1 6.3.4').ratio!).toBeCloseTo(1.05 * general(eu, '6.3.4').ratio!, 9);
    expect(it.some((r) => r.clause?.includes('EN 1993-1-1 EN'))).toBe(false);
  });
});
