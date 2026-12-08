import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull, type SteelProfile } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { adoptProposals, fixFailing } from '../fix';
import { proposalFor } from '../proposals';
import { piecesCsv, cutListCsv, steelSheetsWorkbook } from '../export';
import { cutList } from '../cut-list';
import { cutSettings, proposalCriteria, setCutSettings } from '../../store/steel-sheets.svelte';
import { migrateDesignData } from '../../model/design-data';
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

  it('corrects the failing groups round after round, as one undo step, until every group passes', async () => {
    const { beam } = portal();
    solve();
    const undo = historyStore.undoCount;
    const run = await fixFailing('cirsoc301-2018', async () => solve());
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

  it('stops and says so when the family has nothing that passes', async () => {
    portal();
    modelStore.addDistributedLoad3D([...modelStore.elements.keys()][2]!, 0, 0, -5000, -5000);
    solve();
    const run = await fixFailing('cirsoc301-2018', async () => solve());
    expect(run.stopped).toBe('noCandidate');
    expect(run.stuck.length).toBeGreaterThan(0);
  });

  it('reads AISC 360-22 through the app checker: its own numbering and its working in the a360 namespace', () => {
    portal(6);
    solve();
    const all = buildSheet('aisc360-22').groups.flatMap((g) => g.members.flatMap((m) => m.rows));
    expect(all.some((r) => r.code === 'serviceability' && r.titleKey === 'steelSheet.check.deflection')).toBe(true);
    const rows = all.filter((r) => r.code !== 'serviceability');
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
    const rows = buildSheet('en1993-1-1').groups.flatMap((g) => g.members.flatMap((m) => m.rows.filter((r) => r.code !== 'serviceability')));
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
      const rows = sheet.groups.flatMap((g) => g.members.flatMap((m) => m.rows.filter((r) => r.code !== 'serviceability')));
      expect(rows.length, code).toBeGreaterThan(0);
      expect(rows.every((r) => clause.test(r.clause ?? '')), code).toBe(true);
    }
  });

  it('a profile changed in the sheet leaves it out of date until it is solved and checked again', async () => {
    portal(6);
    solve();
    await steelSheets.verify();
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    const list = steelSheets.candidates(beam);
    expect(list[0]!.profile.weight).toBeLessThanOrEqual(list[list.length - 1]!.profile.weight);
    steelSheets.changeProfile(beam, list[list.length - 1]!.profile);
    expect(steelSheets.outOfDate).toBe(true);
    expect(steelSheets.manual).toHaveLength(1);
    expect(steelSheets.candidates(beam)).toEqual([]);
    await steelSheets.recalculate();
    expect(steelSheets.error).toBeNull();
    expect(steelSheets.outOfDate).toBe(false);
    expect(steelSheets.manual).toHaveLength(0);
  });

  it('reads the portal by its pieces: two columns and one beam, each with its members, weight and verdict', () => {
    const { beam, cols } = portal();
    solve();
    const sheet = buildSheet('cirsoc301-2018');
    expect(sheet.pieces.map((p) => [p.role, p.index, p.elementIds])).toEqual([['column', 1, [cols[0]]], ['column', 2, [cols[1]]], ['beam', 1, [beam]]]);
    const b = sheet.pieces.find((p) => p.role === 'beam')!;
    expect(b.verdict).toBe('fail');
    expect(b.kgPerM).toBe(PROFILE_FAMILIES.IPE[0]!.weight);
    expect(b.length).toBeCloseTo(6, 9);
    expect(b.cutLength).toBeCloseTo(6 - PROFILE_FAMILIES.IPE[0]!.h / 1000, 6);
    expect(b.groupKey).toBe(sheet.groups.find((g) => g.role === 'beam')!.key);
    portal(PROFILE_FAMILIES.IPE.length - 1);
    solve();
    const proven = buildSheet('cirsoc301-2018').pieces.flatMap((p) => p.members).filter((m) => m.proven);
    expect(proven.length).toBeGreaterThan(0);
    for (const m of proven) { expect(m.proven!.lower).toBeLessThanOrEqual(m.proven!.upper); expect(m.proven!.upper).toBeLessThan(1); expect(m.verdict).not.toBe('fail'); }
  });

  it('proposes a heavier profile for a failing group and a lighter one for an oversized group, each passing', () => {
    portal();
    solve();
    const light = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'beam')!;
    const up = proposalFor('cirsoc301-2018', light)!;
    expect(up.kind).toBe('change');
    if (up.kind !== 'change') return;
    expect(up.profile.weight).toBeGreaterThan(light.profile!.weight);
    expect(up.deltaKg).toBeGreaterThan(0);
    expect(up.ratio!).toBeLessThanOrEqual(1);
    portal(PROFILE_FAMILIES.IPE.length - 1);
    solve();
    const heavy = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'beam')!;
    const down = proposalFor('cirsoc301-2018', heavy)!;
    expect(down.kind).toBe('change');
    if (down.kind === 'change') expect(down.deltaKg).toBeLessThan(0);
  });

  it('adopts the proposals of an oversized portal as one undo step, and every group still passes after solving again', async () => {
    portal(PROFILE_FAMILIES.IPE.length - 1);
    solve();
    const first = buildSheet('cirsoc301-2018');
    const picks = new Map<string, SteelProfile>();
    for (const g of first.groups) { const p = proposalFor('cirsoc301-2018', g); if (p?.kind === 'change') picks.set(g.key, p.profile); }
    expect(picks.size).toBeGreaterThan(0);
    const before = first.pieces.reduce((s, p) => s + p.kgPerM * p.length, 0);
    const undo = historyStore.undoCount;
    const run = await adoptProposals('cirsoc301-2018', async () => solve(), picks);
    expect(run.stopped).toBe('verified');
    expect(run.changes.every((c) => c.round > 1 || c.deltaKg < 0)).toBe(true);
    expect(run.sheet.counts.fail).toBe(0);
    expect(run.sheet.pieces.reduce((s, p) => s + p.kgPerM * p.length, 0)).toBeLessThan(before);
    expect(historyStore.undoCount).toBe(undo + 1);
  });

  it('writes a family and the cut list as CSV, and keeps the cut settings with the project', () => {
    portal();
    solve();
    const sheet = buildSheet('cirsoc301-2018');
    const t = (k: string) => k;
    const csv = piecesCsv(sheet.pieces, 'beam', new Map(), t, (v) => `state:${v}`).split('\n');
    expect(csv).toHaveLength(2);
    expect(csv[1]).toContain(PROFILE_FAMILIES.IPE[0]!.name);
    expect(csv[1]).toMatch(/state:(ok|fail|incomplete|skipped)$/);
    setCutSettings({ waste: 0.08, stock: 6 });
    expect(cutSettings()).toMatchObject({ waste: 0.08, stock: 6 });
    const list = cutList(sheet.pieces.map((p) => ({ key: p.key, role: p.role, name: p.key, profile: p.sectionName, grade: p.gradeName, length: p.length, cutLength: p.cutLength, kgPerM: p.kgPerM, paintPerM: p.paintPerM, verdict: p.verdict })), cutSettings());
    expect(list.marks.map((m) => [m.role, m.count])).toEqual([['column', 2], ['beam', 1]]);
    expect(list.profiles[0]!.bars.map((b) => b.cuts.length)).toEqual([1, 1, 1]);
    expect(cutListCsv(list, t, (v) => v).split('\n')).toHaveLength(3);
    const book = steelSheetsWorkbook(sheet.pieces, new Map(), list, { ...cutSettings(), round: 500 }, t, (v) => v);
    expect(book.map((b) => b.name)).toEqual(['steelSheet.role.column', 'steelSheet.role.beam', 'steelSheet.tab.cut', 'steelSheet.order.title']);
    expect(book[0]!.rows).toHaveLength(3);
    expect(book[0]!.rows[1]!.at(-1)).toMatch(/^(ok|fail|incomplete|skipped)$/);
    expect(book[2]!.rows[1]!.at(-1)).toBe(list.marks[0]!.verdict);
    expect(list.marks[0]!.verdict).toBe('fail');
    expect(book[3]!.rows[1]![0]).toBe(PROFILE_FAMILIES.IPE[0]!.name);
    expect(Number(book[3]!.rows[1]!.at(-1)) % 500).toBe(0);
  });

  it('reads the proposals after a check, a group at a time, and adopts them from the store', async () => {
    portal();
    solve();
    await steelSheets.verify();
    await vi.waitFor(() => expect(steelSheets.proposing).toBeNull(), { timeout: 20000 });
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    expect(steelSheets.proposals.get(beam.key)?.kind).toBe('change');
    await steelSheets.adopt([beam.key]);
    expect(steelSheets.fix?.stopped).toBe('verified');
    expect(steelSheets.sheet!.pieces.find((p) => p.role === 'beam')!.verdict).not.toBe('fail');
  });

  it('proposes within the target ratio and the depth limit, and keeps both with the project', () => {
    portal();
    solve();
    const beam = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'beam')!;
    const plain = proposalFor('cirsoc301-2018', beam)!;
    const reserved = proposalFor('cirsoc301-2018', beam, { target: 0.8 })!;
    expect(plain.kind === 'change' && reserved.kind === 'change').toBe(true);
    if (plain.kind !== 'change' || reserved.kind !== 'change') return;
    expect(reserved.ratio!).toBeLessThanOrEqual(0.8);
    expect(reserved.profile.weight).toBeGreaterThanOrEqual(plain.profile.weight);
    expect(proposalFor('cirsoc301-2018', beam, { maxDepth: plain.profile.h - 1 })?.kind).not.toBe('keep');
    const capped = proposalFor('cirsoc301-2018', beam, { maxDepth: plain.profile.h - 1 })!;
    if (capped.kind === 'change') expect(capped.profile.h).toBeLessThan(plain.profile.h);
    steelSheets.setCriteria({ target: 0.85, maxDepth: 400 });
    expect(proposalCriteria()).toEqual({ target: 0.85, maxDepth: 400, builtUp: false, gapMm: 10 });
    steelSheets.setCriteria({ maxDepth: 0 });
    expect(proposalCriteria()).toEqual({ target: 0.85, builtUp: false, gapMm: 10 });
    expect(migrateDesignData({ steelSheets: { code: 'aisc360-22', cut: { waste: 0.07, stock: 6 }, criteria: { target: 0.3, maxDepth: 500 } } } as never).steelSheets)
      .toEqual({ code: 'aisc360-22', cut: { waste: 0.07, stock: 6 }, criteria: { maxDepth: 500 } });
  });

  it('adopts for a failing group whose proposal is not read yet, finding it then', async () => {
    portal();
    solve();
    await steelSheets.verify();
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    expect(steelSheets.proposals.has(beam.key)).toBe(false);
    await steelSheets.adopt([beam.key]);
    expect(steelSheets.fix?.stopped).toBe('verified');
    expect(steelSheets.fix!.changes[0]!.round).toBe(1);
    expect(steelSheets.sheet!.pieces.find((p) => p.role === 'beam')!.verdict).not.toBe('fail');
  });

  it('keeps the code with the project', async () => {
    portal();
    expect(steelSheetCode()).toBe('cirsoc301-2018');
    await steelSheets.setCode('en1993-1-1');
    expect(designData().steelSheets?.code).toBe('en1993-1-1');
    expect(steelSheets.code).toBe('en1993-1-1');
  });
});
