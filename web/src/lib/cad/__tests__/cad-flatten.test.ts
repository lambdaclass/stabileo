import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseCadDxf } from '../parse';
import { flattenCad } from '../flatten';
import type { CadDocument, CadEntity } from '../types';
import { writeDxf, type Shape } from './dxf-writer-fixture';

/** Long run on request, with shrinking: CAD_PROPS_RUNS=5000 npx vitest run cad-flatten. */
const RUNS = Number(process.env.CAD_PROPS_RUNS ?? 60);
const SEED = Number(process.env.CAD_PROPS_SEED ?? 20261225);

type Pt = [number, number];

/** The placement written out by hand: at + R(rot)·(sx·(p − base)ₓ, sy·(p − base)ᵧ). */
function place(p: Pt, ins: { at: Pt; sx: number; sy: number; rot: number }, base: Pt = [0, 0]): Pt {
  const u = (p[0] - base[0]) * ins.sx, v = (p[1] - base[1]) * ins.sy, t = (ins.rot * Math.PI) / 180;
  return [ins.at[0] + u * Math.cos(t) - v * Math.sin(t), ins.at[1] + u * Math.sin(t) + v * Math.cos(t)];
}

/** Points that pin a shape down whatever direction it is listed in: a line's ends, an arc's ends and middle, a circle's centre and a point on it. */
function samples(e: CadEntity): Pt[] {
  switch (e.kind) {
    case 'line': return [[e.a.x, e.a.y], [e.b.x, e.b.y]];
    case 'polyline': return e.pts.map((p) => [p.x, p.y]);
    case 'arc': {
      let a1 = e.endAngle; if (a1 <= e.startAngle) a1 += 2 * Math.PI;
      return [e.startAngle, (e.startAngle + a1) / 2, a1].map((a) => [e.center.x + e.r * Math.cos(a), e.center.y + e.r * Math.sin(a)]);
    }
    case 'circle': return [[e.center.x, e.center.y], [e.center.x + e.r, e.center.y]];
    case 'text': return [[e.at.x, e.at.y]];
    case 'insert': return [[e.at.x, e.at.y]];
  }
}

type Sig = { kind: string; pts: Pt[] };
const key = (pts: Pt[], kind: string): Sig => ({ kind, pts: [...pts].sort((p, q) => p[0] - q[0] || p[1] - q[1]) });
const signature = (doc: CadDocument): Sig[] => flattenCad(doc).entities.map((e) => key(samples(e), e.kind));

/** The same shapes, one to one, each point within a millionth of the drawing's size. */
function expectSameShapes(got: Sig[], want: Sig[]) {
  expect(got.map((g) => g.kind).sort()).toEqual(want.map((w) => w.kind).sort());
  const free = [...got];
  const close = (a: Sig, b: Sig) => a.kind === b.kind && a.pts.length === b.pts.length && b.pts.every((p) => a.pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-6 * (1 + Math.hypot(p[0], p[1]))));
  for (const w of want) {
    const i = free.findIndex((g) => close(g, w));
    expect(i, `${w.kind} ${JSON.stringify(w.pts)} among ${JSON.stringify(free)}`).toBeGreaterThanOrEqual(0);
    free.splice(i, 1);
  }
}

const coord = fc.double({ min: -50, max: 50, noNaN: true, noDefaultInfinity: true }).map((v) => Math.round(v * 1000) / 1000);
const pt = fc.tuple(coord, coord);
const distinct = (pts: Pt[]) => pts.every((p, i) => pts.every((q, j) => i === j || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3));
/** No degenerate shapes: the parser drops a zero-length line or polyline, and closes an open one whose ends meet, by design. */
const shape: fc.Arbitrary<Shape> = fc.oneof(
  fc.record({ t: fc.constant('line' as const), layer: fc.constant('0'), a: pt, b: pt }).filter((l) => distinct([l.a, l.b])),
  fc.record({ t: fc.constant('arc' as const), layer: fc.constant('0'), c: pt, r: fc.double({ min: 0.1, max: 5, noNaN: true }), a0: fc.integer({ min: 0, max: 359 }), a1: fc.integer({ min: 0, max: 359 }) }).filter((a) => a.a0 !== a.a1),
  fc.record({ t: fc.constant('circle' as const), layer: fc.constant('0'), c: pt, r: fc.double({ min: 0.1, max: 5, noNaN: true }) }),
  fc.record({ t: fc.constant('poly' as const), layer: fc.constant('0'), pts: fc.array(pt, { minLength: 2, maxLength: 5 }).filter(distinct), closed: fc.boolean() }),
);
const similarity = fc.record({
  at: pt,
  rot: fc.integer({ min: -180, max: 180 }),
  s: fc.double({ min: 0.2, max: 4, noNaN: true }).map((v) => Math.round(v * 100) / 100),
  mirror: fc.boolean(),
});

const arcEnds = (s: Extract<Shape, { t: 'arc' }>) => [s.a0, s.a1];

/** A shape placed by hand, as the explicit entity the block stands for (arcs by their sampled points). */
function placedSamples(s: Shape, ins: { at: Pt; sx: number; sy: number; rot: number }, base: Pt = [0, 0]): Sig {
  const P = (p: Pt) => place(p, ins, base);
  switch (s.t) {
    case 'line': return key([P(s.a), P(s.b)], 'line');
    case 'poly': return key(s.pts.map(P), 'polyline');
    case 'circle': {
      const sc = Math.abs(ins.sx);
      const c = P(s.c);
      return key([c, [c[0] + s.r * sc, c[1]]], 'circle');
    }
    case 'arc': {
      const [a0, a1d] = arcEnds(s);
      let a1 = a1d; if (a1 <= a0) a1 += 360;
      const at = (d: number): Pt => P([s.c[0] + s.r * Math.cos((d * Math.PI) / 180), s.c[1] + s.r * Math.sin((d * Math.PI) / 180)]);
      return key([at(a0), at((a0 + a1) / 2), at(a1)], 'arc');
    }
    default: return key([], 'none');
  }
}

describe('drawing blocks through: an insert stands for its block placed by hand', () => {
  it('a block placed by a similarity (turn, scale, mirror) is its shapes placed one by one', () => {
    fc.assert(fc.property(fc.array(shape, { minLength: 1, maxLength: 6 }), similarity, pt, (shapes, sim, base) => {
      const ins = { at: sim.at, sx: sim.mirror ? -sim.s : sim.s, sy: sim.s, rot: sim.rot };
      const doc = parseCadDxf(writeDxf({ blocks: [{ name: 'B', base, shapes }], entities: [{ t: 'insert', layer: 'L', block: 'B', at: ins.at, sx: ins.sx, sy: ins.sy, rot: ins.rot }] }), 'x.dxf');
      expectSameShapes(signature(doc), shapes.map((s) => placedSamples(s, ins, base)));
    }), { numRuns: RUNS, seed: SEED });
  });

  it('a nested block is the composition of the two placements', () => {
    fc.assert(fc.property(fc.array(shape, { minLength: 1, maxLength: 4 }), similarity, similarity, (shapes, outer, inner) => {
      const o = { at: outer.at, sx: outer.s, sy: outer.s, rot: outer.rot };
      const i = { at: inner.at, sx: inner.mirror ? -inner.s : inner.s, sy: inner.s, rot: inner.rot };
      const doc = parseCadDxf(writeDxf({
        blocks: [{ name: 'IN', shapes }, { name: 'OUT', shapes: [{ t: 'insert', layer: '0', block: 'IN', at: i.at, sx: i.sx, sy: i.sy, rot: i.rot }] }],
        entities: [{ t: 'insert', layer: 'L', block: 'OUT', at: o.at, sx: o.sx, sy: o.sy, rot: o.rot }],
      }), 'x.dxf');
      const flat = parseCadDxf(writeDxf({ blocks: [{ name: 'IN', shapes }], entities: [] }), 'y.dxf');
      void flat;
      const expected: Sig[] = shapes.map((s) => {
        const both = (p: Pt) => place(place(p, i), o);
        const viaBoth = { ...s } as Shape;
        if (s.t === 'line') return key([both(s.a), both(s.b)], 'line');
        if (s.t === 'poly') return key(s.pts.map(both), 'polyline');
        if (s.t === 'circle') { const c = both(s.c); return key([c, [c[0] + s.r * outer.s * inner.s, c[1]]], 'circle'); }
        if (s.t === 'arc') {
          let a1 = s.a1; if (a1 <= s.a0) a1 += 360;
          const at = (d: number): Pt => both([s.c[0] + s.r * Math.cos((d * Math.PI) / 180), s.c[1] + s.r * Math.sin((d * Math.PI) / 180)]);
          return key([at(s.a0), at((s.a0 + a1) / 2), at(a1)], 'arc');
        }
        return key([], String(viaBoth));
      });
      expectSameShapes(signature(doc), expected);
    }), { numRuns: RUNS, seed: SEED });
  });

  it('an array insert inside a block is its copies written out one by one', () => {
    fc.assert(fc.property(fc.array(shape, { minLength: 1, maxLength: 3 }), fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 3 }), coord, coord, fc.integer({ min: -90, max: 90 }), (shapes, cols, rows, dc, dr, rot) => {
      const arrayDoc = parseCadDxf(writeDxf({
        blocks: [{ name: 'S', shapes }, { name: 'G', shapes: [{ t: 'insert', layer: '0', block: 'S', at: [1, 2], rot, cols, rows, dc, dr }] }],
        entities: [{ t: 'insert', layer: 'L', block: 'G', at: [0, 0] }],
      }), 'a.dxf');
      const copies: Shape[] = [];
      const t = (rot * Math.PI) / 180;
      for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
        const ux = k * dc, uy = j * dr;
        copies.push({ t: 'insert', layer: '0', block: 'S', at: [1 + ux * Math.cos(t) - uy * Math.sin(t), 2 + ux * Math.sin(t) + uy * Math.cos(t)], rot });
      }
      const explicit = parseCadDxf(writeDxf({ blocks: [{ name: 'S', shapes }, { name: 'G', shapes: copies }], entities: [{ t: 'insert', layer: 'L', block: 'G', at: [0, 0] }] }), 'b.dxf');
      expectSameShapes(signature(arrayDoc), signature(explicit));
    }), { numRuns: RUNS, seed: SEED });
  });

  it('the order of a block\'s entities changes nothing drawn', () => {
    fc.assert(fc.property(fc.array(shape, { minLength: 2, maxLength: 6 }), similarity, (shapes, sim) => {
      const ins = { t: 'insert' as const, layer: 'L', block: 'B', at: sim.at, sx: sim.s, sy: sim.s, rot: sim.rot };
      const a = parseCadDxf(writeDxf({ blocks: [{ name: 'B', shapes }], entities: [ins] }), 'a.dxf');
      const b = parseCadDxf(writeDxf({ blocks: [{ name: 'B', shapes: [...shapes].reverse() }], entities: [ins] }), 'b.dxf');
      expectSameShapes(signature(a), signature(b));
    }), { numRuns: RUNS, seed: SEED });
  });

  it('a stretched circle or arc becomes a polyline through its points, no longer circular', () => {
    const doc = parseCadDxf(writeDxf({
      blocks: [{ name: 'C', shapes: [{ t: 'circle', layer: '0', c: [0, 0], r: 1 }, { t: 'arc', layer: '0', c: [0, 0], r: 1, a0: 0, a1: 90 }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'C', at: [10, 0], sx: 2, sy: 1 }],
    }), 'x.dxf');
    const out = flattenCad(doc).entities;
    expect(out.map((e) => e.kind)).toEqual(['polyline', 'polyline']);
    const ring = out[0] as Extract<CadEntity, { kind: 'polyline' }>;
    expect(ring.closed).toBe(true);
    for (const p of ring.pts) expect(((p.x - 10) / 2) ** 2 + p.y ** 2).toBeCloseTo(1, 9);
    const quarter = out[1] as Extract<CadEntity, { kind: 'polyline' }>;
    expect(quarter.closed).toBe(false);
    expect([quarter.pts[0]!.x, quarter.pts[0]!.y]).toEqual([12, 0]);
    expect(quarter.pts.at(-1)!.x).toBeCloseTo(10, 9);
    expect(quarter.pts.at(-1)!.y).toBeCloseTo(1, 9);
  });

  it('lengths scale by s and areas by s², and thickness between two faces does not change under a turn', () => {
    fc.assert(fc.property(fc.double({ min: 0.1, max: 10, noNaN: true }), fc.integer({ min: 0, max: 359 }), (s, rot) => {
      const square: Shape = { t: 'poly', layer: '0', pts: [[0, 0], [2, 0], [2, 3], [0, 3]], closed: true };
      const faces: Shape[] = [{ t: 'line', layer: '0', a: [0, 0], b: [5, 0] }, { t: 'line', layer: '0', a: [0, 0.2], b: [5, 0.2] }];
      const doc = parseCadDxf(writeDxf({ blocks: [{ name: 'Q', shapes: [square] }, { name: 'F', shapes: faces }], entities: [
        { t: 'insert', layer: 'L', block: 'Q', at: [7, -3], sx: s, sy: s, rot },
        { t: 'insert', layer: 'L', block: 'F', at: [0, 0], rot },
      ] }), 'x.dxf');
      const [q, f1, f2] = flattenCad(doc).entities as [Extract<CadEntity, { kind: 'polyline' }>, Extract<CadEntity, { kind: 'line' }>, Extract<CadEntity, { kind: 'line' }>];
      const area = Math.abs(q.pts.reduce((acc, p, i) => { const r = q.pts[(i + 1) % q.pts.length]!; return acc + p.x * r.y - r.x * p.y; }, 0)) / 2;
      expect(area).toBeCloseTo(6 * s * s, 6);
      expect(Math.hypot(q.pts[1]!.x - q.pts[0]!.x, q.pts[1]!.y - q.pts[0]!.y)).toBeCloseTo(2 * s, 6);
      const ux = f1.b.x - f1.a.x, uy = f1.b.y - f1.a.y, L = Math.hypot(ux, uy);
      expect(Math.abs((f2.a.x - f1.a.x) * -uy / L + (f2.a.y - f1.a.y) * ux / L)).toBeCloseTo(0.2, 9);
    }), { numRuns: RUNS, seed: SEED });
  });

  it('far from the origin and at the extremes of scale, nothing comes out as NaN or Infinity', () => {
    fc.assert(fc.property(fc.array(shape, { minLength: 1, maxLength: 4 }), fc.double({ min: -1e9, max: 1e9, noNaN: true }), fc.double({ min: 1e-6, max: 1e6, noNaN: true }), (shapes, off, s) => {
      const doc = parseCadDxf(writeDxf({ blocks: [{ name: 'B', shapes }], entities: [{ t: 'insert', layer: 'L', block: 'B', at: [off, -off], sx: s, sy: s, rot: 33 }] }), 'x.dxf');
      for (const e of flattenCad(doc).entities) for (const [x, y] of samples(e)) { expect(Number.isFinite(x)).toBe(true); expect(Number.isFinite(y)).toBe(true); }
    }), { numRuns: RUNS, seed: SEED });
  });
});

describe('drawing blocks through: layers, visibility, loops and budgets', () => {
  const blockOnZeroAndOwn: Shape[] = [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }, { t: 'line', layer: 'OWN', a: [0, 1], b: [1, 1] }];

  it('a piece on layer 0 shows on the layer of the insert that placed it, through every level; a piece on its own layer keeps it', () => {
    const doc = parseCadDxf(writeDxf({
      layers: [{ name: 'OUTER' }, { name: 'MID' }, { name: 'OWN' }],
      blocks: [{ name: 'IN', shapes: blockOnZeroAndOwn }, { name: 'MIDB', shapes: [{ t: 'insert', layer: '0', block: 'IN', at: [0, 0] }, { t: 'insert', layer: 'MID', block: 'IN', at: [5, 0] }] }],
      entities: [{ t: 'insert', layer: 'OUTER', block: 'MIDB', at: [0, 0] }],
    }), 'x.dxf');
    expect(flattenCad(doc).entities.map((e) => e.layer)).toEqual(['OUTER', 'OWN', 'MID', 'OWN']);
  });

  it('an insert on a frozen layer draws nothing; on a layer turned off, only its own-layer pieces show; a hidden layer of its own hides its pieces', () => {
    const make = (insertLayer: string) => parseCadDxf(writeDxf({
      layers: [{ name: 'FROZEN', frozen: true }, { name: 'OFF', off: true }, { name: 'ON' }, { name: 'OWN' }],
      blocks: [{ name: 'B', shapes: blockOnZeroAndOwn }],
      entities: [{ t: 'insert', layer: insertLayer, block: 'B', at: [0, 0] }],
    }), 'x.dxf');
    expect(flattenCad(make('FROZEN')).entities).toEqual([]);
    expect(flattenCad(make('OFF')).entities.map((e) => e.layer)).toEqual(['OWN']);
    expect(flattenCad(make('ON')).entities.map((e) => e.layer)).toEqual(['ON', 'OWN']);
    const ownHidden = parseCadDxf(writeDxf({ layers: [{ name: 'ON' }, { name: 'OWN', frozen: true }], blocks: [{ name: 'B', shapes: blockOnZeroAndOwn }], entities: [{ t: 'insert', layer: 'ON', block: 'B', at: [0, 0] }] }), 'x.dxf');
    expect(flattenCad(ownHidden).entities.map((e) => e.layer)).toEqual(['ON']);
    expect(flattenCad(ownHidden, { includeHidden: true }).entities.map((e) => e.layer)).toEqual(['ON', 'OWN']);
  });

  it('a block that reaches itself is drawn once, the insert closing the loop counted and not followed', () => {
    const doc = parseCadDxf(writeDxf({
      blocks: [{ name: 'A', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }, { t: 'insert', layer: '0', block: 'B', at: [2, 0] }] }, { name: 'B', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [0, 1] }, { t: 'insert', layer: '0', block: 'A', at: [0, 2] }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'A', at: [0, 0] }],
    }), 'x.dxf');
    const f = flattenCad(doc);
    expect(f.entities).toHaveLength(2);
    expect(f.cut.cycle).toBe(1);
  });

  it('a definition nobody inserts adds nothing, and an insert scaled to zero draws nothing', () => {
    const doc = parseCadDxf(writeDxf({
      blocks: [{ name: 'UNUSED', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [9, 9] }] }, { name: 'B', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'B', at: [0, 0], sx: 0, sy: 1 }],
    }), 'x.dxf');
    const f = flattenCad(doc);
    expect(f.entities).toEqual([]);
    expect(f.cut.degenerate).toBe(1);
  });

  it('stops at the budget and says so, rather than freezing on a massive array of inserts', () => {
    const doc = parseCadDxf(writeDxf({
      blocks: [{ name: 'DOT', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [0.1, 0] }] }, { name: 'GRID', shapes: [{ t: 'insert', layer: '0', block: 'DOT', at: [0, 0], cols: 100, rows: 100, dc: 1, dr: 1 }] }, { name: 'SHEET', shapes: [{ t: 'insert', layer: '0', block: 'GRID', at: [0, 0], cols: 100, rows: 1, dc: 200, dr: 0 }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'SHEET', at: [0, 0] }],
    }), 'x.dxf');
    const f = flattenCad(doc, { maxEntities: 25_000 });
    expect(f.truncated).toBe(true);
    expect(f.entities).toHaveLength(25_000);
  });

  it('keeps an insert as one symbol where asked, placed and boxed in the drawing\'s coordinates', () => {
    const doc = parseCadDxf(writeDxf({
      layers: [{ name: 'COL' }],
      blocks: [{ name: 'C', shapes: [{ t: 'poly', layer: '0', pts: [[-0.2, -0.1], [0.2, -0.1], [0.2, 0.1], [-0.2, 0.1]], closed: true }] }, { name: 'PLAN', shapes: [{ t: 'insert', layer: 'COL', block: 'C', at: [3, 0] }] }],
      entities: [{ t: 'insert', layer: '0', block: 'PLAN', at: [100, 50], rot: 90 }],
    }), 'x.dxf');
    const [sym] = flattenCad(doc, { keep: (_i, layer) => layer === 'COL' }).entities as [Extract<CadEntity, { kind: 'insert' }>];
    expect(sym.kind).toBe('insert');
    expect(sym.at.x).toBeCloseTo(100, 9);
    expect(sym.at.y).toBeCloseTo(53, 9);
    expect(sym.bbox!.maxX - sym.bbox!.minX).toBeCloseTo(0.2, 9);
    expect(sym.bbox!.maxY - sym.bbox!.minY).toBeCloseTo(0.4, 9);
  });
});
