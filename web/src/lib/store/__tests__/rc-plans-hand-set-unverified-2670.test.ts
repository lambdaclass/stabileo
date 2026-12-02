import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { planRows } from '../rc-plans-export';
import type { SheetRows } from '../rc-sheets.svelte';
import { columnStack, detachedFloor, fmt, tr, twoSpanLine } from '../../rc-sheets/plans/__tests__/fixtures';
import { DEFAULT_PLAN_SCALES, planDrawings, planSheets, type PlanFamily, type PlanSelection } from '../../rc-sheets/plans/sheets';

const MARK = 'rcSheets.fig.unverified';
const own_ = (key: string, row: string) => key.startsWith(`${row}:`) || key.startsWith(`${row}-`);
const base = (over: Partial<SheetRows>): SheetRows => ({ beam: [], line: [], column: [], slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1, ...over });
const lineRows = (spanStatus: 'ok' | 'fail', isAdopted: boolean) => {
  const { line, inLine } = twoSpanLine();
  return base({ beam: inLine.map((s, i) => (i === 0 ? { ...s, status: spanStatus } : { ...s, status: 'ok' as const })), line: [{ ...line, isAdopted, status: 'ok' }] });
};
const columnRows = (status: 'ok' | 'fail', isAdopted: boolean) => base({ column: columnStack().map((c, i) => (i === 0 ? { ...c, status, isAdopted } : { ...c, status: 'ok' as const })) });
const slabRows = (status: 'ok' | 'fail', isAdopted: boolean) => {
  const { plan, rows } = detachedFloor();
  return base({ slab: rows.map((r) => (r.key === 'L3' ? { ...r, status, isAdopted } : { ...r, status: 'ok' as const })), slabPlan: [{ ...plan, panels: plan.panels.map((p) => ({ ...p, status: p.key === 'L3' ? status : 'ok' as const })) }] });
};
const draw = (rows: SheetRows, families: PlanFamily[]) => {
  const sel: PlanSelection = { families, levels: null };
  const opts = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
  const { drawings, levels } = planDrawings(planRows(rows, sel, []), sel, opts);
  const texts = planSheets(drawings, levels, 'A3', { name: 'P', author: '', licence: '', date: '2026-12-02' }, tr).flatMap((s) => s.primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : [])));
  return { titles: drawings.map((d) => d.title), keys: drawings.map((d) => d.key), texts };
};

beforeEach(() => { modelStore.clear(); });

describe('the DXF and PDF drawings of hand-set bars that do not verify', () => {
  const cases: Array<[string, PlanFamily, (s: 'ok' | 'fail', a: boolean) => SheetRows, string]> = [
    ['beam line', 'beam', lineRows, twoSpanLine().line.key],
    ['column', 'vertical', columnRows, columnStack()[0]!.key],
    ['slab panel', 'slab', slabRows, 'L3'],
  ];
  for (const [what, family, rowsOf, name] of cases) {
    it(`marks every drawing of a hand-set ${what} that fails, on the sheet as written`, () => {
      const { titles, keys, texts } = draw(rowsOf('fail', true), [family]);
      const own = family === 'slab' ? titles.filter((t) => t.includes(MARK)) : titles.filter((_, i) => own_(keys[i]!, name));
      if (family === 'slab') expect(own.length).toBe(titles.length);
      if (family === 'vertical') expect(titles.filter((t, i) => !own_(keys[i]!, name) && t.includes(MARK))).toEqual([]);
      expect(own.length, what).toBeGreaterThan(0);
      for (const t of own) expect(t, what).toContain(MARK);
      if (family === 'slab') for (const t of own) expect(t).toContain(`${MARK} (L3)`);
      expect(texts.some((t) => t.includes(MARK)), what).toBe(true);
    });

    it(`leaves a passing ${what}, hand-set or not, unmarked`, () => {
      for (const adopted of [true, false]) {
        const { titles, texts } = draw(rowsOf('ok', adopted), [family]);
        expect(titles.length, what).toBeGreaterThan(0);
        expect([...titles, ...texts].some((t) => t.includes(MARK)), what).toBe(false);
      }
    });
  }
});
