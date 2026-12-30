import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore } from '..';
import { clearSheets, currentSheetRows, designSheets, refreshSheetEdits, sheetsRun } from '../rc-sheets-view.svelte';
import { rcSheetsData, redesignerOf, setAdopted, setAdoptedOn } from '../rc-sheets.svelte';
import { applyUnify, dropUnify, planUnify, sheetsUnify, toGiveBack } from '../rc-sheets-unify.svelte';
import { barsKey, unifyItems } from '../../rc-sheets/unify';
import { verifies } from '../../rc-sheets/types';
import { solveExample } from './rc-proposals-verify';

const statuses = () => {
  const r = sheetsRun.rows!;
  return new Map([...r.line, ...r.beam, ...r.column, ...r.slab, ...r.wall, ...r.punching, ...r.footing].map((x) => [x.key, x.status] as const));
};

describe('like members of a building on one arrangement', () => {
  beforeAll(async () => {
    await solveExample('rc-design-frame');
    await designSheets();
  }, 120_000);
  afterAll(() => { dropUnify(); clearSheets(); });

  it('proposes fewer kinds, saves nothing until adopted, and every row that verified still does', async () => {
    const rows = sheetsRun.rows!;
    const before = statuses(), saved = JSON.stringify(rcSheetsData().adopted), redo = redesignerOf(rows.column[0]!.key);
    sheetsUnify.setExtra(0.3);
    expect(await planUnify(rows)).toBe('done');
    const plan = sheetsUnify.plan!;
    expect(plan.after.kinds).toBeLessThan(plan.before.kinds);
    expect(plan.changed).toBeGreaterThan(0);
    expect(JSON.stringify(rcSheetsData().adopted)).toBe(saved);
    expect(sheetsRun.rows).toBe(rows);
    expect(redesignerOf(rows.column[0]!.key)).toBe(redo);

    expect(applyUnify()).toBe(true);
    await refreshSheetEdits();
    const after = statuses();
    for (const [key, was] of before) if (verifies(was)) expect(verifies(after.get(key)!), key).toBe(true);
    const adopted = new Map(unifyItems(sheetsRun.rows!, new Set()).map((it) => [it.key, barsKey(it.own)]));
    for (const x of plan.types) for (const it of x.items) expect(adopted.get(it.key), it.name).toBe(barsKey(x.adopted));
    expect(currentSheetRows(sheetsRun.rows!)).toBe(true);
    expect(rcSheetsData().edited ?? []).toEqual([]);
  }, 180_000);

  it('is one undo step', async () => {
    historyStore.undo();
    await refreshSheetEdits();
    expect(Object.keys(rcSheetsData().adopted)).toEqual([]);
    expect(modelStore.elements.size).toBeGreaterThan(0);
  }, 60_000);

  it('leaves the bars set by hand, and cannot be adopted once the rows changed', async () => {
    const mine = sheetsRun.rows!.column[0]!;
    setAdopted(mine.key, { ...mine.adopted, corner: 25 });
    await refreshSheetEdits();
    expect(await planUnify(sheetsRun.rows!)).toBe('done');
    expect(sheetsUnify.plan!.adopted[mine.key]).toBeUndefined();
    setAdopted(mine.key, null);
    expect(applyUnify()).toBe(false);
    await refreshSheetEdits();
  }, 180_000);

  it('the same bars set on several rows are one undo step, and stay as set by hand', async () => {
    const [a, b] = sheetsRun.rows!.column;
    const bars = { ...a!.adopted, corner: 25 };
    setAdoptedOn([a!.key, b!.key], bars);
    await refreshSheetEdits();
    for (const k of [a!.key, b!.key]) expect(sheetsRun.rows!.column.find((r) => r.key === k)!.adopted.corner).toBe(25);
    expect([...rcSheetsData().edited!].sort()).toEqual([a!.key, b!.key].sort());
    historyStore.undo();
    await refreshSheetEdits();
    expect(rcSheetsData().edited ?? []).toEqual([]);
    expect(sheetsRun.rows!.column[0]!.adopted.corner).toBe(a!.adopted.corner);
  }, 60_000);

  it('stops where it is asked to, with nothing left behind', async () => {
    const run = planUnify(sheetsRun.rows!);
    dropUnify();
    expect(await run).toBe('stopped');
    expect(sheetsUnify.plan).toBeNull();
    expect(sheetsUnify.progress).toBeNull();
  });

  it('gives back the member that fails, else those changed on its storey, else all', () => {
    const it = (key: string, level: string) => ({ key, level, name: key, family: 'column' as const, set: 's', own: {} as never, cost: () => 0 });
    const changed = [it('a', 'L1'), it('b', 'L1'), it('c', 'L2')];
    const broken = (key: string, level: string) => [{ key, level, status: 'fail' as const }];
    expect([...toGiveBack(broken('a', 'L1'), changed)]).toEqual(['a']);
    expect([...toGiveBack(broken('joint', 'L1'), changed)]).toEqual(['a', 'b']);
    expect([...toGiveBack(broken('footing', 'F'), changed)]).toEqual(['a', 'b', 'c']);
  });
});

describe('the extra admitted', () => {
  beforeAll(async () => {
    await solveExample('rc-qa-diagnostic');
    await designSheets();
  }, 120_000);
  afterAll(() => { dropUnify(); clearSheets(); });

  it('never gives fewer shared bars for admitting more', async () => {
    const kinds: number[] = [];
    for (const extra of [0.1, 0.2, 0.5]) {
      sheetsUnify.setExtra(extra);
      expect(await planUnify(sheetsRun.rows!)).toBe('done');
      kinds.push(sheetsUnify.plan!.after.kinds);
    }
    expect(kinds[0]).toBeLessThan(sheetsUnify.plan!.before.kinds);
    expect(kinds[1]).toBeLessThanOrEqual(kinds[0]!);
    expect(kinds[2]).toBeLessThanOrEqual(kinds[1]!);
  }, 180_000);
});
