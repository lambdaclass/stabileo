import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { deflectionChecks } from '../../store/serviceability';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { checkerFor, trialOn } from '../checkers';
import { columnRatios } from '../columns';
import { proposalFor, unevaluated } from '../proposals';
import { steelSheets } from '../../store/steel-sheets.svelte';
import type { SteelSheetCode } from '../codes';
import type { AnalysisResults3D } from '../../engine/types-3d';

const CODES: SteelSheetCode[] = ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1'];

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

/**
 * A 6 m IPE 300 propped cantilever, weightless, with a dead and a live line load, its top flange
 * held, checked against L/2000: strong enough, too flexible.
 */
function beam(): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never);
  const p = profileByName('IPE 300')!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.setSteelBracing(new Map([[e, { top: 'continuous', bottom: 'continuous' }]]));
  modelStore.addDistributedLoad3D(e, 0, 0, -6, -6, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, 0, -4, -4, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 2000, direction: 'resultant' }] });
  solve();
  return e;
}

const deflectionRow = (m: { rows: Array<{ titleKey?: string; ratio: number | null; status: string }> }) => m.rows.find((r) => r.titleKey === 'steelSheet.check.deflection');

describe('the steel sheets read each member against its deflection limit', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { vi.restoreAllMocks(); uiStore.analysisMode = '3d'; });

  for (const code of CODES) {
    it(`${code}: a member past its limit fails on the sheet, with the deflection governing and in its own column`, () => {
      const e = beam();
      const run = deflectionChecks([e]).rows.get(e)!;
      expect(run.check.ratio).toBeGreaterThan(1);
      const piece = buildSheet(code).pieces.find((p) => p.elementIds.includes(e))!;
      const m = piece.members[0]!;
      expect(m.rows.filter((r) => r !== deflectionRow(m)).every((r) => (r.ratio ?? 0) <= 1)).toBe(true);
      expect(piece.verdict).toBe('fail');
      expect(m.governing?.titleKey).toBe('steelSheet.check.deflection');
      expect(m.governing?.clause).toBe('δ ≤ L/2000');
      expect(piece.ratio).toBeCloseTo(run.check.ratio, 9);
      expect(columnRatios(piece).deflection).toBeCloseTo(run.check.ratio, 9);
      if (code === 'cirsoc301-2018') expect(verificationStore.memberVerdict(e).status).toBe('fail');
    });
  }

  it('a sheet read under one deflection limit is out of date once the limit changes, and reads the new one when checked again', async () => {
    const e = beam();
    await steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    const version = modelStore.modelVersion;
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 250, direction: 'resultant' }] });
    expect(modelStore.modelVersion).toBe(version);
    expect(steelSheets.outOfDate).toBe(true);
    await steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    const m = steelSheets.sheet!.pieces.flatMap((p) => p.members).find((x) => x.elementId === e)!;
    expect(m.rows.find((r) => r.titleKey === 'steelSheet.check.deflection')?.clause).toBe('δ ≤ L/250');
  });

  it('a trial reads a stiffer profile by its inertia, and the sheet reads the same once it is solved with it', () => {
    const e = beam();
    const r0 = deflectionChecks([e]).rows.get(e)!.check.ratio;
    const to = profileByName('IPE 400')!;
    const t = trialOn(checkerFor('cirsoc301-2018').prepare([e])!, to)!;
    expect(t.ratio).toBeCloseTo(r0 * profileByName('IPE 300')!.iy / to.iy, 9);
    const sec = modelStore.addSection({ name: to.name, profileFamily: to.family, ...profileToSectionFull(to) } as never);
    modelStore.updateElementSection(e, sec);
    solve();
    const after = deflectionRow(buildSheet('cirsoc301-2018').pieces[0]!.members[0]!)!;
    expect(after.ratio! / t.ratio).toBeGreaterThan(0.97);
    expect(after.ratio! / t.ratio).toBeLessThan(1.03);
  });

  for (const code of CODES) {
    it(`${code}: the proposal for a member too flexible is the lightest profile its deflection allows`, () => {
      const e = beam();
      const sheet = buildSheet(code);
      const g = sheet.groups.find((x) => x.elementIds.includes(e))!;
      const p = proposalFor(code, g);
      expect(p?.kind).toBe('change');
      if (p?.kind !== 'change') return;
      const r0 = deflectionChecks([e]).rows.get(e)!.check.ratio;
      expect(r0 * profileByName('IPE 300')!.iy / p.profile.iy).toBeLessThanOrEqual(1);
      const lighter = ['IPE 330', 'IPE 360', 'IPE 400', 'IPE 450', 'IPE 500'].map((n) => profileByName(n)!).filter((x) => x.weight < p.profile.weight);
      for (const x of lighter) expect(r0 * profileByName('IPE 300')!.iy / x.iy).toBeGreaterThan(1);
    });
  }

  it('a loaded case without a result leaves the deflection not verified: the member is incomplete, says why, and is never made lighter', () => {
    beam();
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 100, direction: 'resultant' }] });
    const m = new Map<number, AnalysisResults3D>(resultsStore.perCase3D);
    m.delete(2);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
    const sheet = buildSheet('cirsoc301-2018');
    const member = sheet.pieces[0]!.members[0]!;
    expect(deflectionRow(member)?.status).toBe('notVerified');
    expect(member.verdict).toBe('incomplete');
    expect(member.reasons.map((r) => r.key)).toContain('steelSheet.reason.deflectionUnverified');
    expect(unevaluated(member)).toBe(true);
    const p = proposalFor('cirsoc301-2018', sheet.groups[0]!);
    if (p?.kind === 'change') expect(p.profile.weight).toBeGreaterThanOrEqual(profileByName('IPE 300')!.weight);
  });
});

describe('the steel sheet reads the deflections of the members it holds', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('reads a member asked after another on the same analysis as it reads it alone', async () => {
    const { sheetDeflections } = await import('../deflection');
    const e = beam();
    const b = modelStore.addNode(6, 6, 3), c = modelStore.addNode(0, 6, 3);
    modelStore.addSupport(b, 'fixed3d' as never); modelStore.addSupport(c, 'pinned3d' as never);
    const other = modelStore.addElement(c, b, 'frame');
    modelStore.updateElementMaterial(other, modelStore.elements.get(e)!.materialId);
    modelStore.updateElementSection(other, modelStore.elements.get(e)!.sectionId);
    modelStore.addDistributedLoad3D(other, 0, 0, -3, -3, undefined, undefined, 1);
    solve();
    const alone = deflectionChecks([other]).rows.get(other)!.check.ratio;
    expect(sheetDeflections([e]).has(other)).toBe(false);
    expect(sheetDeflections([other]).get(other)!.row.ratio).toBeCloseTo(alone, 12);
    expect(sheetDeflections([e, other]).size).toBe(2);
  });
});
