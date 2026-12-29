import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { interactionRatios, type SteelDesignParams } from '../../engine/codes/argentina/cirsoc301';
import { t } from '../../i18n';
import { buildSheet } from '../sheet';
import { STEEL_SHEET_CODES } from '../codes';
import type { CheckRow } from '../../design-contract';

function beam(name: string, lateral: number): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(4, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 1);
  if (lateral) modelStore.addDistributedLoad3D(e, 0, -lateral, 0, 0, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const strength = (id: number): CheckRow[] => buildSheet('ntc-acero-2023').pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
const row = (rows: readonly CheckRow[], key: string, clause?: string) => rows.find((r) => r.titleKey === `steelSheet.check.${key}` && (!clause || r.clause === clause))!;

describe('the steel sheets under the NTC-Acero 2023', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('an IPE 200: its clauses, the web on its clear height and the weak-axis shear', () => {
    expect(STEEL_SHEET_CODES['ntc-acero-2023']).toMatchObject({ country: 'MX', regulation: 'ntc-acero', edition: '2023' });
    const rows = strength(beam('IPE 200', 0.1));
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.every((r) => r.code === 'ntc-acero' && r.edition === '2023' && r.status !== 'unsupported')).toBe(true);
    expect(row(rows, 'flexureStrong').clause).toBe('7.3');
    expect(row(rows, 'flexureWeak').clause).toBe('7.6');
    const capacity = row(rows, 'shear', '8.2').capacity!;
    expect(capacity).toBeLessThan(0.6 * 250 * 200 * 5.6 / 1000);
    expect(capacity).toBeGreaterThan(0.6 * 250 * 155 * 5.6 / 1000);
    expect(row(rows, 'shear', '8.8')).toBeDefined();
    expect(row(rows, 'interaction').clause).toMatch(/^9\.(1\.6\.[12]|3\.1)$/);
  });

  it('a beam bent in one plane still checks its moment with its shear', () => {
    const rows = strength(beam('IPE 200', 0));
    const combined = row(rows, 'interaction');
    expect(combined.clause).toBe('9.3.1');
    expect(combined.formula).toBe('Mu/MR + (Vu/VR)² ≤ 1');
    expect(combined.ratio!).toBeGreaterThanOrEqual(row(rows, 'flexureStrong').ratio! - 1e-9);
  });

  it('every line of the working has its text', () => {
    const messages = strength(beam('IPE 200', 0.1)).flatMap((r) => r.derivationMessages ?? []);
    expect(messages.some((m) => m.key === 'steelSheet.ntcAcero.ltb')).toBe(true);
    for (const m of messages) expect(t(m.key), m.key).not.toBe(m.key);
  });

  it('the search over combinations counts the shear', () => {
    const p = profileToSectionFull(profileByName('IPE 200')!) as unknown as SteelDesignParams;
    const params = { ...p, spec: 'ntc-acero-2023', shape: 'I', builtUp: false, loadPosition: 'web', Fy: 250, Fu: 400, E: 200000, A: 2.85e-3, Iz: 1.943e-5, Iy: 1.42e-6, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085, L: 4, Lb: 1 } as SteelDesignParams;
    const at = (Vu: number) => interactionRatios([{ params, demand: { Nu: 0, Mu: 20, Muy: 0, signedMu: 20, Vu } as never }])![0]!;
    expect(at(80)).toBeGreaterThan(at(1) + 0.1);
  });
});
