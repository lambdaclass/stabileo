import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { buildPlanExport, incompletePlans, planRows, refusedPlans } from '../rc-plans-export';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { incompleteRows, unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import type { SheetRows } from '../rc-sheets.svelte';
import { columnStack, connectedStrip, detachedFloor, fmt, level, tr } from '../../rc-sheets/plans/__tests__/fixtures';
import { planDrawings, DEFAULT_PLAN_SCALES, type PlanSelection } from '../../rc-sheets/plans/sheets';

type Floor = typeof level;
const rowsOf = (failing: readonly string[], adopted: readonly string[] = [], floor: Floor = level): SheetRows => {
  const { plan, rows } = floor();
  const slab = rows.map((r) => ({ ...r, status: failing.includes(r.key) ? 'fail' as const : 'ok' as const, isAdopted: adopted.includes(r.key) }));
  return { beam: [], line: [], column: columnStack(), slab, slabPlan: [{ ...plan, panels: plan.panels.map((p) => ({ ...p, status: failing.includes(p.key) ? 'fail' as const : 'ok' as const })) }], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
};
const packages = (rows: SheetRows) => rows.slabPlan.flatMap((p) => p.packages);
const touching = (rows: SheetRows, key: string) => packages(rows).filter((pk) => pk.panels.includes(key));
const shared = (rows: SheetRows, a: string, b: string) => packages(rows).filter((pk) => pk.panels.includes(a) && pk.panels.includes(b));
const slabMarks = (rows: SheetRows) => sheetsSchedule(rows).rows.filter((r) => r.family === 'slab');
const project = { name: 'P', author: '', licence: '', date: '2026-12-02' };
const elementSheets = (rows: SheetRows, key: string) => buildPlanExport(rows, { selection: { families: [], levels: null, element: key }, format: 'A3', scales: DEFAULT_PLAN_SCALES, dxf: true, pdf: false, author: '', licence: '' }, tr, project, 'p').sheets;
const titles = (rows: SheetRows, element?: string) => {
  const sel: PlanSelection = element ? { families: [], levels: null, element } : { families: ['slab'], levels: null };
  return planDrawings(planRows(rows, sel, []), sel, { format: 'A3', scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025', endZones: false, slabCover: 0.02, fmt, tr }).drawings.map((d) => d.title);
};

beforeEach(() => { modelStore.clear(); });

describe('a slab panel whose proposal does not verify on a connected floor', () => {
  it('leaves out only the packages that reach into it; its neighbour stays, keeps its other packages and is named incomplete', () => {
    const all = rowsOf([]), refused = rowsOf(['L1']);
    expect(shared(all, 'L1', 'L2').length).toBeGreaterThan(0);
    const own = touching(all, 'L2').filter((pk) => !pk.panels.includes('L1'));
    expect(own.length).toBeGreaterThan(0);
    expect(unverifiedRows(refused).map((r) => r.name)).toEqual(['L1']);
    expect(refusedPlans(refused, { families: ['slab'], levels: null })).toEqual(['L1']);
    expect(incompleteRows(refused).map((r) => [r.name, r.with])).toEqual([['L2', ['L1']]]);
    expect(incompletePlans(refused, { families: ['slab'], levels: null })).toEqual([{ name: 'L2', with: 'L1' }]);
    const built = verifiedRows(refused);
    expect(touching(built, 'L1')).toEqual([]);
    expect(touching(built, 'L2')).toEqual(own);
    expect(built.slab.map((r) => r.key)).toEqual(['L2']);
    expect(slabMarks(refused).length).toBeGreaterThan(0);
    expect(slabMarks(refused).length).toBeLessThan(slabMarks(all).length);
  });

  it('spreads no further than the direct neighbour along a row of panels', () => {
    const all = rowsOf([], [], connectedStrip), refused = rowsOf(['L1'], [], connectedStrip);
    expect(shared(all, 'L2', 'L3').length).toBeGreaterThan(0);
    expect(incompleteRows(refused).map((r) => r.name)).toEqual(['L2']);
    const built = verifiedRows(refused);
    expect(built.slab.map((r) => r.key)).toEqual(['L2', 'L3']);
    expect(touching(built, 'L3')).toEqual(touching(all, 'L3'));
    expect(shared(built, 'L2', 'L3')).toEqual(shared(all, 'L2', 'L3'));
  });

  it('draws the neighbour\'s element sheet and its level plan with the incomplete text, distinct from Not verified', () => {
    const all = rowsOf([]), refused = rowsOf(['L1']);
    expect(elementSheets(refused, 'L1')).toBe(0);
    expect(elementSheets(refused, 'L2')).toBeGreaterThan(0);
    const note = tr('rcSheets.incomplete', { name: 'L2', with: 'L1' });
    for (const t of [...titles(refused), ...titles(refused, 'L2')]) {
      expect(t).toContain(note);
      expect(t).not.toContain('rcSheets.fig.unverified');
    }
    expect(titles(all).some((t) => t.includes('rcSheets.incomplete'))).toBe(false);
  });

  it('keeps a hand-set panel next to a failing automatic one, and keeps every package of a failing hand-set panel', () => {
    const all = rowsOf([]);
    const handSetNeighbour = rowsOf(['L1'], ['L2']);
    expect(verifiedRows(handSetNeighbour).slab.map((r) => r.key)).toEqual(['L2']);
    expect(touching(verifiedRows(handSetNeighbour), 'L2')).toEqual(touching(all, 'L2').filter((pk) => !pk.panels.includes('L1')));
    expect(incompleteRows(handSetNeighbour).map((r) => r.name)).toEqual(['L2']);
    expect(verifiedRows(all)).toBe(all);
    expect(unverifiedRows(rowsOf(['L1'], ['L1']))).toEqual([]);
    expect(incompleteRows(rowsOf(['L1'], ['L1']))).toEqual([]);
    expect(touching(verifiedRows(rowsOf(['L1'], ['L1'])), 'L1')).toEqual(touching(all, 'L1'));
  });

  it('keeps a detached verified panel whole', () => {
    const all = rowsOf([], [], detachedFloor), refused = rowsOf(['L1'], [], detachedFloor);
    expect(touching(verifiedRows(refused), 'L3')).toEqual(touching(all, 'L3'));
    expect(incompleteRows(refused).map((r) => r.name)).toEqual(['L2']);
  });
});
