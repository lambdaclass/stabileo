import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { refusedPlans } from '../rc-plans-export';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import type { SheetRows } from '../rc-sheets.svelte';
import { columnStack, level } from '../../rc-sheets/plans/__tests__/fixtures';

const rowsOf = (failing: readonly string[], adopted = false): SheetRows => {
  const { plan, rows } = level();
  const slab = rows.map((r) => (failing.includes(r.key) ? { ...r, status: 'fail' as const, isAdopted: adopted } : { ...r, status: 'ok' as const }));
  return { beam: [], line: [], column: columnStack(), slab, slabPlan: [{ ...plan, panels: plan.panels.map((p) => ({ ...p, status: failing.includes(p.key) ? 'fail' as const : 'ok' as const })) }], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
};
const only = (rows: SheetRows, key: string) => rows.slabPlan.flatMap((p) => p.packages).filter((pk) => pk.panels.length === 1 && pk.panels[0] === key);
const shared = (rows: SheetRows) => rows.slabPlan.flatMap((p) => p.packages).filter((pk) => pk.panels.includes('L1') && pk.panels.includes('L2'));
const slabMarks = (rows: SheetRows) => sheetsSchedule(rows).rows.filter((r) => r.family === 'slab');

beforeEach(() => { modelStore.clear(); });

describe('a slab panel whose proposal does not verify is not built from', () => {
  it('is named as not drawn and its own packages are left out of the plans and the schedule', () => {
    const all = rowsOf([]), refused = rowsOf(['L1']);
    expect(only(all, 'L1').length).toBeGreaterThan(0);
    expect(unverifiedRows(refused).map((r) => r.name)).toEqual(['L1']);
    expect(refusedPlans(refused, { families: ['slab'], levels: null })).toEqual(['L1']);
    const built = verifiedRows(refused);
    expect(only(built, 'L1')).toEqual([]);
    expect(only(built, 'L2')).toEqual(only(all, 'L2'));
    expect(shared(built)).toEqual(shared(all));
    expect(built.slab.map((r) => r.key)).toEqual(['L2']);
    expect(slabMarks(refused).length).toBeLessThan(slabMarks(all).length);
    expect(slabMarks(refused).length).toBeGreaterThan(0);
  });

  it('keeps every package when the panel is verified or its bars were set by hand', () => {
    const all = rowsOf([]);
    expect(verifiedRows(all)).toBe(all);
    expect(unverifiedRows(rowsOf(['L1'], true))).toEqual([]);
    expect(only(verifiedRows(rowsOf(['L1'], true)), 'L1')).toEqual(only(rowsOf([]), 'L1'));
  });
});
