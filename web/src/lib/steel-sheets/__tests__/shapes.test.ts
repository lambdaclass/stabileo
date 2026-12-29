import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import type { SteelSheetCode } from '../codes';

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

/** A 2 m beam of `name`, fixed at one end and pinned at the other, loaded across both its axes. */
function beam(name: string): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 370 } as never);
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

const CODES: SteelSheetCode[] = ['cirsoc301-2018', 'aisc360-22'];

describe('the steel sheets read the shapes the member checker used to leave out', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('en1993-1-1: a channel is checked whole; a tee and an angle bent over an unbraced length take 6.3.4 with its working', () => {
    const u = beam('UPN 100');
    const mu = buildSheet('en1993-1-1').pieces.flatMap((p) => p.members).find((x) => x.elementId === u)!;
    expect(mu.verdict).toBe('ok');
    expect(mu.rows.some((r) => r.clause === '6.3.2')).toBe(true);
    for (const name of ['T 25x25x3.2', 'L 60x60x6']) {
      const e = beam(name);
      const m = buildSheet('en1993-1-1').pieces.flatMap((p) => p.members).find((x) => x.elementId === e)!;
      expect(m.reasonKeys.join(' '), name).not.toContain('ec3LtbOpen');
      expect(m.rows.some((r) => r.status === 'unsupported'), name).toBe(false);
      const general = m.rows.find((r) => r.clause === '6.3.4');
      expect(general?.ratio, name).toBeGreaterThan(0);
      expect(general?.derivationMessages?.length, name).toBe(4);
    }
  });

  for (const code of CODES) {
    it(`${code}: an unequal-leg angle in flexure about both axes is read on its principal axes, with H.2`, () => {
      const e = beam('L 150x100x10');
      const m = buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === e)!;
      const strength = m.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
      expect(m.reasons.map((r) => r.key).join(' ')).not.toMatch(/f10Unequal|f9Weak/);
      expect(strength.some((r) => /^F\.?10/.test(r.clause ?? '') && r.ratio !== null && r.status !== 'unsupported')).toBe(true);
      const h2 = strength.find((r) => /^H\.?2$/.test(r.clause ?? ''));
      expect(h2?.ratio).toBeGreaterThan(0);
      expect(h2?.formula).toContain('Mw/φMnw');
      expect(m.verdict).toBe('ok');
    });

    it(`${code}: a catalogue tube is checked by its one wall, square by F.7 and round by F.8 (CIRSOC 302's 5.1 where it governs)`, () => {
      for (const [name, clause] of [['HF SHS 100x100x5', code === 'cirsoc301-2018' ? /^5\.1$/ : /^F\.?7$/], ['HF CHS 114.3x5', code === 'cirsoc301-2018' ? /^(F\.8|5\.1)$/ : /^F\.?8$/]] as const) {
        const e = beam(name);
        const m = buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === e)!;
        expect(m.reasonKeys, name).not.toContain('steelSheet.reason.noCheck');
        expect(m.rows.some((r) => clause.test(r.clause ?? '') && r.ratio !== null), name).toBe(true);
      }
    });

    it(`${code}: a compact tee bent about its axis of symmetry is read elastically`, () => {
      const e = beam('T 25x25x3.2');
      const m = buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === e)!;
      expect(m.reasons.map((r) => r.key).join(' ')).not.toMatch(/f9Weak|teeWeak/);
      expect(m.rows.some((r) => /^F\.?12/.test(r.clause ?? '') && r.ratio !== null)).toBe(true);
    });
  }
});
