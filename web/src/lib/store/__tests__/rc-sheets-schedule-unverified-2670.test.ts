import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { fabricationIssue, scheduleBvbs, scheduleCsv, viewTable } from '../../rc-sheets/schedule/exports';
import { SCHEDULE_VIEWS } from '../../rc-sheets/schedule/views';
import type { SheetRows } from '../rc-sheets.svelte';
import { twoSpanLine } from '../../rc-sheets/plans/__tests__/fixtures';

const tr = (k: string) => k;
const MARK = 'rcSheets.fig.unverified', HEAD = 'rcSheets.bbs.verification';
const lineRows = (spanStatus: 'ok' | 'fail', isAdopted: boolean): SheetRows => {
  const { line, inLine } = twoSpanLine();
  return { beam: inLine.map((s, i) => (i === 0 ? { ...s, status: spanStatus } : { ...s, status: 'ok' as const })), line: [{ ...line, isAdopted, status: 'ok' }], column: [], slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
};
const head = { project: 'p', index: '', grade: 'B500' };

beforeEach(() => { modelStore.clear(); });

describe('the bending schedule of a hand-set line that does not verify', () => {
  it('lists its bars, each marked not verified, in every view of the CSV', () => {
    const s = sheetsSchedule(lineRows('fail', true));
    expect(s.rows.length).toBeGreaterThan(0);
    for (const view of SCHEDULE_VIEWS) {
      const table = viewTable(s, view, tr), at = table.findIndex((r) => r.includes(HEAD));
      expect(at, view).toBeGreaterThanOrEqual(0);
      const col = table[at]!.indexOf(HEAD), end = table.findIndex((r, i) => i > at && r.length === 0);
      const body = table.slice(at + 1, end).filter((r) => !r.includes('rcSheets.bbs.subtotal'));
      expect(body.length, view).toBeGreaterThan(0);
      if (view === 'element') expect(body.length).toBe(s.rows.length);
      for (const r of body) expect(r[col], `${view}: ${r.join('|')}`).toBe(MARK);
    }
    expect(scheduleCsv(s, tr)).toContain(MARK);
  });

  it('writes no bending-machine file, and says why', () => {
    const s = sheetsSchedule(lineRows('fail', true));
    expect(fabricationIssue(s)).toBe('rcSheets.bbs.unverifiedFabrication');
    expect(() => scheduleBvbs(s, head)).toThrow('rcSheets.bbs.unverifiedFabrication');
  });

  it('leaves a line that verifies, hand-set or not, unmarked and as fabricable as before', () => {
    for (const isAdopted of [true, false]) {
      const s = sheetsSchedule(lineRows('ok', isAdopted));
      expect(s.unverified).toBeUndefined();
      for (const view of SCHEDULE_VIEWS) {
        const table = viewTable(s, view, tr);
        expect(table.some((r) => r.includes(HEAD) || r.includes(MARK)), view).toBe(false);
      }
      expect(fabricationIssue(s)).not.toBe('rcSheets.bbs.unverifiedFabrication');
    }
  });
});
