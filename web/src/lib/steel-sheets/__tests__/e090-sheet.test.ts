import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { STEEL_SHEET_CODES } from '../codes';
import { weakAxisShear } from '../../engine/codes/argentina/cirsoc301-weak-shear';
import type { CheckRow } from '../../design-contract';

function beam(name: string): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(4, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, -0.1, 0, 0, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const rowsOf = (code: 'e090-2006' | 'cirsoc301-2018', id: number) => buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!.rows;
const row = (rows: readonly CheckRow[], key: string, clause?: string) => rows.find((r) => r.titleKey === `steelSheet.check.${key}` && (!clause || r.clause === clause))!;

describe('the steel sheets under E.090:2006', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('an IPE 200: its clauses, the capacities by hand, and no pending load height', () => {
    expect(STEEL_SHEET_CODES['e090-2006']).toMatchObject({ country: 'PE', regulation: 'e-090', edition: '2006' });
    const rows = rowsOf('e090-2006', beam('IPE 200'));
    const strength = rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
    expect(strength.length).toBeGreaterThanOrEqual(4);
    expect(strength.every((r) => r.code === 'e-090' && r.edition === '2006' && r.status !== 'unsupported')).toBe(true);
    expect(row(rows, 'flexureStrong').clause).toBe('6.1.1');
    expect(row(rows, 'flexureWeak').clause).toBe('A-6.1');
    expect(row(rows, 'shear', '6.2.2').capacity!).toBeCloseTo(0.9 * 0.6 * 250 * 200 * 5.6 / 1000, 1);
    expect(row(rows, 'shear', '8.2').capacity!).toBeCloseTo(0.9 * 0.6 * 250 * 2 * 100 * 8.5 / 1.5 / 1000, 1);
    expect(row(rows, 'interaction').clause).toMatch(/^8\.1-1[ab]$/);
    const keys = strength.flatMap((r) => (r.derivationMessages ?? []).map((m) => m.key));
    expect(keys).toContain('steelSheet.e090.basis');
    expect(keys).toContain('steelSheet.e090.flangeClass');
    expect(keys).toContain('steelSheet.e090.shearYielding');
    expect(keys.some((k) => /loadHeight|loadTop|loadUnknown|c301\.f\.(flange|web)Class|c301\.g\.cv/.test(k))).toBe(false);
  });

  it('leaves CIRSOC 301 as it was', () => {
    const rows = rowsOf('cirsoc301-2018', beam('IPE 200'));
    expect(rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection').every((r) => r.code === 'cirsoc-301')).toBe(true);
  });

  it('the flanges carry the weak-axis shear on two thirds of their area', () => {
    const p = { Fy: 250, E: 200000, b: 0.1, tf: 0.0085, shape: 'I' as const };
    expect(weakAxisShear({ ...p, areaFactor: 1 / 1.5 }, 10).phiVn).toBeCloseTo(weakAxisShear(p, 10).phiVn / 1.5, 9);
  });
});
