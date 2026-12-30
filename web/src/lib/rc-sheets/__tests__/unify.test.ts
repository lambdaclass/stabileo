import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { LineAdopted } from '../beam-line';
import type { ColumnRow } from '../column-row';
import type { FootingAdopted } from '../footing-types';
import type { Adopted, ColumnAdopted, SlabAdopted } from '../types';
import { barsKey, changedItems, joinBars, joinSet, kindsOf, likeOthers, unifyItems, unifyTypes, type UnifyFamily, type UnifyItem } from '../unify';

const dia = fc.constantFrom(8, 10, 12, 16, 20, 25);
const group = fc.record({ count: fc.integer({ min: 0, max: 8 }), dia });
const spacing = fc.constantFrom(0.1, 0.125, 0.15, 0.175, 0.2, 0.25);
const mesh = fc.record({ dia, spacing });
const column: fc.Arbitrary<ColumnAdopted> = fc.record({ corner: dia, nx: fc.integer({ min: 0, max: 5 }), dx: dia, ny: fc.integer({ min: 0, max: 5 }), dy: dia, tieDia: fc.constantFrom(6, 8, 10), tieSpacing: spacing });
const line: fc.Arbitrary<LineAdopted> = fc.record({
  bottom: group, top: group, supportTop: fc.array(group, { minLength: 3, maxLength: 3 }), spanBottom: fc.array(group, { minLength: 2, maxLength: 2 }),
  stirrups: fc.array(fc.record({ dia: fc.constantFrom(6, 8, 10), legs: fc.constantFrom(2, 4), spacing }), { minLength: 2, maxLength: 2 }),
});
const slab: fc.Arbitrary<SlabAdopted> = fc.record({ bottomX: mesh, bottomY: mesh, topX: mesh, topY: mesh });
const side = fc.integer({ min: 10, max: 40 }).map((x) => x / 10);
const footing: fc.Arbitrary<FootingAdopted> = fc.record({ B: side, L: side, h: fc.integer({ min: 6, max: 16 }).map((x) => x / 20), ex: fc.constant(0), ey: fc.constant(0), x: mesh, y: mesh, dowels: fc.record({ count: fc.integer({ min: 4, max: 16 }), dia }) });

const as = (g: { count: number; dia: number }) => g.count * g.dia ** 2;
const am = (m: { dia: number; spacing: number }) => m.dia ** 2 / m.spacing;
const least = (a: number, b: number) => expect(a).toBeGreaterThanOrEqual(b - 1e-9);

const PARTS: Record<UnifyFamily, (a: never) => number[]> = {
  column: (a: ColumnAdopted) => [a.corner, a.nx * a.dx ** 2, a.ny * a.dy ** 2, a.tieDia, 1 / a.tieSpacing],
  line: (a: LineAdopted) => [as(a.bottom), as(a.top), ...a.supportTop.map(as), ...a.spanBottom.map(as), ...a.stirrups!.flatMap((s) => [s.dia, s.legs, 1 / s.spacing])],
  slab: (a: SlabAdopted) => [a.bottomX, a.bottomY, a.topX, a.topY].map(am),
  footing: (a: FootingAdopted) => [a.B, a.L, a.h, am(a.x), am(a.y), as(a.dowels!)],
};
const CASES: Array<[UnifyFamily, fc.Arbitrary<Adopted>]> = [['column', column], ['line', line], ['slab', slab], ['footing', footing]];

const item = (key: string, own: ColumnAdopted, over: Partial<UnifyItem> = {}): UnifyItem =>
  ({ key, name: key, family: 'column', set: 's', own, cost: (a) => { const c = a as ColumnAdopted; return 4 * c.corner ** 2 + 2 * c.nx * c.dx ** 2 + 2 * c.ny * c.dy ** 2 + c.tieDia ** 2 / c.tieSpacing; }, ...over });

describe('two arrangements joined', () => {
  it.each(CASES)('%s: have no less than either in any part, whichever comes first', (family, arb) => {
    fc.assert(fc.property(arb, arb, (a, b) => {
      const j = joinBars(family, a, b), parts = PARTS[family] as (x: Adopted) => number[];
      const [pj, pa, pb, back] = [parts(j), parts(a), parts(b), parts(joinBars(family, b, a))];
      pj.forEach((x, i) => { least(x, pa[i]!); least(x, pb[i]!); expect(x).toBeCloseTo(Math.max(pa[i]!, pb[i]!), 9); expect(back[i]).toBeCloseTo(x, 9); });
    }));
  });

  it.each(CASES)('%s: one joined with itself stays as it is', (family, arb) => {
    fc.assert(fc.property(arb, (a) => { expect(barsKey(joinBars(family, a, a))).toBe(barsKey(a)); }));
  });

  it('two round columns keep their ring, the heavier of the two, and never become four corner bars', () => {
    const base: ColumnAdopted = { corner: 16, nx: 0, dx: 16, ny: 0, dy: 16, ring: 8, tieDia: 8, tieSpacing: 0.2 };
    const joined = joinBars('column', base, { ...base, ring: 6, corner: 20, dx: 20, dy: 20, tieDia: 6, tieSpacing: 0.15 });
    expect(joined).toEqual({ ...base, ring: 6, corner: 20, dx: 20, dy: 20, tieSpacing: 0.15 });
  });

  it('a column keeps the inner rows and the confinement crossties either has', () => {
    const base: ColumnAdopted = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 6, tieSpacing: 0.2 };
    const j = joinBars('column', { ...base, inner: { nx: 1, ny: 0, dia: 16 }, confined: { x: 2, y: 0 } }, { ...base, confined: { x: 1, y: 1 } }) as ColumnAdopted;
    expect(j.inner).toEqual({ nx: 1, ny: 0, dia: 16 });
    expect(j.confined).toEqual({ x: 2, y: 1 });
  });

  it('a column keeps the inner bars of each direction, whichever has them', () => {
    const base: ColumnAdopted = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 6, tieSpacing: 0.2 };
    const inside = (i: ColumnAdopted['inner']): ColumnAdopted => ({ ...base, ...(i ? { inner: i } : {}) });
    const joined = (p: ColumnAdopted['inner'], q: ColumnAdopted['inner']) => (joinBars('column', inside(p), inside(q)) as ColumnAdopted).inner;
    expect(joined({ nx: 2, ny: 0, dia: 16 }, { nx: 0, ny: 2, dia: 16 })).toEqual({ nx: 2, ny: 2, dia: 16 });
    const inner = fc.option(fc.record({ nx: fc.integer({ min: 0, max: 4 }), ny: fc.integer({ min: 0, max: 4 }), dia }, { requiredKeys: ['nx', 'ny', 'dia'] }).chain((i) => fc.constantFrom<ColumnAdopted['inner']>(i, { ...i, rows: 1 }, { ...i, rows: 2 })), { nil: undefined });
    const area = (i: ColumnAdopted['inner'], k: 'nx' | 'ny') => (i ? i[k] * (i.rows ?? 1) * i.dia ** 2 : 0);
    fc.assert(fc.property(inner, inner, (p, q) => {
      const j = joined(p, q);
      expect(joined(q, p)).toEqual(j);
      expect(joined(p, p)).toEqual(p);
      for (const k of ['nx', 'ny'] as const) { least(area(j, k), area(p, k)); least(area(j, k), area(q, k)); }
    }), { seed: 3135, numRuns: 400 });
  });
});

describe('a set of like members', () => {
  const set = fc.array(column, { minLength: 1, maxLength: 9 }).map((cs) => cs.map((c, i) => item(`c${i}`, c)));

  it('keeps every member once, within the extra admitted, each with no less than its own', () => {
    fc.assert(fc.property(set, fc.constantFrom(0, 0.05, 0.1, 0.3), (items, extra) => {
      const types = joinSet(items, extra);
      expect(types.flatMap((x) => x.items.map((it) => it.key)).sort()).toEqual(items.map((it) => it.key).sort());
      const own = items.reduce((s, it) => s + it.cost(it.own), 0);
      expect(types.reduce((s, x) => s + x.items.reduce((q, it) => q + it.cost(x.adopted), 0), 0)).toBeLessThanOrEqual(own * (1 + extra) + 1e-6);
      for (const x of types) for (const it of x.items) PARTS.column(it.own as never).forEach((v, i) => least(PARTS.column(x.adopted as never)[i]!, v));
      expect(new Set(types.map((x) => barsKey(x.adopted))).size).toBeLessThanOrEqual(new Set(items.map((it) => barsKey(it.own))).size);
    }));
  });

  it('does not depend on the order the members come in', () => {
    const own = (corner: number): ColumnAdopted => ({ corner, nx: 0, dx: 12, ny: 0, dy: 12, tieDia: 6, tieSpacing: 0.15 });
    const items = [item('a', own(12)), item('b', own(16)), item('c', own(25)), item('d', own(16))];
    const read = (l: UnifyItem[]) => joinSet(l, 0.1).map((x) => x.items.map((it) => it.key).sort().join('+')).sort();
    expect(read([...items].reverse())).toEqual(read(items));
    expect(read(items)).toEqual(['a+b+d', 'c'].sort());
  });

  it('with no extra admitted, only like bars are together', () => {
    const own = (corner: number): ColumnAdopted => ({ corner, nx: 0, dx: 12, ny: 0, dy: 12, tieDia: 6, tieSpacing: 0.15 });
    const types = joinSet([item('a', own(12)), item('b', own(16)), item('c', own(16))], 0);
    expect(types.map((x) => x.items.length).sort()).toEqual([1, 2]);
    expect(changedItems(types)).toEqual([]);
  });

  it('members of different sets are never joined, and each set counts its own kinds', () => {
    const c: ColumnAdopted = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 6, tieSpacing: 0.2 };
    const types = unifyTypes([item('a', c), item('b', { ...c, corner: 20 }, { set: 't' })], 0.5);
    expect(types).toHaveLength(2);
    expect(kindsOf([{ set: 's', adopted: c }, { set: 't', adopted: c }, { set: 't', adopted: { ...c } }])).toBe(2);
  });
});

describe('which members can share', () => {
  const c = (key: string, over: Partial<ColumnRow> = {}): ColumnRow => ({
    family: 'column', key, name: key, level: 'L1', b: 0.4, h: 0.4, length: 3, status: 'ok', demand: {} as ColumnRow['demand'],
    adopted: { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 6, tieSpacing: 0.2 }, ...over,
  }) as ColumnRow;
  const rows = (column: ColumnRow[]) => ({ line: [], column, slab: [], footing: [] });

  it('leaves out what does not verify and what was set by hand, and keeps storeys and sections apart', () => {
    const items = unifyItems(rows([c('a'), c('b', { status: 'fail' }), c('c'), c('d', { level: 'L2' }), c('e', { b: 0.3 }), c('f', { status: 'none' })]), new Set(['c']));
    expect(items.map((it) => it.key)).toEqual(['a', 'd', 'e']);
    expect(new Set(items.map((it) => it.set)).size).toBe(3);
  });

  it('keeps round columns apart from square ones of their width, and spirals from ties', () => {
    const demand = { round: true } as ColumnRow['demand'], ring = { corner: 16, nx: 0, dx: 16, ny: 0, dy: 16, ring: 8, tieDia: 8, tieSpacing: 0.1 };
    const items = unifyItems(rows([c('a'), c('b', { demand, adopted: ring }), c('c', { demand, adopted: ring }), c('d', { demand, adopted: { ...ring, spiral: true } })]), new Set());
    const [square, tied, too, wound] = items.map((it) => it.set);
    expect(too).toBe(tied);
    expect(new Set([square, tied, wound]).size).toBe(3);
  });

  it('one gives its bars to those like it on its level, failing ones included, never over what was set by hand', () => {
    const own = { corner: 25, nx: 1, dx: 25, ny: 1, dy: 25, tieDia: 8, tieSpacing: 0.1 };
    const all = rows([c('a', { adopted: own }), c('b'), c('fails', { status: 'fail' }), c('mine'), c('same', { adopted: { ...own } }), c('up', { level: 'L2' }), c('thin', { b: 0.3 })]);
    const like = likeOthers(all, 'a', new Set(['a', 'mine']))!;
    expect(like.own).toEqual(own);
    expect(like.others.map((it) => it.key)).toEqual(['b', 'fails']);
    expect(likeOthers(all, 'nothing', new Set())).toBeNull();
  });

  it('weighs a column by its bars and ties', () => {
    const [it] = unifyItems(rows([c('a')]), new Set());
    const main = 8 * (Math.PI * 0.016 ** 2) / 4 * 7850 * 3, ties = (Math.PI * 0.006 ** 2) / 4 * 7850 * 1.6 * (3 / 0.2);
    expect(it!.cost(it!.own)).toBeCloseTo(main + ties, 6);
  });
});
