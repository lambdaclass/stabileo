import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { buildPlanExport, refusedPlans } from '../rc-plans-export';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import type { SheetRows } from '../rc-sheets.svelte';
import { columnStack, detachedFloor, tr } from '../../rc-sheets/plans/__tests__/fixtures';
import { DEFAULT_PLAN_SCALES } from '../../rc-sheets/plans/sheets';

const rowsOf = (failing: readonly string[], adopted = false): SheetRows => {
  const { plan, rows } = detachedFloor();
  const slab = rows.map((r) => (failing.includes(r.key) ? { ...r, status: 'fail' as const, isAdopted: adopted } : { ...r, status: 'ok' as const }));
  return { beam: [], line: [], column: columnStack(), slab, slabPlan: [{ ...plan, panels: plan.panels.map((p) => ({ ...p, status: failing.includes(p.key) ? 'fail' as const : 'ok' as const })) }], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
};
const packages = (rows: SheetRows) => rows.slabPlan.flatMap((p) => p.packages);
const touching = (rows: SheetRows, key: string) => packages(rows).filter((pk) => pk.panels.includes(key));
const shared = (rows: SheetRows) => packages(rows).filter((pk) => pk.panels.includes('L1') && pk.panels.includes('L2'));
const slabMarks = (rows: SheetRows) => sheetsSchedule(rows).rows.filter((r) => r.family === 'slab');
const project = { name: 'P', author: '', licence: '', date: '2026-12-02' };
const elementSheets = (rows: SheetRows, key: string) => buildPlanExport(rows, { selection: { families: [], levels: null, element: key }, format: 'A3', scales: DEFAULT_PLAN_SCALES, dxf: true, pdf: false, author: '', licence: '' }, tr, project, 'p').sheets;

beforeEach(() => { modelStore.clear(); });

describe('a slab panel whose proposal does not verify is not built from', () => {
  it('leaves out every package that reaches into it, names each panel those packages served, and keeps a detached verified panel whole', () => {
    const all = rowsOf([]), refused = rowsOf(['L1']);
    expect(touching(all, 'L1').length).toBeGreaterThan(0);
    expect(shared(all).length).toBeGreaterThan(0);
    expect(touching(all, 'L3').every((pk) => pk.panels.every((k) => k === 'L3'))).toBe(true);
    expect(unverifiedRows(refused).map((r) => r.name)).toEqual(['L1', 'L2']);
    expect(refusedPlans(refused, { families: ['slab'], levels: null })).toEqual(['L1', 'L2']);
    const built = verifiedRows(refused);
    expect(touching(built, 'L1')).toEqual([]);
    expect(touching(built, 'L2')).toEqual([]);
    expect(touching(built, 'L3')).toEqual(touching(all, 'L3'));
    expect(built.slab.map((r) => r.key)).toEqual(['L3']);
    expect(slabMarks(refused).length).toBeLessThan(slabMarks(all).length);
    expect(slabMarks(refused).length).toBeGreaterThan(0);
    expect(slabMarks(refused)).toEqual(slabMarks(rowsOf(['L1', 'L2'])));
  });

  it('draws no sheet for the element export of the unverified panel or of a panel it shares bars with', () => {
    const all = rowsOf([]), refused = rowsOf(['L1']);
    expect(elementSheets(all, 'L1')).toBeGreaterThan(0);
    expect(elementSheets(all, 'L2')).toBeGreaterThan(0);
    expect(elementSheets(refused, 'L1')).toBe(0);
    expect(elementSheets(refused, 'L2')).toBe(0);
    expect(elementSheets(refused, 'L3')).toBe(elementSheets(all, 'L3'));
    expect(elementSheets(refused, 'L3')).toBeGreaterThan(0);
  });

  it('keeps every package when the panel is verified or its bars were set by hand', () => {
    const all = rowsOf([]);
    expect(verifiedRows(all)).toBe(all);
    expect(unverifiedRows(rowsOf(['L1'], true))).toEqual([]);
    expect(touching(verifiedRows(rowsOf(['L1'], true)), 'L1')).toEqual(touching(all, 'L1'));
  });
});
