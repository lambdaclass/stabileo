import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { fixFailing } from '../fix';
import { checkerFor } from '../checkers';
import { steelSheets, steelSheetCode } from '../../store/steel-sheets.svelte';
import { designData } from '../../store/design-data';

function solve(): boolean {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') return false;
  resultsStore.setResults3D(r);
  return true;
}

/** A fixed portal of one IPE, with a beam load the lightest IPE cannot carry. */
function portal(profileIndex = 0) {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = PROFILE_FAMILIES.IPE[profileIndex]!;
  const sid = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 4), modelStore.addNode(6, 0, 4), modelStore.addNode(6, 0, 0)];
  const cols = [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[3]!, n[2]!, 'frame')];
  const beam = modelStore.addElement(n[1]!, n[2]!, 'frame');
  for (const id of [...cols, beam]) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(n[0]!, 'fixed3d');
  modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addDistributedLoad3D(beam, 0, 0, -15, -15);
  return { sid, beam, cols };
}

describe('the steel sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('checks every steel member in its groups, and the light portal fails', () => {
    portal();
    expect(solve()).toBe(true);
    const sheet = buildSheet('cirsoc301-2018');
    expect(sheet.groups.map((g) => g.role)).toEqual(['column', 'beam']);
    const beam = sheet.groups.find((g) => g.role === 'beam')!;
    expect(beam.verdict).toBe('fail');
    expect(beam.ratio!).toBeGreaterThan(1);
    expect(beam.governing!.rows.some((r) => r.clause?.startsWith('F'))).toBe(true);
    expect(sheet.counts.fail).toBeGreaterThan(0);
  });

  it('a heavier profile the trial says passes does pass once written and solved again', () => {
    portal();
    solve();
    const beam = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'beam')!;
    const pick = checkerFor('cirsoc301-2018').lightest(beam.elementIds, 'IPE')!;
    expect(pick.weight).toBeGreaterThan(beam.profile!.weight);
    expect(checkerFor('cirsoc301-2018').trial(beam.elementIds, pick)!.verdict).not.toBe('fail');
  });

  it('corrects the failing groups round after round, as one undo step, until every group passes', () => {
    const { beam } = portal();
    solve();
    const undo = historyStore.undoCount;
    const run = fixFailing('cirsoc301-2018', solve);
    expect(run.stopped).toBe('verified');
    expect(run.changes.length).toBeGreaterThan(0);
    expect(run.changes.every((c) => c.deltaKg > 0)).toBe(true);
    expect(run.sheet.counts.fail).toBe(0);
    expect(historyStore.undoCount).toBe(undo + 1);
    const corrected = modelStore.sections.get(modelStore.elements.get(beam)!.sectionId)!.name;
    expect(corrected).not.toBe(PROFILE_FAMILIES.IPE[0]!.name);
    historyStore.undo();
    expect(modelStore.sections.get(modelStore.elements.get(beam)!.sectionId)!.name).toBe(PROFILE_FAMILIES.IPE[0]!.name);
  });

  it('stops and says so when the family has nothing that passes', () => {
    portal();
    modelStore.addDistributedLoad3D([...modelStore.elements.keys()][2]!, 0, 0, -5000, -5000);
    solve();
    const run = fixFailing('cirsoc301-2018', solve);
    expect(run.stopped).toBe('noCandidate');
    expect(run.stuck.length).toBeGreaterThan(0);
  });

  it('reads AISC 360-22 through the app checker: its own numbering and its working in the a360 namespace', () => {
    portal(6);
    solve();
    const rows = buildSheet('aisc360-22').groups.flatMap((g) => g.members.flatMap((m) => m.rows));
    expect(rows.every((r) => r.code === 'aisc-360' && r.edition === '2022')).toBe(true);
    expect(rows.map((r) => r.clause)).toEqual(expect.arrayContaining(['F2']));
    expect(rows.some((r) => r.clause?.includes('.') && /^[A-K]\./.test(r.clause))).toBe(false);
    const working = rows.flatMap((r) => r.derivationMessages ?? []);
    expect(working.length).toBeGreaterThan(0);
    expect(working.every((m) => !m.key.startsWith('c301.'))).toBe(true);
  });

  it('reads EN 1993-1-1 with its working: each check, 6.2.9 under an axial force, every line an ec3 message', () => {
    portal(6);
    solve();
    const rows = buildSheet('en1993-1-1').groups.flatMap((g) => g.members.flatMap((m) => m.rows));
    expect(rows.every((r) => r.code === 'en-1993-1-1')).toBe(true);
    expect(rows.some((r) => r.clause === '6.2.9.1' || r.clause === '6.2.9.2')).toBe(true);
    const working = rows.flatMap((r) => r.derivationMessages ?? []);
    expect(working.length).toBeGreaterThan(0);
    expect(working.every((m) => m.key.startsWith('ec3.'))).toBe(true);
  });

  it('reads EN 1993-1-1 Cm and C1 off each combination\'s diagram: end moments on a column, load on the beam', () => {
    portal(6);
    solve();
    const groups = buildSheet('en1993-1-1').groups;
    const param = (g: (typeof groups)[number], key: string, p: string): number[] => g.members
      .flatMap((m) => m.rows.flatMap((r) => r.derivationMessages ?? []))
      .filter((m) => m.key === key).map((m) => Number((m.params as Record<string, unknown>)[p]));
    const column = groups.find((g) => g.role === 'column')!, beam = groups.find((g) => g.role === 'beam')!;
    const cmy = param(column, 'ec3.i.cm', 'Cmy');
    expect(cmy.length).toBeGreaterThan(0);
    expect(cmy.every((v) => v >= 0.4 && v < 1)).toBe(true);
    const c1 = param(column, 'ec3.m.mcr', 'C1'), c2 = param(column, 'ec3.m.mcr', 'C2');
    expect(c1.every((v) => v > 1)).toBe(true);
    expect(c2.every((v) => v === 0)).toBe(true);
    const beamC1 = param(beam, 'ec3.m.mcr', 'C1'), beamC2 = param(beam, 'ec3.m.mcr', 'C2');
    expect(beamC1.every((v) => v === 1)).toBe(true);
    expect(beamC2.every((v) => v === 1)).toBe(true);
  });

  it('reads the same members under AISC 360 and EN 1993-1-1, each with its own clauses', () => {
    portal(6);
    solve();
    for (const [code, clause] of [['aisc360-22', /^(D|E|F|G|H)/], ['en1993-1-1', /^6\./]] as const) {
      const sheet = buildSheet(code);
      const rows = sheet.groups.flatMap((g) => g.members.flatMap((m) => m.rows));
      expect(rows.length, code).toBeGreaterThan(0);
      expect(rows.every((r) => clause.test(r.clause ?? '')), code).toBe(true);
    }
  });

  it('a profile changed in the sheet leaves it out of date until it is solved and checked again', () => {
    portal(6);
    solve();
    steelSheets.verify();
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    const list = steelSheets.candidates(beam);
    expect(list[0]!.profile.weight).toBeLessThanOrEqual(list[list.length - 1]!.profile.weight);
    steelSheets.changeProfile(beam, list[list.length - 1]!.profile);
    expect(steelSheets.outOfDate).toBe(true);
    expect(steelSheets.manual).toHaveLength(1);
    expect(steelSheets.candidates(beam)).toEqual([]);
    expect(solve()).toBe(true);
    steelSheets.verify();
    expect(steelSheets.outOfDate).toBe(false);
    expect(steelSheets.manual).toHaveLength(0);
  });

  it('keeps the code with the project', () => {
    portal();
    expect(steelSheetCode()).toBe('cirsoc301-2018');
    steelSheets.setCode('en1993-1-1');
    expect(designData().steelSheets?.code).toBe('en1993-1-1');
    expect(steelSheets.code).toBe('en1993-1-1');
  });
});
