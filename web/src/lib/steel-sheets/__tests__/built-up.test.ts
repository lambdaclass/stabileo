import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { proposalFor } from '../proposals';
import { pairOf, pairsOf, searchOrder, isPair } from '../built-up';
import { candidateSection, writeProfile } from '../../store/steel-optimise.svelte';
import { steelSheets, proposalCriteria } from '../../store/steel-sheets.svelte';

describe('pairs of angles back to back', () => {
  it('doubles an angle across the gusset: twice the area and the weight, the weak axis stiffened by the gap', () => {
    const single = PROFILE_FAMILIES.L.find((p) => p.name === 'L 51x51x7.9') ?? PROFILE_FAMILIES.L[0]!;
    const pair = pairOf(single.name, 10)!;
    expect(isPair(pair)).toBe(true);
    expect(pair.weight).toBeCloseTo(single.weight * 2, 9);
    expect(Math.abs(pair.a / (single.a * 2) - 1)).toBeLessThan(0.02);
    expect(Math.abs(pair.iy / (single.iy * 2) - 1)).toBeLessThan(0.02);
    expect(pair.iz).toBeGreaterThan(single.iz * 2);
    expect(pair.name).toContain(single.name);
    expect(pairOf(single.name, 10)).toBe(pair);
    expect(pairsOf('IPE', 10)).toEqual([]);
  });

  it('is not made of an angle whose centroid the catalogue does not give', () => {
    expect(pairOf('AISC L6x4x1/2', 10)).toBeNull();
    expect(pairsOf('AISCL', 10)).toEqual([]);
  });

  it('is tried only after every single profile of the family, and only when the project allows it', () => {
    const singles = searchOrder('L', { builtUp: false, gapMm: 10 });
    const all = searchOrder('L', { builtUp: true, gapMm: 10 });
    expect(all.slice(0, singles.length)).toEqual(singles);
    expect(all.slice(singles.length).every(isPair)).toBe(true);
    expect(searchOrder('IPE', { builtUp: true, gapMm: 10 }).some(isPair)).toBe(false);
  });

  it('is written to the model as a composed section the analysis reads as two angles, and a single profile written back drops the pair', () => {
    const pair = pairOf(PROFILE_FAMILIES.L[3]!.name, 8)!;
    const s = candidateSection(pair);
    expect(s.composition).toEqual({ profileName: pair.pair.part, arrangement: 'doubleBack', gapMm: 8 });
    expect(s.a).toBeCloseTo(pair.a * 1e-4, 9);
    modelStore.clear();
    const single = PROFILE_FAMILIES.L[3]!;
    const sid = modelStore.addSection({ name: single.name, profileFamily: single.family, ...profileToSectionFull(single) } as never);
    const id = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(3, 0, 0), 'truss');
    modelStore.updateElementSection(id, sid);
    writeProfile(sid, [id], pair, true);
    expect(modelStore.sections.get(sid)?.composition?.arrangement).toBe('doubleBack');
    writeProfile(sid, [id], single, true);
    expect(modelStore.sections.get(sid)?.composition).toBeUndefined();
    expect(modelStore.sections.get(sid)?.name).toBe(single.name);
  });
});

describe('a profile written over a whole section', () => {
  it('moves the members to a section of the model that already is that profile, and drops the one they leave', () => {
    modelStore.clear();
    const add = (name: string) => { const p = PROFILE_FAMILIES.IPE.find((q) => q.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
    const a = add('IPE 200'), b = add('IPE 240');
    const e1 = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(3, 0, 0), 'frame');
    const e2 = modelStore.addElement(modelStore.addNode(0, 0, 1), modelStore.addNode(3, 0, 1), 'frame');
    modelStore.updateElementSection(e1, a); modelStore.updateElementSection(e2, b);
    writeProfile(a, [e1], PROFILE_FAMILIES.IPE.find((q) => q.name === 'IPE 240')!, true);
    expect(modelStore.elements.get(e1)!.sectionId).toBe(b);
    expect(modelStore.sections.has(a)).toBe(false);
    expect([...modelStore.sections.values()].filter((s) => s.name.startsWith('IPE')).map((s) => s.name)).toEqual(['IPE 240']);
    writeProfile(b, [e1, e2], PROFILE_FAMILIES.IPE.find((q) => q.name === 'IPE 270')!, true);
    expect([...modelStore.sections.values()].filter((s) => s.name.startsWith('IPE')).map((s) => s.name)).toEqual(['IPE 270']);
  });
});

/** A tied truss panel: two 3 m angle chords and a diagonal pushed hard enough that no single angle of the catalogue carries it. */
function truss(force: number) {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = PROFILE_FAMILIES.L[0]!;
  const sid = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mid = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(3, 0, 0);
  const brace = modelStore.addElement(a, b, 'truss');
  modelStore.updateElementSection(brace, sid);
  modelStore.updateElementMaterial(brace, mid);
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addSupport(b, 'guidedX' as never);
  modelStore.addNodalLoad3D(b, -force, 0, 0, 0, 0, 0);
  const r = modelStore.solve3D(false, false, true);
  if (r && typeof r !== 'string') resultsStore.setResults3D(r);
  return { brace, sid };
}

describe('the typical joints declared from the sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('declared while a check runs, are read once it ends: the sheet is never stamped with what it did not read', async () => {
    const { brace } = truss(5);
    await steelSheets.verify();
    const running = steelSheets.verify();
    await steelSheets.setTypical({ role: 'brace', connection: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } });
    await running;
    await vi.waitFor(() => expect(steelSheets.busy).toBe(false), { timeout: 20000 });
    expect(steelSheets.outOfDate).toBe(false);
    const rows = steelSheets.sheet!.groups.flatMap((g) => g.members).find((m) => m.elementId === brace)!.rows;
    expect(JSON.stringify(rows.map((r) => r.derivationMessages ?? []))).not.toContain('endsMissing');
  });

  it('are one undo step each, read again at once on the same solve, and cleared by declaring none', async () => {
    const { brace } = truss(5);
    await steelSheets.verify();
    expect(steelSheets.sheet).not.toBeNull();
    const undo = historyStore.undoCount;
    await steelSheets.setTypical({ role: 'brace', connection: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } });
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(steelSheets.outOfDate).toBe(false);
    expect(modelStore.designData?.steelSheets?.connections?.brace).toEqual({ kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' });
    const rows = steelSheets.sheet!.groups[0]!.members.find((m) => m.elementId === brace)!.rows;
    expect(rows.every((r) => r.status !== 'unsupported' || !String(JSON.stringify(r.derivationMessages ?? [])).includes('endsMissing'))).toBe(true);
    await steelSheets.setTypical({ role: 'brace', connection: null });
    expect(modelStore.designData?.steelSheets?.connections).toBeUndefined();
    expect(historyStore.undoCount).toBe(undo + 2);
  });
});

describe('a brace no single angle carries', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('is proposed a pair of angles, and the pair written passes once solved again', async () => {
    const heaviest = Math.max(...PROFILE_FAMILIES.L.map((p) => p.a));
    const { brace } = truss(heaviest * 1e-4 * 235e3 * 0.9);
    await steelSheets.setTypical({ role: 'brace', connection: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } });
    await steelSheets.setTypical({ angles: { endCondition: 'concentric', connectors: 2 } });
    expect(proposalCriteria().builtUp).toBe(false);
    await steelSheets.setTypical({ angles: { endCondition: 'concentric', connectors: 2, connector: 'welded' } });
    const g = buildSheet('cirsoc301-2018').groups[0]!;
    const single = proposalFor('cirsoc301-2018', g, { ...proposalCriteria(), builtUp: false });
    expect(single?.kind).toBe('none');
    const p = proposalFor('cirsoc301-2018', g, proposalCriteria());
    expect(p?.kind).toBe('change');
    expect(isPair(p?.kind === 'change' ? p.profile : null)).toBe(true);
    if (p?.kind !== 'change') return;
    modelStore.batch(() => writeProfile(g.sectionId, [brace], p.profile, true));
    const r = modelStore.solve3D(false, false, true);
    if (r && typeof r !== 'string') resultsStore.setResults3D(r);
    const again = buildSheet('cirsoc301-2018').groups[0]!;
    expect(again.verdict).not.toBe('fail');
    expect(again.profile?.name).toBe(p.profile.name);
  });
});
