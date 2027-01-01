import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAMILY_STACKS } from '../../codes/families/stacks';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { t } from '../../i18n';
import { reviewFacts, UNREAD } from '../../ai/flow/next-step';
import { runReview } from '../../ai/flow/review-run';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { floorVibration, setFloorSettings } from '../../store/floor-vibration';
import { jointsReport, proposeAllJoints } from '../../store/joint-typology';
import { materialCheckState } from '../../store/material-check.svelte';
import { floorElements, panelElements } from '../../store/particular-elements';
import { CHECKED_SHEETS, sheetElements } from '../../store/other-sheets.svelte';
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { nbr7190Class, nbr7190Reference } from '../../engine/codes/brazil/nbr7190/classes';
import type { StepsDone } from '../concrete-review';
import { otherSheetItems, otherSheetSteps, otherSheetsToRead } from '../other-sheets-review';

function start() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); steelSheets.clear();
  regulationsStore.requestStack(FAMILY_STACKS.brazil); regulationsStore.applyPending('loadRegulation');
}

/** `count` timber posts of 6 cm under 30 kN each and a steel portal beside them, with Brazil's codes, solved as the app does. */
async function posts(count: number) {
  start();
  const wood = modelStore.addMaterial({ name: 'Eucalipto', e: 14500, nu: 0.3, rho: 7.5 } as never);
  const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 500 } as never);
  const rect = modelStore.addSection({ name: 'T', a: 0.0036, iz: 1.08e-6, iy: 1.08e-6, j: 1.85e-6, b: 0.06, h: 0.06, shape: 'rect' } as never);
  const ibeam = modelStore.addSection({ name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I' } as never);
  const dead = modelStore.loadCases[0]!.id;
  for (let k = 0; k < count; k++) {
    const foot = modelStore.addNode(k * 2, 10, 0), head = modelStore.addNode(k * 2, 10, 3), e = modelStore.addElement(foot, head, 'frame');
    modelStore.updateElementMaterial(e, wood); modelStore.updateElementSection(e, rect);
    modelStore.addSupport(foot, 'fixed3d');
    modelStore.addNodalLoad3D(head, 1, 0, -30, 0, 0, 0, dead);
  }
  const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  for (const [i, j] of [[0, 1], [1, 2], [3, 2]] as const) { const e = modelStore.addElement(n[i]!, n[j]!, 'frame'); modelStore.updateElementMaterial(e, steel); modelStore.updateElementSection(e, ibeam); }
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 5, 0, -30, 0, 0, 0, dead);
  modelStore.setMaterialDesign(wood, { timber: nbr7190Reference(nbr7190Class('nbr7190-t3-d40')!, 'sawn') });
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  return { corner: n[2]! };
}

/** Two floors of steel beams, each two bays of 8 m of secondary beams at the thirds of a 9 m main beam, with Brazil's codes. */
async function steelFloors() {
  start();
  for (const c of modelStore.loadCases.slice(1)) modelStore.removeLoadCase(c.id);
  const dead = modelStore.loadCases[0]!.id, live = modelStore.addLoadCase('L', 'L');
  const steel = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 0, fy: 345 } as never);
  const section = modelStore.addSection({ name: 'IPE 400', a: 8.45e-3, iy: 2.313e-4, iz: 1.3e-5, j: 5e-7, b: 0.18, h: 0.4, tw: 0.0086, tf: 0.0135, shape: 'I', fabrication: 'rolled' } as never);
  for (const z of [4, 8]) {
    const n = new Map<string, number>(), at = (x: number, y: number) => { const k = `${x},${y}`; if (!n.has(k)) n.set(k, modelStore.addNode(x, y, z)); return n.get(k)!; };
    const add = (p: number, q: number, load = false) => {
      const id = modelStore.addElement(p, q, 'frame');
      modelStore.updateElementMaterial(id, steel); modelStore.updateElementSection(id, section);
      if (load) { modelStore.addDistributedLoad3D(id, 0, 0, -9, -9, undefined, undefined, dead); modelStore.addDistributedLoad3D(id, 0, 0, -6, -6, undefined, undefined, live); }
    };
    for (const y of [0, 8, 16]) for (const x of [0, 3, 6]) add(at(x, y), at(x + 3, y));
    for (const x of [3, 6]) { add(at(x, 0), at(x, 8), true); add(at(x, 16), at(x, 8), true); }
    for (const x of [0, 9]) for (const y of [0, 8, 16]) modelStore.addSupport(at(x, y), 'fixed3d');
  }
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
}

function stepped() {
  const steps = otherSheetSteps(), seen: StepsDone[] = [];
  for (;;) { const r = steps.next(); if (r.done) return { seen, items: r.value }; seen.push(r.value); }
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { vi.restoreAllMocks(); steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('the other design sheets are read for the review a step at a time', () => {
  it('a few members, then a sheet, a joint or a floor a step, and it says what reading them in one go says', async () => {
    const { corner } = await posts(600);
    await steelSheets.verify();
    proposeAllJoints([corner]);
    const joints = jointsReport().length;
    expect(joints).toBeGreaterThan(1);
    const floors = new Set(steelSheets.sheet!.pieces.filter((p) => p.role === 'beam').map((p) => p.level)).size;
    expect(floors).toBe(1);
    const { seen, items } = stepped();
    const after = CHECKED_SHEETS.length + joints + floors;
    expect(seen.every((s) => s.total === 600 + after)).toBe(true);
    expect(seen.map((s) => s.done)).toEqual([0, 240, 480, ...Array.from({ length: after }, (_, k) => 600 + k)]);
    expect(items!.find((i) => i.key === 'sheet-timber-fail')!.elementIds).toHaveLength(600);
    expect(items!.some((i) => i.key.startsWith('sheet-joints-'))).toBe(true);
    expect(items).toEqual(otherSheetItems());
  }, 60_000);

  it('stops with nothing once the model is solved again between two steps, and writes no check of the results that are gone', async () => {
    await posts(300);
    const steps = otherSheetSteps();
    expect(steps.next()).toMatchObject({ done: false });
    expect(steps.next()).toMatchObject({ done: false });
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    const after = materialCheckState.results;
    expect(steps.next()).toEqual({ done: true, value: null });
    expect(materialCheckState.results).toBe(after);
    expect(after.size).toBe(0);
  }, 60_000);

  it('reads the steel floors a level a step and says the worst of them all, as their sheet does', async () => {
    await steelFloors();
    await steelSheets.verify();
    const levels = [...new Set(steelSheets.sheet!.pieces.filter((p) => p.role === 'beam').map((p) => p.level!))];
    expect(levels).toHaveLength(2);
    for (const level of levels) setFloorSettings(level, { tc: 0.08, hF: 0.06, use: 'laboratory' });
    const fail = floorVibration(steelSheets.sheet!.pieces).filter((r) => r.verdict === 'fail');
    expect(fail.map((r) => r.level).sort()).toEqual([...levels].sort());
    const { seen, items } = stepped();
    expect(seen.at(-1)).toEqual({ done: CHECKED_SHEETS.length + 1, total: CHECKED_SHEETS.length + 2 });
    const item = items!.find((i) => i.key === 'sheet-vibration-fail')!;
    expect(item.title).toContain(`(${Math.round(Math.max(...fail.map((r) => r.governing!.ratio)) * 100) / 100})`);
    for (const level of levels) expect(item.title).toContain(level);
    expect([...item.elementIds!].sort((a, b) => a - b)).toEqual(fail.flatMap((r) => r.secondaries.flat().flatMap((p) => p.elementIds)).sort((a, b) => a - b));
  }, 60_000);

  it('the floors sheet lists what it listed: the heads, the mat and the piles, then the waffle and hollow-core panels', async () => {
    await posts(2);
    const tr = (key: string) => t(key), n2 = (v: number) => v.toFixed(2);
    expect(sheetElements('floors').map((e) => e.id)).toEqual(floorElements(tr, n2).filter((x) => !x.id.startsWith('sp-')).concat(panelElements(tr, n2, ['waffle', 'hollowCore'])).map((e) => e.id));
  }, 60_000);

  it('a review cut while it reads them keeps the rest and says they were left unread; reviewed again, it reads them', async () => {
    await posts(120);
    await steelSheets.verify();
    const run = (o: Partial<Parameters<typeof runReview>[0]> = {}) => runReview({ signal: new AbortController().signal, still: () => true, tell: () => {}, sheet: steelSheets.sheet, ...o });
    const cut = new AbortController();
    let stages = 0, now = 0;
    const r = (await run({
      signal: cut.signal,
      soFar: () => { if (++stages === 3) vi.spyOn(performance, 'now').mockImplementation(() => (now += 100)); },
      tell: (n) => { if (n.stage === 'checks' && n.total) cut.abort(); },
    }))!;
    vi.restoreAllMocks();
    expect(r.items.find((i) => i.key === UNREAD.sheets)).toMatchObject({ status: 'pending', title: `${t('otherSheet.cmd')} · ${t('mat.state.none')}` });
    expect(r.items.some((i) => i.key === 'sheet-timber-fail')).toBe(false);
    expect(r.items.some((i) => i.key.startsWith('sanity-') || i.key === 'lateral')).toBe(true);
    expect(reviewFacts(r).partial).toBe(true);
    const again = (await run())!;
    expect(again.items.some((i) => i.key === UNREAD.sheets)).toBe(false);
    expect(again.items.find((i) => i.key === 'sheet-timber-fail')!.elementIds).toHaveLength(120);
    expect(reviewFacts(again).partial).toBe(false);
  }, 90_000);

  it('cut before it gets to them, it says they were left unread where the model has something for them', async () => {
    await posts(3);
    expect(otherSheetsToRead()).toBe(true);
    const cut = new AbortController();
    cut.abort();
    const r = (await runReview({ signal: cut.signal, still: () => true, tell: () => {} }))!;
    expect(r.items.some((i) => i.key === UNREAD.sheets && i.status === 'pending')).toBe(true);
    expect(materialCheckState.results.size).toBe(0);
  }, 60_000);
});
