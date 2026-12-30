import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { planRows } from '../rc-plans-export';
import type { SheetRows } from '../rc-sheets.svelte';
import type { StructurePlan } from '../../rc-sheets/structure-plan';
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

describe('the level plans of the beams and the verticals that show a hand-set element that does not verify', () => {
  const lineKey = twoSpanLine().line.key, colKey = columnStack()[0]!.key;
  const beamItem = { kind: 'beam' as const, key: lineKey, name: 'V1', status: 'ok' as const, bars: '2Ø16', spans: [{ a: [0, 0] as [number, number], b: [4, 0] as [number, number], width: 0.2 }], cuts: [], splices: [] };
  const otherBeam = { ...beamItem, key: 'line:other', name: 'V9', spans: [{ a: [0, 3] as [number, number], b: [4, 3] as [number, number], width: 0.2 }] };
  const colItem = { kind: 'column' as const, key: colKey, name: 'C1', status: 'ok' as const, bars: '4Ø16', at: [0, 0] as [number, number], rotDeg: 0, b: 0.3, h: 0.3, outline: [], rebars: [{ at: [0, 0] as [number, number], dia: 16 }] };
  const otherCol = { ...colItem, key: 'column:99:0', name: 'C9', at: [4, 0] as [number, number] };
  const plan = (family: 'beam' | 'vertical', items: unknown[]) => ({ family, level: 'N1', items, unplaced: [], slabs: [], axes: [], bounds: { x0: 0, y0: 0, x1: 4, y1: 3 } }) as unknown as StructurePlan;
  const levelTitles = (rows: SheetRows, family: PlanFamily, sp: StructurePlan) => {
    const sel: PlanSelection = { families: [family], levels: null };
    const opts = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
    const { drawings } = planDrawings({ ...planRows(rows, sel, [sp]), levels: ['N1'] }, sel, opts);
    return drawings.filter((d) => /^(structplan|setting):/.test(d.key)).map((d) => d.title);
  };
  const cases: Array<[string, PlanFamily, (s: 'ok' | 'fail', a: boolean) => SheetRows, StructurePlan, string]> = [
    ['beam line', 'beam', lineRows, plan('beam', [beamItem, otherBeam]), 'V1'],
    ['column', 'vertical', columnRows, plan('vertical', [colItem, otherCol]), 'C1'],
  ];
  for (const [what, family, rowsOf, sp, name] of cases) {
    it(`marks the level plan of a hand-set ${what} that fails, naming it`, () => {
      const titles = levelTitles(rowsOf('fail', true), family, sp);
      expect(titles.length, what).toBe(family === 'vertical' ? 2 : 1);
      for (const t of titles) expect(t, what).toContain(`${MARK} (${name})`);
    });

    it(`leaves the level plan unmarked when the ${what} verifies, hand-set or not`, () => {
      for (const adopted of [true, false]) {
        const titles = levelTitles(rowsOf('ok', adopted), family, sp);
        expect(titles.length, what).toBe(family === 'vertical' ? 2 : 1);
        for (const t of titles) expect(t, what).not.toContain(MARK);
      }
    });
  }
});

describe('the setting out of the column stacks, drawn from the lowest level', () => {
  const colKey = columnStack()[0]!.key;
  const fixed = (stack: string, at: [number, number]) => ({ kind: 'c' as const, stack, at, rotDeg: 0, centre: at, shift: 0 });
  const col = (key: string, name: string, at: [number, number], stack: string) => ({ kind: 'column' as const, key, name, status: 'ok' as const, bars: '4Ø16', at, rotDeg: 0, b: 0.3, h: 0.3, outline: [], rebars: [{ at, dia: 16 }], fixed: fixed(stack, at) });
  const plan = (level: string, items: unknown[]) => ({ family: 'vertical', level, items, unplaced: [], slabs: [], axes: [], bounds: { x0: 0, y0: 0, x1: 4, y1: 3 } }) as unknown as StructurePlan;
  const settingTitles = (status: 'ok' | 'fail', plans: StructurePlan[], rows = columnRows(status, true)) => {
    const sel: PlanSelection = { families: ['vertical'], levels: null };
    const opts = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
    const { drawings } = planDrawings({ ...planRows(rows, sel, plans), levels: ['N1', 'N2'] }, sel, opts);
    return drawings.filter((d) => d.key.startsWith('setting:')).map((d) => d.title);
  };
  const cases: Array<[string, StructurePlan[]]> = [
    ['a stack that starts above the lowest level', [plan('N1', [col('column:9:0', 'C9', [4, 0], 'B')]), plan('N2', [col(colKey, 'C1', [0, 0], 'A')])]],
    ['a stack whose upper storey fails', [plan('N1', [col('column:5:0', 'C5', [0, 0], 'A'), col('column:9:0', 'C9', [4, 0], 'B')]), plan('N2', [col(colKey, 'C1', [0, 0], 'A')])]],
  ];
  for (const [what, plans] of cases) {
    it(`names the failing hand-set column of ${what}`, () => {
      const titles = settingTitles('fail', plans);
      expect(titles.length, what).toBe(1);
      expect(titles[0], what).toContain(`${MARK} (C1 · N2)`);
    });

    it(`leaves the setting out of ${what} unmarked when that column verifies`, () => {
      const titles = settingTitles('ok', plans);
      expect(titles.length, what).toBe(1);
      expect(titles[0], what).not.toContain(MARK);
    });
  }

  it('names two failing columns of one stack that share a name once each, by level', () => {
    const [low, high] = columnStack();
    const rows = base({ column: columnStack().map((c) => (c.key === low!.key || c.key === high!.key ? { ...c, status: 'fail' as const, isAdopted: true } : { ...c, status: 'ok' as const })) });
    const plans = [plan('N1', [col(high!.key, 'C1', [0, 0], 'A')]), plan('N2', [col(low!.key, 'C1', [0, 0], 'A')])];
    const titles = settingTitles('fail', plans, rows);
    expect(titles.length).toBe(1);
    expect(titles[0]).toContain(`${MARK} (C1 · N1, C1 · N2)`);
  });

  it('tells two columns of one name on one level apart by the coordinates the drawing prints for each', () => {
    const plans = [plan('N1', [col(colKey, 'C1', [0, 0], 'A'), col('column:77:0', 'C1', [4, 2], 'B')])];
    const titles = settingTitles('fail', plans);
    expect(titles.length).toBe(1);
    expect(titles[0]).toContain(`${MARK} (C1 · N1 (${fmt(0, 3)}; ${fmt(0, 3)}))`);
    expect(titles[0]).not.toContain(`(${fmt(4, 3)}; ${fmt(2, 3)})`);
  });

  it('names a failing column of the lowest level once, though the drawing and its stack both list it', () => {
    const titles = settingTitles('fail', [plan('N1', [col(colKey, 'C1', [0, 0], 'A')])]);
    expect(titles.length).toBe(1);
    expect(titles[0]).toContain(`${MARK} (C1)`);
    expect(titles[0]).not.toContain('C1,');
  });
});
