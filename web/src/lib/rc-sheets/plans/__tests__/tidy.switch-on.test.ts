/** The drawings tidy on the sheet: nothing written over a line, off the sheet or under a column, every bar scheduled is drawn, and what is alike is drawn once. */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { composeSheets, type DrawingInput } from '../../../sheets/compose';
import { formatGeometry } from '../../../sheets/formats';
import { dimensionGeometry, type Primitive } from '../../../sheets/primitives';
import type { ColumnRow } from '../../column-row';
import { settingOut, withFixedPoints } from '../../fixed-points';
import { structurePlan, type Pt, type StructurePlan } from '../../structure-plan';
import { columnTable } from '../column-table';
import { joinBands, slabEdges, type Band } from '../plan-lines';
import { levelRange, nameList } from '../names';
import { scheduleMark } from '../schedule-table';
import { DEFAULT_PLAN_SCALES, planDrawings, planSheets } from '../sheets';
import { slabLevelPlans } from '../slab-level';
import { settingOutDrawing, structurePlanDrawing } from '../structure-plan';
import { columnStack, ctx, fmt, level, tr } from './fixtures';

type Of<K extends Primitive['kind']> = Extract<Primitive, { kind: K }>;
const of = <K extends Primitive['kind']>(ps: readonly Primitive[], kind: K) => ps.filter((p): p is Of<K> => p.kind === kind);
const o = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
const project = { name: 'Obra', author: '', licence: '', date: '2026-12-28' };

describe('a dimension', () => {
  it('writes its figure clear above its line as it is read, whichever way it is drawn and to whichever side', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 359 }), fc.integer({ min: 20, max: 400 }), fc.constantFrom(-18, -10, -5, 3, 10, 18), (deg, L, offset) => {
      const t = (deg * Math.PI) / 180;
      const g = dimensionGeometry({ kind: 'dimension', layer: 'D', a: { x: 0, y: 0 }, b: { x: L * Math.cos(t), y: L * Math.sin(t) }, offset });
      const a = (g.angle * Math.PI) / 180, up = { x: -Math.sin(a), y: Math.cos(a) };
      const above = (g.textAt.x - g.line[0].x) * up.x + (g.textAt.y - g.line[0].y) * up.y;
      expect(above).toBeCloseTo(1.5, 6);
      expect(g.angle).toBeGreaterThan(-90);
      expect(g.angle).toBeLessThanOrEqual(90);
    }));
  });
});

describe('a sheet', () => {
  const box = (key: string, w: number, h: number, title = key): DrawingInput => ({ key, title, primitives: [], width: w, height: h, origin: { x: 0, y: 0 }, paper: true, group: 'G' });
  const long = 'N1 · planilla de barras — L3 incompleta: comparte barras con L4, que no verifica; las barras compartidas quedan fuera.; L7 incompleta: comparte barras con L4, que no verifica';

  it('breaks a long caption into lines inside the drawable area, none lost', () => {
    const [s] = composeSheets([box('a', 188, 60, long), box('b', 60, 40, long)], 'A3', formatGeometry, true);
    const g = formatGeometry('A3').drawable, texts = of(s!.primitives, 'text');
    for (const t of texts) expect(t.at.x + t.text.length * 3 * 0.5).toBeLessThanOrEqual(g.x1 + 1e-6);
    for (const p of s!.drawings) expect(of(s!.primitives.slice(p.from, p.to), 'text').map((t) => t.text).join(' ')).toBe(long);
  });

  it('keeps tables side by side apart', () => {
    const [s] = composeSheets([box('a', 150, 60), box('b', 150, 60)], 'A3', formatGeometry, true);
    const [a, b] = s!.drawings;
    expect(b!.y).toBe(a!.y);
    expect(b!.x - (a!.x + a!.w)).toBeGreaterThanOrEqual(5);
  });

  it('looks through each viewport at the drawing without its caption, however many lines it has', () => {
    const { drawings, levels } = planDrawings({ line: [], beam: [], column: [], slab: level().rows, slabPlan: [level().plan], wall: [], incomplete: [{ key: level().rows[0]!.key, name: 'L1', with: ['L2', 'L3', 'L4', 'L5'] }] }, { families: ['slab'], levels: null }, { ...o, tr: (k: string) => (k === 'rcSheets.incomplete' ? long : tr(k)) });
    const sheets = planSheets(drawings, levels, 'A3', project, tr), views = sheets.flatMap((s) => (s.views ?? []).map((v) => ({ s, v })));
    expect(views.length).toBeGreaterThan(0);
    for (const { s, v } of views) {
      const placed = s.placed!.find((p) => p.key === v.key)!, n = placed.caption!.lines;
      expect(n).toBeGreaterThan(1);
      const after = s.primitives.slice(v.body[1], v.body[1] + n);
      expect(after.every((p) => p.kind === 'text' && p.layer === 'RC-TITLE')).toBe(true);
      expect(s.primitives.slice(...v.body).some((p) => p.layer === 'RC-TITLE')).toBe(false);
      expect(v.box.y).toBeCloseTo(placed.y + placed.caption!.height, 9);
    }
  });

  it('names in its title block the levels it shows', () => {
    const { drawings, levels } = planDrawings({ line: [], beam: [], column: columnStack(), slab: [], slabPlan: [], wall: [], levels: ['N0', 'N1'] }, { families: ['vertical'], levels: null }, { ...o, format: 'A1' });
    const t = of(planSheets(drawings, levels, 'A1', project, tr)[0]!.primitives, 'text').map((p) => p.text);
    expect(t).toContain('rcSheets.plans.tb.level: N0, N1');
  });
});

describe('names of what is alike', () => {
  it('write three or more in a row as a range', () => {
    expect(nameList(['C1', 'C2'])).toBe('C1 = C2');
    expect(nameList(['C1', 'C2', 'C3', 'C5', 'C9', 'C10', 'C11'])).toBe('C1–C3 = C5 = C9–C11');
    expect(nameList(['V1', 'V8', 'V15', 'V22'], 9)).toBe('V1 = V8 =\nV15 = V22');
    expect(nameList(['A', 'B', 'C'])).toBe('A = B = C');
    expect(levelRange(['N3', 'N1', 'N2', 'N6'], ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6'])).toBe('N1–N3, N6');
  });

  it('keep every mark of the schedule, ranges only between consecutive numbers', () => {
    const m = (elevation: string[]) => scheduleMark({ mark: elevation[0]!, elevation });
    expect(m(['15', '16', '17', '18', '19', '20'])).toBe('15–20');
    expect(m(['1', '3'])).toBe('1=3');
    expect(m(['10', '11', '13', '14'])).toBe('10=11=13=14');
    expect(m(['10', '12', '14', '16', '18'])).toBe('10=12=14=16=\n18');
    expect(m(['A', 'B', 'C'])).toBe('A=B=C');
    fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 60 }), { minLength: 2, maxLength: 20 }), (ns) => {
      const list = [...ns].sort((a, b) => a - b).map(String), text = m(list);
      const back = text.replace(/\n/g, '').split('=').flatMap((p) => { const [a, b] = p.split('–').map(Number); return b === undefined ? [a!] : Array.from({ length: b - a! + 1 }, (_, i) => a! + i); });
      expect(back.map(String)).toEqual(list);
      expect(Math.max(...text.split('\n').map((l) => l.length))).toBeLessThanOrEqual(12);
    }));
  });

  it('draw columns alike on several storeys once, the schedule saying whose quantities it gives', () => {
    const [low, high] = columnStack(), twin = { ...high!, key: 'column:2:2', name: 'C2', level: 'N2' };
    const { drawings } = planDrawings({ line: [], beam: [], column: [low!, high!, twin], slab: [], slabPlan: [], wall: [], levels: ['N0', 'N1', 'N2'] }, { families: ['vertical'], levels: ['N1', 'N2', 'N0'] }, { ...o, tr: (k, v) => (k === 'rcSheets.plans.eachOf' ? `x${v!.n}` : tr(k, v)) });
    const elevs = drawings.filter((d) => d.key.endsWith(':elev'));
    expect(elevs.map((d) => d.floors)).toEqual([['N0'], ['N1', 'N2']]);
    expect(drawings.find((d) => d.key === `${high!.key}-bbs`)!.title).toMatch(/C1 = C2 · N1, N2.* — x2$/);
    expect(drawings.find((d) => d.key === `${low!.key}-bbs`)!.title).not.toContain('x1');
  });
});

describe('beams and slab edges in plan', () => {
  it('join a beam read element by element, and only that', () => {
    const run = (y: number, xs: number[], width = 0.3): Band[] => xs.slice(1).map((x, i) => ({ a: [xs[i]!, y] as Pt, b: [x, y] as Pt, width }));
    expect(joinBands(run(0, [0, 0.5, 1, 6]))).toEqual([{ a: [0, 0], b: [6, 0], width: 0.3 }]);
    expect(joinBands([...run(0, [0, 1]), ...run(0, [2, 3])])).toHaveLength(2);
    expect(joinBands([...run(0, [0, 1]), ...run(0, [1, 2], 0.2)])).toHaveLength(2);
    expect(joinBands([...run(0, [0, 1]), ...run(0.1, [1, 2])])).toHaveLength(2);
    const [skew] = joinBands([{ a: [1, 1], b: [0, 0], width: 0.2 }, { a: [1, 1], b: [3, 3], width: 0.2 }]);
    expect(skew!.a[0]).toBeCloseTo(0, 9); expect(skew!.b[1]).toBeCloseTo(3, 9);
  });

  it('draw each edge once and leave out exactly what a beam covers', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 5 }), (n, covered) => {
      const rects = Array.from({ length: n }, (_, i) => ({ x0: i * 4, x1: (i + 1) * 4, y0: 0, y1: 5 }));
      const beams: Band[] = covered ? [{ a: [0, 0], b: [Math.min(covered, n) * 4, 0], width: 0.3 }] : [];
      const total = slabEdges(rects, beams).reduce((s, [p, q]) => s + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
      expect(total).toBeCloseTo(2 * 4 * n + 5 * (n + 1) - (covered ? Math.min(covered, n) * 4 : 0), 6);
    }));
  });

  it('are only the slab\'s own outline when asked, the part of a longer edge past its neighbour included', () => {
    const len = (r: Parameters<typeof slabEdges>[0]) => slabEdges(r, [], true).reduce((s, [p, q]) => s + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
    expect(len([{ x0: 0, x1: 4, y0: 0, y1: 5 }, { x0: 4, x1: 9, y0: 0, y1: 5 }])).toBeCloseTo(28, 9);
    expect(len([{ x0: 0, x1: 4, y0: 0, y1: 5 }, { x0: 4, x1: 9, y0: 0, y1: 3 }])).toBeCloseTo(28, 9);
    expect(len([{ x0: 0, x1: 4, y0: 0, y1: 5 }, { x0: 6, x1: 9, y0: 0, y1: 5 }])).toBeCloseTo(34, 9);
  });

  it('leave to a beam flush with the slab\'s edge the side they share', () => {
    const r = [{ x0: 0, x1: 4, y0: 0, y1: 5 }], flush = (y: number): Band[] => [{ a: [0, y], b: [4, y], width: 0.3 }];
    expect(slabEdges(r, flush(0.15))).toHaveLength(3);
    expect(slabEdges(r, flush(-0.15))).toHaveLength(3);
    expect(slabEdges(r, flush(0.16))).toHaveLength(4);
  });

  it('do not take a crossing beam, or one beside the edge, for the one it rests on', () => {
    const r = [{ x0: 0, x1: 4, y0: 0, y1: 5 }];
    expect(slabEdges(r, [{ a: [2, -1], b: [2, 6], width: 0.3 }, { a: [0, 0.5], b: [4, 0.5], width: 0.3 }])).toHaveLength(4);
  });
});

const model = { nodes: new Map(([[1, 0, 0], [2, 6, 0], [3, 0, 5], [4, 6, 5]] as const).map(([id, x, y]) => [id, { x, y, z: 0 }])), elements: new Map() };
const four = (): ColumnRow[] => { const [low] = columnStack(); return [1, 2, 3, 4].map((n) => ({ ...low!, key: `column:${n}:0`, name: `C${n}`, demand: { ...low!.demand, nodes: { bottom: n, top: n + 10 } } }) as ColumnRow); };
const plan = (): StructurePlan => withFixedPoints([structurePlan('vertical', four()[0]!.level ?? '', { line: [], beam: [], column: four(), wall: [], slabPlan: [{ level: four()[0]!.level ?? '', panels: [{ rect: { x0: 0, x1: 8, y0: 0, y1: 5 } }] as never }] }, model)], [], () => 'c')[0]!;

describe('a structure plan of a model with no grid', () => {
  it('is dimensioned column to column, out to the slab\'s edge, and overall', () => {
    const d = structurePlanDrawing(plan(), { ...ctx(50), group: 'G' });
    const dims = of(d.primitives, 'dimension').map((q) => Math.round(Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y)));
    expect(dims).toEqual([6000, 2000, 8000, 5000]);
    expect(of(d.primitives, 'line').filter((l) => l.layer === 'ST-EJES')).toHaveLength(4);
    expect(of(d.primitives, 'circle').some((c) => c.r === 2.6 * 50)).toBe(false);
  });

  it('sets out each column with its name and coordinates outside its section', () => {
    const p = plan(), so = settingOut([p], [], []), d = settingOutDrawing(p, so, { ...ctx(50), group: 'G' });
    const names = of(d.primitives, 'text').filter((t) => /^C\d \(/.test(t.text));
    expect(names).toHaveLength(4);
    for (const t of names) for (const it of p.items) if (it.kind === 'column') {
      const xs = it.outline.map((q) => q[0] * 1000), ys = it.outline.map((q) => q[1] * 1000);
      expect(t.at.x > Math.max(...xs) || t.at.x + t.text.length * 75 < Math.min(...xs) || t.at.y > Math.max(...ys) || t.at.y + 125 < Math.min(...ys)).toBe(true);
    }
    expect(of(d.primitives, 'polyline').some((q) => q.fill)).toBe(false);
  });
});

describe('a slab level', () => {
  const { plan: slab } = level(), ds = slabLevelPlans(slab, { ...ctx(50), code: 'cirsoc201-2025', slabCover: 0.02, group: 'L' });

  it('draws every bar its schedule counts', () => {
    const drawn = new Set(ds.filter((d) => !d.paper).flatMap((d) => of(d.primitives, 'text')).flatMap((t) => /^(\d+) · Ø/.exec(t.text)?.[1] ?? []));
    expect([...drawn].sort()).toEqual(slab.packages.map((p) => p.mark).sort());
  });

  it('writes each panel\'s name off the columns', () => {
    const top = ds.find((d) => d.key.endsWith(':top'))!;
    const names = of(top.primitives, 'text').filter((t) => / · h=/.test(t.text));
    expect(names).toHaveLength(slab.panels.length);
    for (const t of names) for (const k of slab.columns) expect(Math.abs(t.at.x / 1000 - k.x) > k.b / 2 || Math.abs(t.at.y / 1000 - k.y) > k.h / 2).toBe(true);
  });

  it('draws beams and columns where they stand, a flush edge once, and the names off them', () => {
    const off = [0.1, -0.05] as const, moved = { ...slab, beams: slab.beams.map((b) => ({ ...b, off })), columns: slab.columns.map((k) => ({ ...k, off })) };
    const drawnIn = (plan: typeof slab) => slabLevelPlans(plan, { ...ctx(50), code: 'cirsoc201-2025', slabCover: 0.02, group: 'L' }).find((d) => d.key.endsWith(':top'))!.primitives;
    const solid = (ps: readonly Primitive[]) => of(ps, 'polyline').filter((p) => p.fill).map((p) => p.points), before = solid(drawnIn(slab)), after = solid(drawnIn(moved));
    expect(after).toHaveLength(slab.columns.length);
    after.forEach((pts, i) => pts.forEach((q, j) => { expect(q.x - before[i]![j]!.x).toBeCloseTo(100, 6); expect(q.y - before[i]![j]!.y).toBeCloseTo(-50, 6); }));
    const bands = (ps: readonly Primitive[]) => of(ps, 'polyline').filter((p) => p.closed && !p.fill).map((p) => p.points);
    expect(bands(drawnIn(slab)).length).toBeGreaterThan(0);
    bands(drawnIn(moved)).forEach((pts, i) => pts.forEach((q, j) => { expect(q.x - bands(drawnIn(slab))[i]![j]!.x).toBeCloseTo(100, 6); expect(q.y - bands(drawnIn(slab))[i]![j]!.y).toBeCloseTo(-50, 6); }));
    for (const t of of(drawnIn(moved), 'text').filter((x) => / · h=/.test(x.text))) for (const k of moved.columns) expect(Math.abs(t.at.x / 1000 - k.x - off[0]) > k.b / 2 || Math.abs(t.at.y / 1000 - k.y - off[1]) > k.h / 2).toBe(true);
  });

  it('keeps the bars\' names off the figures of how far they reach', () => {
    const top = ds.find((d) => d.key.endsWith(':top'))!, h = 125;
    const names = of(top.primitives, 'text').filter((t) => /^\d+ · Ø/.test(t.text) && !t.rotation);
    const figures = of(top.primitives, 'dimension').filter((q) => q.offset === -5 && Math.abs(q.a.y - q.b.y) < 1);
    expect(figures.length).toBeGreaterThan(0);
    for (const t of names) for (const q of figures) {
      const w = t.text.length * 75 / 2, m = (q.a.x + q.b.x) / 2, y = q.a.y - 250;
      expect(Math.abs(t.at.x - m) >= w + 40 || t.at.y >= y + 1.5 * h || t.at.y + h <= y).toBe(true);
    }
  });
});

describe('the columns\' schedule', () => {
  const opts = { fmt, tr, code: 'cirsoc201-2025' as const, endZones: false, group: 'V', maxWidth: 390, maxHeight: 200, order: ['N0', 'N1', 'N2', 'N3'], unverified: new Set<string>() };
  const at = (name: string, l: string, b = 0.4): ColumnRow => ({ ...columnStack()[1]!, key: `column:${name}:${l}`, name, level: l, b, h: b });
  const text = (d: DrawingInput) => of(d.primitives, 'text').map((t) => t.text);

  it('puts columns alike under one heading and storeys alike in one row, the top one first', () => {
    const rows = ['C1', 'C2', 'C3'].flatMap((n) => [at(n, 'N0', 0.5), at(n, 'N1'), at(n, 'N2'), at(n, 'N3')]).concat([at('C4', 'N0', 0.3)]);
    const [d, ...rest] = columnTable(rows, opts);
    expect(rest).toEqual([]);
    const t = text(d!);
    expect(t).toEqual(expect.arrayContaining(['C1–C3', 'C4', 'N1–N3', 'N0', '50×50', '40×40', '30×30']));
    const y = (s: string) => of(d!.primitives, 'text').find((p) => p.text === s)!.at.y;
    expect(y('N1–N3')).toBeGreaterThan(y('N0'));
    expect(d!.floors).toEqual(['N0', 'N1', 'N2', 'N3']);
  });

  it('draws every section at one scale, inside its table', () => {
    const [d] = columnTable([at('C1', 'N0', 0.6), at('C2', 'N0', 0.3)], opts);
    const w = of(d!.primitives, 'polyline').filter((p) => p.layer === 'ST-HORM').map((p) => Math.max(...p.points.map((q) => q.x)) - Math.min(...p.points.map((q) => q.x)));
    expect(w[0]! / w[1]!).toBeCloseTo(2, 6);
    for (const p of of(d!.primitives, 'polyline')) for (const q of p.points) { expect(q.x).toBeGreaterThanOrEqual(-1e-6); expect(q.x).toBeLessThanOrEqual(d!.width + 1e-6); expect(q.y).toBeGreaterThanOrEqual(-1e-6); expect(q.y).toBeLessThanOrEqual(d!.height + 1e-6); }
  });

  it('breaks across and down so that every page fits the sheet, no column or storey lost', () => {
    const rows = Array.from({ length: 11 }, (_, i) => ['N0', 'N1', 'N2', 'N3', 'N4', 'N5'].map((l, j) => at(`C${i + 1}`, l, 0.3 + 0.01 * (i * 6 + j)))).flat();
    const pages = columnTable(rows, { ...opts, order: ['N0', 'N1', 'N2', 'N3', 'N4', 'N5'] });
    expect(pages.length).toBe(4);
    for (const p of pages) { expect(p.width).toBeLessThanOrEqual(390); expect(p.height).toBeLessThanOrEqual(200); }
    for (const r of rows) expect(pages.some((p) => text(p).includes(r.name) && text(p).includes(r.level!))).toBe(true);
    expect(pages.flatMap(text).filter((t) => t.includes('×')).length).toBe(66);
  });

  it('says which section does not verify, and leaves out a lone column', () => {
    const rows = [at('C1', 'N0'), at('C2', 'N0')];
    const marked = columnTable(rows, { ...opts, unverified: new Set([rows[1]!.key]) });
    expect(marked.flatMap(text)).toContain('rcSheets.fig.unverified');
    expect(columnTable(rows, opts).flatMap(text)).not.toContain('rcSheets.fig.unverified');
    expect(columnTable([rows[0]!], opts)).toEqual([]);
  });
});
