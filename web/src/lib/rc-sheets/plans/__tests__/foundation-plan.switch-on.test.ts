/** The foundation plan stands every footing where its columns are, dimensioned to the axes, and its schedule holds each one once. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Primitive } from '../../../sheets/primitives';
import { rulesFor } from '../../codes';
import type { FootingContext, FootingDemand, FootingRow } from '../../footing-types';
import { foundationSite } from '../foundation-site';
import { foundationPlanDrawing, foundationTable, sideParts, strapBands } from '../foundation-plan';
import { wrapped } from '../draw';
import { DEFAULT_PLAN_SCALES, planDrawings } from '../sheets';
import { ctx, fmt, tr } from './fixtures';

type Of<K extends Primitive['kind']> = Extract<Primitive, { kind: K }>;
const of = <K extends Primitive['kind']>(ps: readonly Primitive[], kind: K) => ps.filter((p): p is Of<K> => p.kind === kind);
const CODE = 'cirsoc201-2025' as const;
const o = { ...ctx(50), code: CODE, group: 'G' };
const fctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const action = (N: number) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const demand = (n: number, x: number, y: number, N: number, more: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, level: 'N0', nodeId: n, at: { x, y, z: 0 }, column: { b: 0.3, h: 0.3 }, service: action(N), lateralLeftOut: 0, combos: [action(1.4 * N)], soil: { name: 'S', allowable: 200 }, ...more,
} as FootingDemand);
const row = (d: FootingDemand): FootingRow => rulesFor(CODE).footingRow(d, fctx, undefined, fmt);
const grid = [{ name: 'A', axis: 'x' as const, at: 0 }, { name: 'B', axis: 'x' as const, at: 5 }, { name: '1', axis: 'y' as const, at: 0 }, { name: '2', axis: 'y' as const, at: 4 }];
const four = () => [row(demand(1, 0, 0, 500)), row(demand(2, 5, 0, 500)), row(demand(3, 0, 4, 500)), row(demand(4, 5, 4, 900))];
const outline = (ps: readonly Primitive[], r: FootingRow, x: number, y: number) => of(ps, 'polyline').some((p) => p.closed && p.points.length === 4
  && Math.abs(Math.min(...p.points.map((q) => q.x)) - (x - r.B / 2) * 1000) < 1e-3 && Math.abs(Math.max(...p.points.map((q) => q.y)) - (y + r.L / 2) * 1000) < 1e-3);

describe('a side dimensioned to the axes', () => {
  it('is cut at each axis that crosses it and its parts add up to it', () => {
    expect(sideParts(-0.75, 0.75, [0, 5], 0.25)).toEqual([[-0.75, 0], [0, 0.75]]);
    expect(sideParts(-0.1, 1.4, [0], 0.25)).toEqual([[-0.1, 1.4]]);
    fc.assert(fc.property(fc.double({ min: -10, max: 10, noNaN: true }), fc.double({ min: 0.5, max: 8, noNaN: true }), fc.array(fc.double({ min: -12, max: 20, noNaN: true }), { maxLength: 5 }), (lo, w, axes) => {
      const parts = sideParts(lo, lo + w, axes, 0.25);
      expect(parts.reduce((t, [a, b]) => t + b - a, 0)).toBeCloseTo(w, 9);
      expect(parts[0]![0]).toBe(lo);
      expect(parts[parts.length - 1]![1]).toBe(lo + w);
    }));
  });
});

describe('the foundation plan', () => {
  it('draws each footing round its column, off it by its eccentricity', () => {
    const rows = four(), ps = foundationPlanDrawing(rows, [], grid, o)!.primitives;
    for (const r of rows) expect(outline(ps, r, r.demand.at.x + r.ex, r.demand.at.y + r.ey)).toBe(true);
    const moved = { ...rows[0]!, ex: 0.4, ey: -0.2 };
    expect(foundationSite(moved, CODE).box).toEqual({ x0: 0.4 - moved.B / 2, y0: -0.2 - moved.L / 2, x1: 0.4 + moved.B / 2, y1: -0.2 + moved.L / 2 });
  });

  it('writes each half to the axis, the axes apart and overall, and no label over another, a footing or a dimension', () => {
    const rows = four(), d = foundationPlanDrawing(rows, [], grid, o)!, dims = of(d.primitives, 'dimension').map((p) => p.text);
    const half = fmt(rows[0]!.B * 50, Number.isInteger(Math.round(rows[0]!.B * 1000) / 20) ? 0 : 1);
    expect(dims.filter((t) => t === half).length).toBeGreaterThanOrEqual(4);
    expect(dims).toContain('500');
    expect(dims).toContain('400');
    const texts = of(d.primitives, 'text').filter((t) => t.align === 'left').map((t) => ({ t: t.text, x0: t.at.x, x1: t.at.x + t.text.length * t.height * 0.6 * 50, y0: t.at.y, y1: t.at.y + t.height * 50 }));
    expect(texts.length).toBe(12);
    const hit = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => expect(hit(a, b), `${a.t} / ${b.t}`).toBe(false)));
    for (const r of rows) { const b = foundationSite(r, CODE).box, mm = { x0: b.x0 * 1000, x1: b.x1 * 1000, y0: b.y0 * 1000, y1: b.y1 * 1000 }; for (const t of texts) expect(hit(t, mm), t.t).toBe(false); }
  });

  it('shows where a footing left out stands, says so, and gives it no size', () => {
    const [a, b] = four(), ps = foundationPlanDrawing([a!], [b!], grid, o)!.primitives, texts = of(ps, 'text').map((t) => t.text);
    expect(outline(ps, b!, 5, 0)).toBe(true);
    expect(texts.filter((t) => t === 'rcSheets.fig.unverified').length).toBe(1);
    expect(texts.filter((t) => t.startsWith('z = ')).length).toBe(1);
    expect(foundationPlanDrawing([], [b!], grid, o)).toBeNull();
  });

  it('dimensions the columns to one another where the model has no grid', () => {
    expect(of(foundationPlanDrawing(four(), [], [], o)!.primitives, 'dimension').map((p) => p.text)).toEqual(expect.arrayContaining(['500', '400']));
  });

  it('draws a core by its walls, not by the box they fill, open where they close a void', () => {
    const u = [[0, 0], [2.4, 0], [2.4, 0.2], [0.2, 0.2], [0.2, 2], [0, 2]].map(([x, y]) => ({ x: x!, y: y! }));
    const core = (holes?: Array<typeof u>) => row(demand(9, 1.2, 1, 900, { name: 'M1 + M2', column: { b: 2.4, h: 2, area: 0.84 }, pier: { key: 'p', nodes: [9], walls: [], outline: u, ...(holes ? { holes } : {}) } } as Partial<FootingDemand>));
    const others = [row(demand(2, 8, 0, 500)), row(demand(3, 8, 6, 500))];
    const ps = foundationPlanDrawing([core(), ...others], [], [], o)!.primitives, filled = of(ps, 'polyline').filter((p) => p.fill);
    expect(filled.map((p) => p.points.length).sort()).toEqual([4, 4, 6]);
    expect(of(ps, 'line').some((l) => Math.abs(l.a.x - 1200) < 1 && Math.abs(l.b.x - 1200) < 1)).toBe(true);
    const closed = foundationPlanDrawing([core([u.map((p) => ({ x: p.x / 4 + 0.5, y: p.y / 4 + 0.5 }))]), ...others], [], [], o)!.primitives;
    expect(of(closed, 'polyline').filter((p) => p.points.length === 6).map((p) => p.fill)).toEqual([false, false]);
  });

  it('dimensions one footing once, its sides in the chain of the axes', () => {
    const only = row(demand(1, 0, 0, 500)), ps = foundationPlanDrawing([only], [], [], o)!.primitives, dims = of(ps, 'dimension');
    expect(dims.length).toBe(6);
    const sides = of(ps, 'line').filter((l) => l.layer === 'ST-HORM');
    expect(sides.length).toBe(4);
    expect(Math.min(...sides.map((l) => l.a.x))).toBeCloseTo(-only.B * 500, 3);
    expect(Math.max(...sides.map((l) => l.b.y))).toBeCloseTo(only.L * 500, 3);
  });

  it('runs a strap beam from the side of its footing to the side of its partner', () => {
    const inner = demand(2, 5, 0, 900);
    const edge = row(demand(1, 0.15, 0, 500, { edge: { anchor: [-1, 0], source: 'lines', balance: 'strap', partners: [{ axis: 'x', key: inner.key, nodeId: 2, name: 'C2', L: 4.85, column: { b: 0.3, h: 0.3 }, permanent: 700 }] } } as never));
    expect(edge.edge?.straps.length).toBe(1);
    const sites = [edge, row(inner)].map((r) => foundationSite(r, CODE)), [band] = strapBands(sites, CODE);
    expect(sites[0]!.box.x0).toBeCloseTo(0, 6);
    expect(band!.box.x0).toBeCloseTo(sites[0]!.box.x1, 9);
    expect(band!.box.x1).toBeCloseTo(sites[1]!.box.x0, 9);
    expect(band!.box.y1 - band!.box.y0).toBeCloseTo(edge.edge!.straps[0]!.b, 9);
  });
});

describe('the footings’ schedule', () => {
  it('holds every footing once, those alike in one row, and only the columns some footing uses', () => {
    const rows = four(), t = foundationTable(rows, new Set(), { ...o, maxHeight: 250 }), texts = t.flatMap((d) => of(d.primitives, 'text').map((p) => p.text));
    expect(t.length).toBe(1);
    expect(texts).toContain('C1–C3');
    expect(texts).toContain('C4');
    expect(texts).toContain('3');
    expect(texts).not.toContain('rcSheets.foot.piles');
    expect(texts).not.toContain('rcSheets.foot.mesh.top');
  });

  it('marks the one set by hand that does not verify and goes on over pages', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ ...row(demand(i + 1, i * 4, 0, 500)), founding: -1 - i / 10 }));
    const t = foundationTable(rows, new Set([rows[3]!.key]), { ...o, maxHeight: 120 }), texts = t.flatMap((d) => of(d.primitives, 'text').map((p) => p.text));
    expect(t.length).toBeGreaterThan(1);
    for (const d of t) expect(d.height).toBeLessThanOrEqual(120);
    expect(texts.filter((x) => /^C\d+$/.test(x)).length).toBe(30);
    expect(texts.filter((x) => x === 'rcSheets.fig.unverified').length).toBe(1);
  });
});

it('the set of the footings opens with the plan and the schedule; one footing alone has neither', () => {
  const rows = { line: [], beam: [], column: [], slab: [], slabPlan: [], wall: [], footing: four(), axes: grid, levels: ['N0'] };
  const opt = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: CODE, endZones: false, slabCover: 0.02, fmt, tr };
  const set = planDrawings(rows, { families: ['footing'], levels: null }, opt);
  expect(set.drawings.slice(0, 2).map((d) => d.key)).toEqual(['foundation:plan', 'foundation:table-1']);
  expect(set.drawings[0]).toMatchObject({ scale: 50, floors: ['N0'], group: 'rcSheets.tab.footing' });
  expect(planDrawings(rows, { families: [], levels: null, element: 'footing:n1' }, opt).drawings.some((d) => d.key.startsWith('foundation:'))).toBe(false);
  expect(planDrawings(rows, { families: ['footing'], levels: ['N9'] }, opt).drawings).toEqual([]);
});

describe('a text broken into lines', () => {
  it('loses no word, and no line passes its width', () => {
    fc.assert(fc.property(fc.array(fc.stringMatching(/^[a-zñ下端筋×0-9]{1,30}$/), { minLength: 1, maxLength: 8 }), fc.integer({ min: 4, max: 30 }), (words, n) => {
      const lines = wrapped(words.join(' '), n);
      expect(lines.join('').replaceAll(' ', '')).toBe(words.join(''));
      for (const l of lines) expect([...l].reduce((k, c) => k + (/[下端筋]/.test(c) ? 2 : 1), 0)).toBeLessThanOrEqual(n);
    }));
    expect(wrapped('Inferior según X ×100', 21)).toEqual(['Inferior según X ×100']);
    expect(wrapped('Superior a lo largo ×121', 21)).toEqual(['Superior a lo largo', '×121']);
  });
});
