import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readDxf } from '../sources';
import { alignTo, placed } from '../align';
import { area } from '../geometry';
import { buildDxf, dxfArc, dxfLine, dxfText } from '../../cad/__tests__/dxf-fixture';
import type { PlanSheet, Pt, RegionItem } from '../types';

/**
 * Invariants of the plan reader: what it reads from a drawing does not depend on where the drawing
 * sits, which way it is turned, the unit it is drawn in, or where on the sheet each floor is placed;
 * and the alignment of two floors recovers any shift and quarter turn between them. Random
 * apartments are drawn with fixed seeds (FC_SEED overrides them for a longer search).
 */

const RUNS = Number(process.env.FC_RUNS ?? 25);
const SEED = Number(process.env.FC_SEED ?? 20261216);
const opts = (n = RUNS) => ({ numRuns: n, seed: SEED });

interface Flat { w: number; h: number; parts: number[]; doors: boolean[] }
type Tf = (p: Pt) => Pt;

const flat = fc.record({
  w: fc.integer({ min: 9, max: 22 }),
  h: fc.integer({ min: 7, max: 14 }),
  n: fc.integer({ min: 1, max: 3 }),
  doors: fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
}).map(({ w, h, n, doors }): Flat => {
  const step = w / (n + 1);
  return { w, h, parts: Array.from({ length: n }, (_, k) => Math.round(step * (k + 1) * 4) / 4), doors };
});

const T = 0.15;

function flatLines(f: Flat, at: Tf, s: number, stair = false): string[] {
  const out: string[] = [];
  const line = (a: Pt, b: Pt, layer = 'MUROS') => { const p = at(a), q = at(b); out.push(dxfLine(layer, p[0] * s, p[1] * s, q[0] * s, q[1] * s)); };
  const box = (x0: number, y0: number, x1: number, y1: number) => { line([x0, y0], [x1, y0]); line([x1, y0], [x1, y1]); line([x1, y1], [x0, y1]); line([x0, y1], [x0, y0]); };
  box(0, 0, f.w, f.h);
  box(T, T, f.w - T, f.h - T);
  f.parts.forEach((x, k) => {
    if (!f.doors[k]) { line([x, T], [x, f.h - T]); line([x + T, T], [x + T, f.h - T]); return; }
    const d0 = f.h / 2 - 0.45, d1 = f.h / 2 + 0.45;
    for (const xx of [x, x + T]) { line([xx, T], [xx, d0]); line([xx, d1], [xx, f.h - T]); }
    const c = at([x + T, d0]);
    out.push(dxfArc('PUERTAS', c[0] * s, c[1] * s, 0.9 * s, 0, 90));
  });
  if (stair) for (let k = 0; k < 10; k++) line([0.6, 0.6 + k * 0.28], [2.4, 0.6 + k * 0.28], 'ESCALERA');
  return out;
}

function read(entities: string[], mm: boolean) {
  const r = readDxf(buildDxf({ insunits: mm ? 4 : 6, layers: ['MUROS', 'PUERTAS', 'TEXTOS', 'ESCALERA'], entities: entities.join('\n') }), 'x.dxf');
  if ('refused' in r) throw new Error(`refused: ${r.refused}`);
  return r.parts;
}

const summary = (s: PlanSheet) => {
  const k = s.scale.metresPerUnit ?? 1;
  const count = (kind: string) => s.items.filter((i) => i.kind === kind).length;
  const rooms = s.items.filter((i): i is RegionItem => i.kind === 'room').map((r) => area(r.outline) * k * k).sort((a, b) => a - b);
  return { walls: count('wall'), doors: count('door'), windows: count('window'), rooms };
};

/** The same reading: the same counts, and room areas within a square centimetre each. */
function same(a: ReturnType<typeof summary>, b: ReturnType<typeof summary>) {
  expect({ ...a, rooms: a.rooms.length }).toEqual({ ...b, rooms: b.rooms.length });
  a.rooms.forEach((v, i) => expect(Math.abs(v - b.rooms[i]!)).toBeLessThan(1e-4));
}

const turn = (q: number): Tf => (p) => (q === 0 ? p : q === 1 ? [-p[1], p[0]] : q === 2 ? [-p[0], -p[1]] : [p[1], -p[0]]);
const move = (dx: number, dy: number, inner: Tf = (p) => p): Tf => (p) => { const q = inner(p); return [q[0] + dx, q[1] + dy]; };

describe('the plan reader reads the same drawing the same way', () => {
  it('wherever it sits, however it is turned, in metres or in millimetres', () => {
    fc.assert(fc.property(
      flat,
      fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 }),
      fc.integer({ min: 0, max: 3 }), fc.boolean(),
      (f, dx, dy, q, mm) => {
        const base = summary(read(flatLines(f, (p) => p, 1), false)[0]!.sheet);
        const moved = summary(read(flatLines(f, move(dx, dy, turn(q)), mm ? 1000 : 1), mm)[0]!.sheet);
        same(moved, base);
        expect(base.rooms.length).toBe(f.parts.length + 1);
        expect(base.doors).toBe(f.doors.slice(0, f.parts.length).filter(Boolean).length);
      },
    ), opts());
  });

  it('reads floors drawn side by side as the same floors wherever each sits, in the order their titles give', () => {
    fc.assert(fc.property(
      flat, flat, fc.integer({ min: 0, max: 3 }), fc.boolean(),
      (lower, upper, layout, swap) => {
        const gap = 12;
        const far = Math.max(lower.w, upper.w) + gap;
        const spots: Array<[Pt, Pt]> = [[[0, 0], [far, 0]], [[far, 0], [0, 0]], [[0, 0], [0, -(Math.max(lower.h, upper.h) + gap)]], [[0, -(Math.max(lower.h, upper.h) + gap)], [0, 0]]];
        const [a, b] = spots[layout]!;
        const titled = (f: Flat, o: Pt, title: string) => [...flatLines(f, move(o[0], o[1]), 1), dxfText('TEXTOS', o[0], o[1] - 1.5, title)];
        const entities = swap
          ? [...titled(upper, b, 'PLANTA ALTA'), ...titled(lower, a, 'PLANTA BAJA')]
          : [...titled(lower, a, 'PLANTA BAJA'), ...titled(upper, b, 'PLANTA ALTA')];
        const parts = read(entities, false);
        expect(parts.map((p) => p.sheet.levelHint?.name)).toEqual(['PLANTA BAJA', 'PLANTA ALTA']);
        const want = [summary(read(flatLines(lower, (p) => p, 1), false)[0]!.sheet), summary(read(flatLines(upper, (p) => p, 1), false)[0]!.sheet)];
        const got = parts.map((p) => summary(p.sheet));
        same(got[0]!, want[0]!);
        same(got[1]!, want[1]!);
      },
    ), opts(15));
  });
});

describe('the alignment of two floors', () => {
  it('recovers any shift and quarter turn between a floor and the one below through the stair they share, their partitions apart', () => {
    fc.assert(fc.property(
      flat, fc.integer({ min: 1, max: 3 }),
      fc.integer({ min: -300, max: 300 }), fc.integer({ min: -300, max: 300 }), fc.integer({ min: 0, max: 3 }),
      (f, n, dx, dy, q) => {
        const ground = read(flatLines(f, (p) => p, 1, true), false)[0]!.sheet;
        const other: Flat = { ...f, parts: Array.from({ length: n }, (_, k) => Math.round((f.w / (n + 1)) * (k + 1) * 4) / 4 + 0.5), doors: [false, false, false] };
        const tf = move(dx, dy, turn(q));
        const upper = read(flatLines(other, tf, 1, true), false)[0]!.sheet;
        const a = alignTo(ground, upper)!;
        expect(a.sure).toBe(true);
        const at = placed({ ...upper, align: a })!;
        for (const corner of [[0, 0], [f.w, 0], [f.w, f.h], [0, f.h]] as Pt[]) {
          const back = at(tf(corner));
          expect(back[0]).toBeCloseTo(corner[0], 2);
          expect(back[1]).toBeCloseTo(corner[1], 2);
        }
      },
    ), opts());
  });
});
