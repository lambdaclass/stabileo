import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { t } from '../../i18n';
import { buildSheet } from '../sheet';
import { STEEL_SHEET_CODES } from '../codes';
import type { CheckRow } from '../../design-contract';

/** Fixed at both ends; a point load at `at` of the span, close to an end, leaves the quarter points with next to no moment. */
function beam(name: string, lateral: number, length = 4, at?: number): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(length, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'fixed3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  if (at === undefined) modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 1);
  else modelStore.addPointLoadOnElement3D(e, at * length, 0, -20, 1);
  if (lateral) modelStore.addDistributedLoad3D(e, 0, -lateral, 0, 0, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const strength = (code: 'bnbc2020-steel' | 'nec15-steel' | 'cythye-2018' | 'sni1729-2020' | 'aisc360-22', id: number): CheckRow[] =>
  buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
const row = (rows: readonly CheckRow[], key: string) => rows.find((r) => r.titleKey === `steelSheet.check.${key}`)!;

describe('the steel sheets under the codes that take AISC 360 as their own', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it.each([
    ['bnbc2020-steel', 'BD', 'bnbc', '2020', '10.6.2', '10.7.2.1'],
    ['nec15-steel', 'EC', 'nec-se-ac', '2015', 'AISC 360-10 F2', 'AISC 360-10 G2.1'],
    ['cythye-2018', 'TR', 'cythye', '2018', '9.2', '10.2.1'],
    ['sni1729-2020', 'ID', 'sni-1729', '2020', 'F2', 'G2.1'],
  ] as const)('%s: a compact beam has the capacities of AISC 360-22 under its own clauses', (code, country, id, edition, flexure, shear) => {
    expect(STEEL_SHEET_CODES[code]).toMatchObject({ country, regulation: id, edition });
    const e = beam('IPE 200', 0.1), own = strength(code, e), us = strength('aisc360-22', e);
    expect(own.every((r) => r.code === id && r.edition === edition && r.status !== 'unsupported')).toBe(true);
    expect(row(own, 'flexureStrong').clause).toBe(flexure);
    expect(row(own, 'shear').clause!.startsWith(shear)).toBe(true);
    for (const key of ['flexureStrong', 'flexureWeak', 'shear', 'interaction']) expect(row(own, key).ratio!, key).toBeCloseTo(row(us, key).ratio!, 9);
    for (const m of own.flatMap((r) => r.derivationMessages ?? [])) expect(t(m.key), m.key).not.toBe(m.key);
  });

  it('Cb stops at 3 under the BNBC, where AISC 360-22 sets no limit', () => {
    const e = beam('IPE 200', 0, 10, 0.1);
    const cbOf = (code: 'bnbc2020-steel' | 'aisc360-22') => Math.max(...(row(strength(code, e), 'flexureStrong').derivationMessages ?? []).map((m) => Number(m.params?.Cb ?? 0)));
    expect(cbOf('aisc360-22')).toBeGreaterThan(3);
    expect(cbOf('bnbc2020-steel')).toBe(3);
  });

  it('ÇYTHYE reads a cold-formed tube with 0.93 of its wall and a hot-finished one with all of it, and SNI 1729 both with 0.93', () => {
    const wall = (code: 'cythye-2018' | 'sni1729-2020', name: string) => {
      const e = beam(name, 0), shear = (c: 'cythye-2018' | 'sni1729-2020' | 'aisc360-22') => row(strength(c, e), 'shear').capacity!;
      return shear(code) / shear('aisc360-22');
    };
    // The clear web h − 3t grows a little as the wall thins: 0.93 × (100 − 13.95)/(100 − 15).
    const thinner = 0.93 * 86.05 / 85;
    expect(wall('cythye-2018', 'HF SHS 100x100x5')).toBeCloseTo(1, 9);
    expect(wall('cythye-2018', 'CF SHS 100x100x5')).toBeCloseTo(thinner, 6);
    expect(wall('sni1729-2020', 'HF SHS 100x100x5')).toBeCloseTo(thinner, 6);
    expect(wall('sni1729-2020', 'CF SHS 100x100x5')).toBeCloseTo(thinner, 6);
  });
});
