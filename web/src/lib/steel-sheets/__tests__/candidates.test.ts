import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor, trialOn } from '../checkers';
import { worstFirst } from '../proposals';
import { nearestFirst, steelSheets, type CandidateReading } from '../../store/steel-sheets.svelte';
import type { SteelSheetCode } from '../codes';

function solve(): boolean {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') return false;
  resultsStore.setResults3D(r);
  return true;
}

/** A fixed portal of IPE 200 whose beam is split in three, under a load an IPE 200 nearly carries. */
function portal() {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = PROFILE_FAMILIES.IPE.find((x) => x.name === 'IPE 200')!;
  const sid = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 4), modelStore.addNode(2, 0, 4), modelStore.addNode(4, 0, 4), modelStore.addNode(6, 0, 4), modelStore.addNode(6, 0, 0)];
  const ids = [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[1]!, n[2]!, 'frame'), modelStore.addElement(n[2]!, n[3]!, 'frame'), modelStore.addElement(n[3]!, n[4]!, 'frame'), modelStore.addElement(n[5]!, n[4]!, 'frame')];
  for (const id of ids) { modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(n[0]!, 'fixed3d');
  modelStore.addSupport(n[5]!, 'fixed3d');
  for (const id of ids.slice(1, 4)) modelStore.addDistributedLoad3D(id, 0, 0, -12, -12);
}

const until = async (ok: () => boolean, ms = 20_000) => {
  const end = Date.now() + ms;
  while (!ok()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)); }
};

describe('the profile picker reads its candidates without holding the page', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  for (const code of ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1'] as SteelSheetCode[]) {
    it(`${code}: lists the family at once, then gives each profile what the whole check gives it`, { timeout: 120_000 }, async () => {
      portal();
      expect(solve()).toBe(true);
      await steelSheets.setCode(code);
      await steelSheets.verify();
      const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
      const first = steelSheets.candidates(beam);
      expect(first.length).toBeGreaterThan(10);
      expect(first.every((c) => c.reading === undefined)).toBe(true);
      steelSheets.readCandidates(beam);
      await until(() => steelSheets.candidates(beam).every((c) => c.reading), 60_000);
      const g = checkerFor(code).prepare(worstFirst(beam))!;
      for (const c of steelSheets.candidates(beam)) {
        const r = c.reading as CandidateReading;
        const full = trialOn(g, c.profile);
        if ('over' in r) { expect(g.mayPass(c.profile)).toBe(false); continue; }
        expect('trial' in r).toBe(true);
        if (!('trial' in r)) continue;
        if (r.atLeast) {
          expect(r.trial.ratio).toBeGreaterThan(1);
          expect(full!.ratio).toBeGreaterThanOrEqual(r.trial.ratio - 1e-12);
        } else {
          expect(r.trial.verdict).toBe(full!.verdict);
          expect(r.trial.ratio).toBeCloseTo(full!.ratio, 10);
        }
      }
      expect(steelSheets.candidates(beam).some((c) => c.reading && 'trial' in c.reading && !c.reading.atLeast && c.reading.trial.ratio <= 1)).toBe(true);
    });
  }

  it('reads the profiles next to the group own first', () => {
    const names = (xs: { name: string }[]) => xs.map((x) => x.name);
    expect(names(nearestFirst([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }, { name: 'e' }], 'c'))).toEqual(['c', 'd', 'b', 'e', 'a']);
    expect(names(nearestFirst([{ name: 'a' }, { name: 'b' }], 'z'))).toEqual(['a', 'b']);
  });

  it('stops when its picker goes, and drops what it had read of a family not finished', async () => {
    portal();
    solve();
    await steelSheets.verify();
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    steelSheets.readCandidates(beam);
    await until(() => steelSheets.candidates(beam).some((c) => c.reading));
    steelSheets.stopCandidates(beam.key);
    expect(steelSheets.candidates(beam).every((c) => c.reading === undefined)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(steelSheets.candidates(beam).every((c) => c.reading === undefined)).toBe(true);
  });

  it('keeps a family read to the end for the sheet on screen, and drops it with a new check', async () => {
    portal();
    solve();
    await steelSheets.verify();
    const beam = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    steelSheets.readCandidates(beam);
    await until(() => steelSheets.candidates(beam).every((c) => c.reading));
    steelSheets.stopCandidates(beam.key);
    expect(steelSheets.candidates(beam).every((c) => c.reading)).toBe(true);
    await steelSheets.verify();
    const again = steelSheets.sheet!.groups.find((g) => g.role === 'beam')!;
    expect(steelSheets.candidates(again).every((c) => c.reading === undefined)).toBe(true);
  });
});
