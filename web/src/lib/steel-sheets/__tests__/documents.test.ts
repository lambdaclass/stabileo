/**
 * The calculation report (and the IFC export, which reads it) takes each steel member's checks from
 * the sheet in force, under its code and with its working, and the project's CIRSOC verification
 * once the sheet is out of date.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { memoriaInput } from '../../store/memoria-inputs';
import en from '../../i18n/locales/en';
import steelEn from '../../i18n/locales/steel/en';

function beam(): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); steelSheets.clear();
  const mat = modelStore.addMaterial({ name: 'S275', e: 210000, nu: 0.3, rho: 0, fy: 275, fu: 430 } as never);
  const p = profileByName('IPE 300')!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -8, -8, undefined, undefined, 1);
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

describe('the documents read the steel sheet in force', () => {
  beforeAll(async () => { await initSolver(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('reports a member with the sheet’s EN 1993-1-1 rows and their working, and once the sheet is out of date says so instead', async () => {
    uiStore.analysisMode = 'pro';
    const e = beam();
    await steelSheets.setCode('en1993-1-1');
    await steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    const tr = (k: string) => k;
    const el = memoriaInput(tr, 'en').elements.find((x) => x.id === `s${e}`)!;
    expect(el.rows.some((r) => r.code === 'en-1993-1-1')).toBe(true);
    expect(el.rows.find((r) => r.code === 'en-1993-1-1' && r.derivation?.length)?.derivation?.join(' ')).toMatch(/Mc,Rd|Npl|Vpl/);
    expect(el.notes).toContain(en['rcSheets.testingNotice']);
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 500, direction: 'resultant' }] });
    expect(steelSheets.outOfDate).toBe(true);
    const stale = memoriaInput(tr, 'en').elements.find((x) => x.id === `s${e}`);
    expect(stale?.rows.some((r) => r.code === 'en-1993-1-1') ?? false).toBe(false);
    expect(stale?.notes).toContain((steelEn as Record<string, string>)['steelSheet.report.stale']);
  });
});
