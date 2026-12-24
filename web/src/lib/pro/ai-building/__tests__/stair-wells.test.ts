import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping';
import { cutWells, lengthInside, NARROWEST, NOISE_AREA, wellOfRings } from '../stair-wells';

type Rect = [number, number, number, number];
const box = ([x0, y0, x1, y1]: Rect): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const well = (...rs: Rect[]): MultiPolygon => wellOfRings(rs.map(box));

/** Point in polygon by ray casting, the polygon's holes taken out: written here, not borrowed from the code under test. */
function inside(p: [number, number], poly: Polygon): boolean {
  let c = false;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/**
 * The plan cut into the cells of every x and y any rectangle or piece has: inside a cell nothing
 * changes, so its centre stands for it.
 */
function cells(slab: Rect, holes: Rect[], extra: Array<[number, number]> = []) {
  const xs = [...new Set([slab[0], slab[2], ...holes.flatMap((h) => [h[0], h[2]]), ...extra.map((p) => p[0])])].sort((a, b) => a - b);
  const ys = [...new Set([slab[1], slab[3], ...holes.flatMap((h) => [h[1], h[3]]), ...extra.map((p) => p[1])])].sort((a, b) => a - b);
  const out: Array<{ c: [number, number]; a: number }> = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const c: [number, number] = [(xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2];
    if (c[0] < slab[0] || c[0] > slab[2] || c[1] < slab[1] || c[1] > slab[3]) continue;
    out.push({ c, a: (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!) });
  }
  return out;
}
const inRect = (p: [number, number], [x0, y0, x1, y1]: Rect) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1;
const vertices = (pieces: Polygon[]) => pieces.flat(2) as Array<[number, number]>;

/** The slab left, by cells: its area and first moments, and how much of the plan the pieces get wrong (covered twice, or covered where they should not be or not where they should). */
function judge(slab: Rect, holes: Rect[], pieces: Polygon[]) {
  let area = 0, qx = 0, qy = 0, wrong = 0;
  for (const { c, a } of cells(slab, holes, vertices(pieces))) {
    const want = !holes.some((h) => inRect(c, h));
    const n = pieces.filter((p) => inside(c, p)).length;
    if (n > 1 || (n === 1) !== want) wrong += a;
    if (n === 1) { area += a; qx += a * c[1]; qy += a * c[0]; }
  }
  return { area, qx, qy, wrong };
}

const SLAB: Rect = [0, 0, 6, 4];

describe('a slab of 6 × 4 m cut around a stair well, judged cell by cell', () => {
  it('leaves 21 m² round a hole of 2 × 1.5 m on its edge, its first moments as computed by hand', () => {
    const hole: Rect = [2, 2.5, 4, 4];
    const cut = cutWells(box(SLAB), [well(hole)]);
    if (cut.kind !== 'cut') throw new Error(cut.kind);
    const j = judge(SLAB, [hole], cut.pieces);
    expect(j.wrong).toBeCloseTo(0, 9);
    expect(j.area).toBeCloseTo(21, 9);
    // 24 m² about x at 2 m less 3 m² at 3.25 m; about y at 3 m less 3 m² at 3 m.
    expect(j.qx).toBeCloseTo(24 * 2 - 3 * 3.25, 9);
    expect(j.qy).toBeCloseTo(24 * 3 - 3 * 3, 9);
    expect(cut.cut).toBeCloseTo(3, 9);
    expect(cut.slivers).toBeCloseTo(0, 9);
  });

  it('splits it in two when the well crosses it', () => {
    const hole: Rect = [2, -1, 4, 5];
    const cut = cutWells(box(SLAB), [well(hole)]);
    if (cut.kind !== 'cut') throw new Error(cut.kind);
    expect(cut.pieces).toHaveLength(2);
    const j = judge(SLAB, [hole], cut.pieces);
    expect(j.wrong).toBeCloseTo(0, 9);
    expect(j.area).toBeCloseTo(16, 9);
    expect(cut.cut).toBeCloseTo(8, 9);
  });

  it('keeps one slab with a hole round a well inside it', () => {
    const hole: Rect = [2, 1, 4, 2.5];
    const cut = cutWells(box(SLAB), [well(hole)]);
    if (cut.kind !== 'cut') throw new Error(cut.kind);
    expect(cut.pieces).toHaveLength(1);
    expect(cut.pieces[0]).toHaveLength(2);
    const j = judge(SLAB, [hole], cut.pieces);
    expect(j.wrong).toBeCloseTo(0, 9);
    expect(j.area).toBeCloseTo(21, 9);
  });

  it('stays whole when the well only touches its edge', () => {
    expect(cutWells(box(SLAB), [well([6, 1, 8, 3])])).toEqual({ kind: 'whole' });
  });

  it('counts two overlapping wells once', () => {
    const a: Rect = [1, 1, 3, 2], b: Rect = [2, 1.5, 4, 2.5];
    const cut = cutWells(box(SLAB), [well(a), well(b)]);
    if (cut.kind !== 'cut') throw new Error(cut.kind);
    expect(cut.cut).toBeCloseTo(2 + 2 - 0.5, 9);
    const j = judge(SLAB, [a, b], cut.pieces);
    expect(j.wrong).toBeCloseTo(0, 9);
    expect(j.area).toBeCloseTo(24 - 3.5, 9);
  });

  it('lets a strip narrower than 0.40 m beside the well go with it, and accounts for it apart from the well', () => {
    const hole: Rect = [2, 2.5, 4, 3.8];
    const cut = cutWells(box(SLAB), [well(hole)]);
    if (cut.kind !== 'cut') throw new Error(cut.kind);
    expect(cut.cut).toBeCloseTo(2.6, 9);
    expect(cut.slivers).toBeCloseTo(0.4, 9);
    const j = judge(SLAB, [[2, 2.5, 4, 4]], cut.pieces);
    expect(j.wrong).toBeCloseTo(0, 9);
    expect(j.area).toBeCloseTo(21, 9);
  });
});

describe('what counts as a slab over a stair', () => {
  it('a slab 0.10 m over the side of a flight along 1.4 m is over it, though it is little area', () => {
    expect(cutWells([[1.1, 1.6], [3, 1.6], [3, 5], [1.1, 5]], [well([0, 0, 1.2, 3])]).kind).toBe('cut');
  });

  it('two small intrusions over two flights side by side are judged together', () => {
    expect(cutWells([[0, 2.9], [2.4, 2.9], [2.4, 5], [0, 5]], [well([0, 0, 1.2, 3]), well([1.2, 0, 2.4, 3])]).kind).toBe('cut');
  });

  it('drawing noise is not: a strip under, at and over the noise area', () => {
    const strip = (a: number) => cutWells([[0, 3 - a], [1, 3 - a], [1, 5], [0, 5]], [well([0, 0, 1, 3])]).kind;
    expect(strip(NOISE_AREA * 0.5)).toBe('whole');
    expect(strip(NOISE_AREA)).toBe('whole');
    expect(strip(NOISE_AREA * 2)).toBe('cut');
  });

  it('a strip beside the well just under, at and just over 0.40 m', () => {
    const lost = (gap: number) => { const c = cutWells(box(SLAB), [well([2, 1, 4, 4 - gap])]); return c.kind === 'cut' ? c.slivers : -1; };
    expect(lost(NARROWEST - 0.01)).toBeCloseTo(2 * (NARROWEST - 0.01), 6);
    expect(lost(NARROWEST)).toBeCloseTo(0, 6);
    expect(lost(NARROWEST + 0.01)).toBeCloseTo(0, 6);
  });
});

describe('a walking line measured against a well', () => {
  it('measures the same length however many points the same line is drawn with', () => {
    const w = well([0, 0, 2, 5]);
    expect(lengthInside([[1, 1], [1, 4], [1, 9]], w)).toBeCloseTo(4, 9);
    expect(lengthInside([[1, 1], [1, 4], [1, 5], [1, 6], [1, 7], [1, 8], [1, 9]], w)).toBeCloseTo(4, 9);
  });
});

const shoelace = (r: Ring) => Math.abs(r.reduce((x, q, i) => { const n = r[(i + 1) % r.length]!; return x + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
const polyArea = (p: Polygon) => shoelace(p[0]!) - p.slice(1).reduce((s, h) => s + shoelace(h), 0);

/** The same cut moved, turned by a quarter, mirrored, its rings walked the other way, with points added along its sides. */
function variants(slab: Rect, hole: Rect) {
  const t = (f: (p: [number, number]) => [number, number]) => (r: Ring): Ring => r.map((p) => f([p[0], p[1]]));
  const dense = (r: Ring): Ring => r.flatMap((p, i) => { const q = r[(i + 1) % r.length]!; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as [number, number]]; });
  const moves: Array<[string, (p: [number, number]) => [number, number]]> = [
    ['as drawn', (p) => p], ['moved', (p) => [p[0] + 1234.5, p[1] - 987.25]], ['turned', (p) => [-p[1], p[0]]], ['mirrored', (p) => [-p[0], p[1]]],
    ['at the far edge of the plan the AI may write in', (p) => [p[0] + 4990, p[1] - 4990]],
  ];
  return moves.flatMap(([name, f]) => [
    { name, slab: t(f)(box(slab)), hole: t(f)(box(hole)) },
    { name: `${name}, rings reversed`, slab: [...t(f)(box(slab))].reverse(), hole: [...t(f)(box(hole))].reverse() },
    { name: `${name}, points added`, slab: dense(t(f)(box(slab))), hole: dense(t(f)(box(hole))) },
  ]);
}

describe('the cut under moves that change nothing', () => {
  it('gives the same areas whatever the move', () => {
    for (const v of variants(SLAB, [2, 2.5, 4, 4])) {
      const c = cutWells(v.slab, [wellOfRings([v.hole])]);
      if (c.kind !== 'cut') throw new Error(`${v.name}: ${c.kind}`);
      expect(c.pieces.reduce((s, p) => s + polyArea(p), 0), v.name).toBeCloseTo(21, 6);
      expect(c.cut, v.name).toBeCloseTo(3, 6);
    }
  });

  // FC_SEED and FC_RUNS replay or lengthen the search; fast-check prints the seed and the shrunk case on failure.
  it('keeps the slab\'s area, any well: pieces, cut and slivers add up to it, and no piece lies over the well', () => {
    const seed = Number(process.env.FC_SEED ?? 20261221), numRuns = Number(process.env.FC_RUNS ?? 200);
    const coord = fc.integer({ min: -20, max: 80 }).map((v) => v / 10);
    fc.assert(fc.property(coord, coord, coord, coord, (a, b, c, d) => {
      const hole: Rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
      if (hole[2] - hole[0] < 0.2 || hole[3] - hole[1] < 0.2) return;
      const cut = cutWells(box(SLAB), [well(hole)]);
      if (cut.kind === 'whole') { expect(judge(SLAB, [hole], [[box(SLAB)]]).wrong).toBeLessThanOrEqual(NOISE_AREA + 1e-9); return; }
      expect(judge(SLAB, [hole], cut.pieces).area + cut.cut + cut.slivers).toBeCloseTo(24, 6);
      const over = cells(SLAB, [hole], vertices(cut.pieces)).filter(({ c }) => inRect(c, hole) && cut.pieces.some((p) => inside(c, p)));
      expect(over).toEqual([]);
    }), { seed, numRuns });
  });
});
