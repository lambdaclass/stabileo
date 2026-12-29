import { describe, expect, it } from 'vitest';
import { alignReading, alignTo, alignmentUnchecked, placed, readingFrames, referenceSheet } from '../align';
import { initialLevels } from '../levels';
import type { PlanItem, PlanReading, PlanSheet, Pt, WallItem } from '../types';

let n = 0;
const wall = (a: Pt, b: Pt, extra: Partial<WallItem> = {}): WallItem => ({ id: `w${n++}`, kind: 'wall', a, b, bearing: 'unknown', certainty: 'read', source: 'code', ...extra });
const rect = (x: number, y: number, w: number, h: number) => [wall([x, y], [x + w, y]), wall([x + w, y], [x + w, y + h]), wall([x + w, y + h], [x, y + h]), wall([x, y + h], [x, y])];
const stair = (x: number, y: number, w: number, h: number): PlanItem => ({ id: `s${n++}`, kind: 'stair', outline: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], certainty: 'read', source: 'code' });
const grid = (label: string, a: Pt, b: Pt): PlanItem => ({ id: `g${n++}`, kind: 'grid', label, a, b, certainty: 'read', source: 'code' });
const sheet = (items: PlanItem[], id = `s${n++}`, k = 1, kind: 'dxf' | 'image' = 'dxf'): PlanSheet => ({
  id, name: id, role: 'plan', source: { kind, fileName: `${id}.dxf` }, scale: { metresPerUnit: k, by: kind === 'dxf' ? 'dxf' : 'twoPoints' }, items, flags: [],
});
const moved = (items: PlanItem[], dx: number, dy: number): PlanItem[] => items.map((i) => ('outline' in i ? { ...i, id: `${i.id}m`, outline: i.outline.map(([x, y]) => [x + dx, y + dy] as Pt) } : i.kind === 'column' ? { ...i, id: `${i.id}m`, at: [i.at[0] + dx, i.at[1] + dy] as Pt } : { ...i, id: `${i.id}m`, a: [i.a[0] + dx, i.a[1] + dy] as Pt, b: [i.b[0] + dx, i.b[1] + dy] as Pt }));

describe('the alignment of a floor, case by case', () => {
  const ground = [...rect(0, 0, 12, 9), wall([5, 0], [5, 9]), wall([0, 4], [5, 4])];

  it('gives the exact shift for the same floor drawn elsewhere, sure, by its walls and at full share', () => {
    const a = alignTo(sheet(ground), sheet(moved(ground, 25.5, -3.25)))!;
    expect(a).toMatchObject({ dx: -25.5, dy: 3.25, quarter: 0, by: 'walls', sure: true, score: 1 });
  });

  it('meets two stairs of a like size and not two of very different sizes', () => {
    const ref = sheet([...rect(0, 0, 12, 9), stair(1, 1, 3, 4)]);
    const same = alignTo(ref, sheet([...rect(40, 0, 12, 9), stair(41, 1, 3, 4)]))!;
    expect(same.dx).toBeCloseTo(-40, 3);
    const other = sheet([stair(51, 1, 0.6, 9)]);
    const a = alignTo(sheet([stair(1, 1, 3, 4)]), other)!;
    expect(a.by).not.toBe('cores');
  });

  it('places a floor with no walls by the lower left corners of what it has, and does not trust it', () => {
    const ref = sheet([stair(1, 1, 3, 4), { id: 'c1', kind: 'column', at: [10, 8], certainty: 'read', source: 'code' }]);
    const mov = sheet([stair(31, 11, 3, 4), { id: 'c2', kind: 'column', at: [40, 18], certainty: 'read', source: 'code' }]);
    const a = alignTo(ref, mov)!;
    expect(a.dx).toBeCloseTo(-30, 3);
    expect(a.dy).toBeCloseTo(-10, 3);
    expect(a.sure).toBe(false);
  });

  it('counts a wall drawn two degrees off as on the reference, and not one ten degrees off', () => {
    const tilt = (deg: number) => { const r = (deg * Math.PI) / 180; return [wall([0, 0], [12 * Math.cos(r), 12 * Math.sin(r)]), wall([0, 9], [12, 9]), wall([0, 0], [0, 9]), wall([12, 0], [12, 9])]; };
    const ref = sheet(rect(0, 0, 12, 9));
    expect(alignTo(ref, sheet(tilt(2)))!.score).toBeGreaterThan(alignTo(ref, sheet(tilt(10)))!.score);
  });

  it('needs grid lines named alike in both directions to align by the grid', () => {
    const ref = sheet([...rect(0, 0, 12, 9), grid('A', [0, -1], [0, 10]), grid('1', [-1, 0], [13, 0])]);
    const oneWay = sheet([...moved(rect(0, 0, 12, 9), 30, 0), grid('A', [30, -1], [30, 10])]);
    expect(alignTo(ref, oneWay)!.by).not.toBe('grid');
    const both = sheet([...moved(rect(0, 0, 12, 9), 30, 5), grid('a ', [30, 4], [30, 15]), grid('1', [29, 5], [43, 5])]);
    expect(alignTo(ref, both)).toMatchObject({ by: 'grid', dx: -30, dy: -5, sure: true });
  });

  it('trims a placement found from wall ends so the walls lie exactly on each other', () => {
    const upper = sheet(moved([...rect(0, 0, 12, 9), wall([8, 0], [8, 9])], 17.03, 0.04));
    const a = alignTo(sheet(ground), upper)!;
    expect(a.dx).toBeCloseTo(-17.03, 3);
    expect(a.dy).toBeCloseTo(-0.04, 3);
  });

  it('weighs the façade over the partitions, so the outline decides when partitions disagree', () => {
    const lower = sheet([...rect(0, 0, 12, 9), wall([3, 0], [3, 9]), wall([6, 0], [6, 9]), wall([9, 0], [9, 9])]);
    const upper = sheet([...rect(0, 0, 12, 9), wall([3.5, 0], [3.5, 9]), wall([6.5, 0], [6.5, 9]), wall([9.5, 0], [9.5, 9])]);
    expect(alignTo(lower, upper)).toMatchObject({ dx: 0, dy: 0 });
  });

  it('cannot place a sheet without a scale, or over a reference without one', () => {
    const noScale = { ...sheet(ground), scale: { metresPerUnit: null, by: null } } as PlanSheet;
    expect(alignTo(sheet(ground), noScale)).toBeNull();
    expect(alignTo(noScale, sheet(ground))).toBeNull();
  });

  it('turns a picture right way up: y down in pixels is y up in metres', () => {
    const img = sheet(rect(0, 0, 1200, 900), 'img', 0.01, 'image');
    const at = placed(img)!;
    expect(at([1200, 900])).toEqual([12, -9]);
    expect(placed({ ...img, align: { dx: 1, dy: 2, quarter: 2, by: 'user', score: 0, sure: true } })!([100, 0])).toEqual([0, 2]);
  });
});

describe('the reading placed', () => {
  function reading(...sheets: PlanSheet[]): PlanReading {
    return { version: 1, stage: 'review', sheets, levels: initialLevels(sheets) };
  }

  it('takes the lowest level with a scale as the reference, and leaves out sheets no level uses', () => {
    const a = sheet(rect(0, 0, 12, 9), 'a'), b = sheet(moved(rect(0, 0, 12, 9), 20, 0), 'b'), loose = sheet(rect(0, 0, 3, 3), 'loose');
    const r = reading(a, b);
    r.sheets.push(loose);
    expect(referenceSheet(r)!.id).toBe('a');
    const placedR = alignReading(r);
    expect(placedR.sheets.find((s) => s.id === 'b')!.align).toMatchObject({ dx: -20, dy: 0 });
    expect(placedR.sheets.find((s) => s.id === 'loose')!.align).toBeUndefined();
    expect(alignmentUnchecked(placedR)).toEqual([]);
    const reordered = { ...r, levels: r.levels.map((l) => (l.sheetId === 'b' ? { ...l, elevationM: -3 } : l)) };
    expect(referenceSheet(reordered)!.id).toBe('b');
    expect(referenceSheet({ ...r, levels: [] })).toBeNull();
  });

  it('places again only the sheet asked for, or all of them, and drops a placement left on the reference', () => {
    const a = { ...sheet(rect(0, 0, 12, 9), 'a'), align: { dx: 9, dy: 9, quarter: 0 as const, by: 'user' as const, score: 0, sure: true } };
    const b = { ...sheet(moved(rect(0, 0, 12, 9), 20, 0), 'b'), align: { dx: 1, dy: 1, quarter: 0 as const, by: 'user' as const, score: 0, sure: true } };
    const r = reading(a, b);
    const kept = alignReading(r);
    expect(kept.sheets[0]!.align).toBeUndefined();
    expect(kept.sheets[1]!.align).toMatchObject({ dx: -8, dy: -8, by: 'user' });
    expect(alignReading(r, { only: 'b' }).sheets[1]!.align).toMatchObject({ dx: -20, by: 'walls' });
    expect(alignReading(r, { all: true }).sheets[1]!.align).toMatchObject({ dx: -20 });
    expect(alignReading(r, { only: 'a' }).sheets[1]!.align).toMatchObject({ dx: -8, dy: -8, by: 'user' });
  });

  it('keeps a hand placement where it was on screen when the reference itself had been placed', () => {
    const ref = { ...sheet(rect(0, 0, 12, 9), 'ref'), align: { dx: 5, dy: -2, quarter: 1 as const, by: 'user' as const, score: 0, sure: true } };
    const other = { ...sheet(moved(rect(0, 0, 12, 9), 20, 0), 'other'), align: { dx: 3, dy: 4, quarter: 2 as const, by: 'user' as const, score: 0, sure: true } };
    const before = reading(sheet(rect(0, 0, 1, 1), 'below'), ref, other);
    const r = { ...before, sheets: before.sheets.filter((s) => s.id !== 'below'), levels: before.levels.filter((l) => l.sheetId !== 'below') };
    const onScreen = (s: PlanSheet, p: Pt) => placed(s)!(p);
    const relBefore = (p: Pt) => { const q = onScreen(r.sheets[1]!, p), o = onScreen(r.sheets[0]!, [0, 0]); return [q[0] - o[0], q[1] - o[1]]; };
    const after = alignReading(r);
    const relAfter = (p: Pt) => { const q = onScreen(after.sheets[1]!, p), o = placed(after.sheets[0]!)!([0, 0]); return [q[0] - o[0], q[1] - o[1]]; };
    expect(after.sheets[0]!.align).toBeUndefined();
    for (const p of [[20, 0], [32, 9]] as Pt[]) {
      const back = (v: Pt) => { const was = r.sheets[0]!.align!; const t: Pt = [v[0], v[1]]; const q = was.quarter; return q === 1 ? [t[1], -t[0]] : t; };
      expect(relAfter(p)[0]).toBeCloseTo(back(relBefore(p) as Pt)[0]!, 6);
      expect(relAfter(p)[1]).toBeCloseTo(back(relBefore(p) as Pt)[1]!, 6);
    }
  });

  it('frames the placed sheets in one origin and an unplaced one in its own', () => {
    const a = sheet(rect(2, 3, 12, 9), 'a'), b = sheet(moved(rect(2, 3, 12, 9), 20, 0), 'b'), c = sheet(rect(50, 50, 4, 4), 'c');
    const r = alignReading(reading(a, b, c));
    const loose = { ...r, sheets: r.sheets.map((s) => (s.id === 'c' ? { ...s, align: undefined } : s)) };
    const f = readingFrames(loose);
    expect(f.get('a')!([2, 3])).toEqual([0, 0]);
    expect(f.get('b')!([22, 3])).toEqual([0, 0]);
    expect(f.get('c')!([50, 50])).toEqual([0, 0]);
    expect(f.get('c')!([54, 52])).toEqual([4, 2]);
  });
});
