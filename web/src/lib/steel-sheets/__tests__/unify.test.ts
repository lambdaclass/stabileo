import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull, profileByName } from '../../data/steel-profiles';
import { familyByWeight } from '../../engine/steel/profile-optimise';
import { buildSheet } from '../sheet';
import { checkerFor, joinTrials, trialOn } from '../checkers';
import { partition, unifySteps, DEFAULT_UNIFY, type UnifyCriteria, type UnifyPlan } from '../unify';
import { applyUnify } from '../fix';
import { proposalFor, unevaluated } from '../proposals';
import { steelSheets } from '../../store/steel-sheets.svelte';
import type { SteelSheetCode } from '../codes';

function solve(): boolean {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') return false;
  resultsStore.setResults3D(r);
  return true;
}

/**
 * Three 12 m Pratt trusses 1.5 m deep on 5 m columns, 6 m apart, tied by beams at the column heads
 * and the truss top-chord nodes (purlins). Every member starts heavy: IPE 330 columns, IPE 240
 * chords and beams, IPE 160 web, so the plan has steel to save. The load is on the top chords.
 */
function sheds() {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const sec = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
  const col = sec('IPE 330'), chord = sec('IPE 240'), web = sec('IPE 160');
  const mat = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const put = (a: number, b: number, s: number) => { const id = modelStore.addElement(a, b, 'frame'); modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, mat); return id; };
  const tops: number[][] = [];
  for (let f = 0; f < 3; f++) {
    const y = 6 * f;
    const base = [modelStore.addNode(0, y, 0), modelStore.addNode(12, y, 0)];
    const bot = Array.from({ length: 7 }, (_, i) => modelStore.addNode(2 * i, y, 5));
    const top = Array.from({ length: 7 }, (_, i) => modelStore.addNode(2 * i, y, 6.5));
    tops.push(top);
    put(base[0]!, bot[0]!, col); put(base[1]!, bot[6]!, col);
    for (const b of base) modelStore.addSupport(b, 'fixed3d');
    for (let i = 0; i < 6; i++) {
      put(bot[i]!, bot[i + 1]!, chord);
      const t = put(top[i]!, top[i + 1]!, chord);
      modelStore.addDistributedLoad3D(t, 0, 0, -6, -6);
    }
    for (let i = 0; i <= 6; i++) put(bot[i]!, top[i]!, web);
    for (let i = 0; i < 6; i++) put(i < 3 ? bot[i]! : bot[i + 1]!, i < 3 ? top[i + 1]! : top[i]!, web);
  }
  for (let f = 0; f < 2; f++) for (let i = 0; i <= 6; i++) put(tops[f]![i]!, tops[f + 1]![i]!, web);
  historyStore.clear();
}

const drainPlan = (code: SteelSheetCode, criteria: UnifyCriteria = DEFAULT_UNIFY): UnifyPlan => {
  const it = unifySteps(code, buildSheet(code), criteria);
  for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
};

describe('the cheapest split of a set into a few profiles', () => {
  const w = (r: number) => [10, 13, 16, 20, 25, 31][r]!;
  const brute = (items: Array<{ rank: number; length: number }>, k: number) => {
    let best = Infinity;
    const n = items.length;
    const go = (start: number, left: number, cost: number) => {
      if (start === n) { best = Math.min(best, cost); return; }
      if (left === 0) return;
      let len = 0;
      for (let j = start; j < n; j++) { len += items[j]!.length; go(j + 1, left - 1, cost + w(items[j]!.rank) * len); }
    };
    go(0, k, 0);
    return best;
  };

  it('is the brute force optimum for every count of profiles', () => {
    const items = [{ rank: 0, length: 4 }, { rank: 1, length: 2 }, { rank: 1, length: 6 }, { rank: 3, length: 1 }, { rank: 4, length: 5 }, { rank: 5, length: 2 }];
    for (let k = 1; k <= 6; k++) expect(partition(items, k, w).cost).toBeCloseTo(brute(items, k), 9);
  });
});

describe('profiles unified across the structure', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  for (const code of ['cirsoc301-2018', 'aisc360-22'] as SteelSheetCode[]) {
    it(`${code}: gives each function a few profiles, each of which passes every piece it takes`, () => {
      sheds();
      expect(solve()).toBe(true);
      const sheet = buildSheet(code);
      const plan = drainPlan(code);
      const kinds = plan.sets.map((s) => s.kind);
      expect(kinds).toEqual(expect.arrayContaining(['column', 'chordTop', 'chordBottom', 'post', 'diagonal', 'secondary']));
      for (const set of plan.sets) {
        expect(set.bins.length).toBeLessThanOrEqual(DEFAULT_UNIFY.maxPerSet);
        const kg = set.bins.reduce((s, b) => s + b.kg, 0);
        if (set.bins.length < DEFAULT_UNIFY.maxPerSet && set.stuck.length === 0) expect(kg).toBeLessThanOrEqual(set.optimumKg * (1 + DEFAULT_UNIFY.extra) + 1e-6);
        for (const b of set.bins) {
          const t = trialOn(checkerFor(code).prepare(b.elementIds)!, b.profile)!;
          expect(t.verdict).not.toBe('fail');
          expect(t.ratio).toBeLessThanOrEqual(1);
        }
      }
      const byKey = new Map(sheet.pieces.map((p) => [p.key, p]));
      for (const set of plan.sets) for (const b of set.bins) for (const k of b.pieces) {
        const p = byKey.get(k)!;
        if (p.members.some(unevaluated)) expect(b.profile.weight).toBeGreaterThanOrEqual(p.profile!.weight);
      }
      expect(plan.totals.unifiedKg).toBeLessThan(plan.totals.currentKg);
      expect(plan.totals.profilesAfter).toBeLessThanOrEqual(plan.sets.length * DEFAULT_UNIFY.maxPerSet);
    });
  }

  it('tries every member with its own steel when pieces of two grades are read together', () => {
    sheds();
    const s355 = modelStore.addMaterial({ name: 'S355', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 490 } as never);
    const cols = [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.name === 'IPE 330').map((e) => e.id);
    modelStore.updateElementMaterial(cols[0]!, s355);
    expect(solve()).toBe(true);
    const [a, b] = [cols[0]!, cols[2]!];
    for (const code of ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1'] as SteelSheetCode[]) {
      const c = checkerFor(code);
      for (const name of ['IPE 200', 'IPE 330']) {
        const p = profileByName(name)!;
        const both = trialOn(c.prepare([a, b])!, p)!;
        const each = joinTrials(trialOn(c.prepare([a])!, p)!, trialOn(c.prepare([b])!, p)!);
        expect(both.ratio, `${code} ${name}`).toBeCloseTo(each.ratio, 9);
        expect(both.verdict, `${code} ${name}`).toBe(each.verdict);
        expect(c.prepare([a, b])!.mayPass(p), `${code} ${name}`).toBe(c.prepare([a])!.mayPass(p) && c.prepare([b])!.mayPass(p));
      }
    }
  });

  it('merges top and bottom chords, and posts with diagonals, when asked', () => {
    sheds();
    solve();
    const plan = drainPlan('aisc360-22', { ...DEFAULT_UNIFY, maxPerSet: 1, chordsTogether: true, webTogether: true });
    const kinds = plan.sets.map((s) => s.kind);
    expect(kinds).toContain('chords');
    expect(kinds).toContain('web');
    expect(kinds).not.toContain('chordTop');
    expect(kinds).not.toContain('post');
    expect(plan.sets.every((s) => s.bins.length <= 1)).toBe(true);
  });

  it('applies the plan, solves again and keeps every set standing, as one undo step', async () => {
    sheds();
    solve();
    const plan = drainPlan('aisc360-22', { ...DEFAULT_UNIFY, maxPerSet: 1 });
    const undo = historyStore.undoCount;
    const run = await applyUnify('aisc360-22', async () => solve(), plan);
    expect(['verified', 'noCandidate']).toContain(run.stopped);
    expect(run.changes.length).toBeGreaterThan(0);
    expect(run.sheet.counts.fail).toBe(0);
    expect(historyStore.undoCount).toBe(undo + 1);
    for (const set of plan.sets) {
      const names = new Set(set.bins.flatMap((b) => b.elementIds).map((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name));
      expect(names.size).toBeLessThanOrEqual(1);
    }
    historyStore.undo();
    expect(modelStore.sections.get(modelStore.elements.get(plan.sets[0]!.bins[0]!.elementIds[0]!)!.sectionId)!.name).not.toBe(undefined);
  });

  it('the store reads the plan while the page is idle and applies it', async () => {
    sheds();
    solve();
    await steelSheets.setCode('aisc360-22');
    await steelSheets.verify();
    steelSheets.setUnifyCriteria({ maxPerSet: 1 });
    steelSheets.planUnify();
    const end = Date.now() + 60_000;
    while (!steelSheets.unify?.plan) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 10)); }
    expect(steelSheets.unify.plan.sets.length).toBeGreaterThan(3);
    await steelSheets.applyUnify();
    expect(steelSheets.fix).not.toBeNull();
    expect(steelSheets.outOfDate).toBe(false);
    expect(steelSheets.sheet!.counts.fail).toBe(0);
  });

  it('a bulk profile goes on the picked pieces only, solved and checked again as one undo step', async () => {
    sheds();
    solve();
    await steelSheets.verify();
    const webs = steelSheets.sheet!.pieces.filter((p) => p.fn === 'diagonal').slice(0, 3);
    const ids = webs.flatMap((p) => p.elementIds);
    const others = steelSheets.sheet!.pieces.filter((p) => p.fn === 'diagonal').slice(3).flatMap((p) => p.elementIds);
    const undo = historyStore.undoCount;
    await steelSheets.assignProfile(ids, profileByName('IPE 200')!);
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(ids.every((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name === 'IPE 200')).toBe(true);
    expect(others.every((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name === 'IPE 160')).toBe(true);
    expect(steelSheets.outOfDate).toBe(false);
  });

  it('never proposes a lighter profile for a group with a limit state its data left unevaluated', () => {
    sheds();
    solve();
    const sheet = buildSheet('aisc360-22');
    for (const g of sheet.groups) {
      if (!g.profile || !g.members.some(unevaluated)) continue;
      const p = proposalFor('aisc360-22', g);
      if (p?.kind === 'change') expect(p.profile.weight).toBeGreaterThanOrEqual(g.profile.weight);
    }
    expect(familyByWeight('IPE').length).toBe(PROFILE_FAMILIES.IPE.length);
  });
});
