/**
 * An Indian purlin (Pentaka C 180×100×30×3,2, 4 m simply supported,
 * Fy 210 MPa) on the IS 800 sheet, read to IS 801:1975 on the service combinations.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { publishCombinations3D } from '../../store/active-results';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { endMomentCb } from '../../engine/codes/argentina/cirsoc303';
import { checkerFor } from '../checkers';
import { te } from '../../i18n/engine-text';

const Q = 0.5;

function purlin(combos: Array<{ name: string; purpose?: 'service'; d: number; w?: number }>) {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = PROFILE_FAMILIES.PKC.find((x) => x.name === 'Pentaka C 180x100x30x3.2')!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mat = modelStore.addMaterial({ name: 'St 34', e: 203000, nu: 0.3, rho: 0, fy: 210, fu: 340 } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const id = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementSection(id, sec);
  modelStore.updateElementMaterial(id, mat);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'pinned3d');
  modelStore.toggleHinge3D(id, 'start');
  const dead = modelStore.model.loadCases[0]!.id;
  const wind = modelStore.addLoadCase('Wind', 'W');
  modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q, undefined, undefined, dead);
  modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q, undefined, undefined, wind);
  for (const c of combos) {
    const cid = modelStore.addCombination(c.name, [{ caseId: dead, factor: c.d }, ...(c.w ? [{ caseId: wind, factor: c.w }] : [])]);
    const made = modelStore.model.combinations.find((x) => x.id === cid)!;
    if (c.purpose) (made as { origin?: unknown }).origin = { purpose: c.purpose };
  }
  modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
  return id;
}

function solve() {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  if (!modelStore.model.combinations.length) return;
  const all = modelStore.solveCombinations3D(false, false);
  if (!all || typeof all === 'string') throw new Error(String(all));
  publishCombinations3D(all as never);
}

const read = (id: number) => checkerFor('is800-2007').check([id]).get(id)!;
const strong = (id: number) => read(id).rows.find((r) => r.titleKey?.startsWith('check.c303.flexureX'))!;

describe('a cold-formed purlin on the Indian steel sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('is read to IS 801 on the service combinations, not the factored ones', () => {
    const id = purlin([{ name: '1.5 D', d: 1.5 }, { name: 'D', purpose: 'service', d: 1 }]);
    solve();
    const row = strong(id);
    expect([row.code, row.edition]).toEqual(['is-801', '1975']);
    expect(row.demand!).toBeCloseTo(Q * 16 / 8, 6);
    expect(row.ratio!).toBeCloseTo(row.demand! / row.capacity!, 6);
    expect(read(id).verdict).toBe('ok');
  });

  it('takes 0.75 of the forces of a combination with wind', () => {
    const id = purlin([{ name: 'D + W', purpose: 'service', d: 1, w: 1 }]);
    solve();
    expect(strong(id).demand!).toBeCloseTo(0.75 * 2 * Q * 16 / 8, 6);
    const shear = read(id).rows.find((r) => r.titleKey === 'check.c303.flexureShear')!;
    expect(shear.derivationMessages!.map((m) => te(m)).join('\n')).toContain('0.75 × (D + W)');
  });

  it('asks for service combinations when the model has only factored ones', () => {
    const id = purlin([{ name: '1.5 D', d: 1.5 }]);
    solve();
    expect(read(id).rows).toEqual([]);
    expect(read(id).reasonKeys).toEqual(['steelSheet.reason.serviceCombinations']);
  });

  it('writes every step in the text of the language', () => {
    const id = purlin([{ name: 'D', purpose: 'service', d: 1 }]);
    solve();
    for (const row of read(id).rows) for (const m of row.derivationMessages ?? []) expect(te(m)).not.toMatch(/is801\.|c303\.|\{\w+\}/);
  });

  it('sizes a purlin with the same checks the sheet makes', () => {
    const id = purlin([{ name: 'D', purpose: 'service', d: 1 }]);
    solve();
    const profile = checkerFor('is800-2007').lightest([id], 'PKC')!;
    expect(profile).toBeTruthy();
    const trial = checkerFor('is800-2007').trial([id], profile)!;
    expect(trial.verdict).toBe('ok');
    expect(trial.ratio).toBeLessThanOrEqual(1);
  });
});

describe('Cb of IS 801 6.3', () => {
  const run = (a: number, mid: number, b: number) => endMomentCb([{ t: 0, m: a }, { t: 0.5, m: mid }, { t: 1, m: b }]);
  it('reads the ratio of the end moments, and is one when the span moment is larger', () => {
    expect(run(10, 10, 10)).toBeCloseTo(1, 12);
    expect(run(0, 5, 10)).toBeCloseTo(1.75, 12);
    expect(run(-2, 2, 10)).toBeCloseTo(1.75 + 0.21 + 0.012, 12);
    expect(run(-10, 0, 10)).toBe(2.3);
    expect(run(0, 10, 0)).toBe(1);
  });
});
