import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { readCadFile } from '../../cad/read-file';
import { readCadDoc } from '../sources';
import type { OpeningItem, PlanItem, PlanSheet, Pt, RegionItem, WallItem } from '../types';
import { HOUSE, inBlock, type P } from '../../cad/__tests__/fixtures/reference/truth';

async function sheetOf(file: string): Promise<PlanSheet> {
  const bytes = readFileSync(new URL(`../../cad/__tests__/fixtures/reference/${file}`, import.meta.url));
  const r = await readCadFile(new File([new Uint8Array(bytes)], file));
  if (!r.ok) throw new Error(r.failure);
  const read = readCadDoc(r.doc, file);
  if ('refused' in read) throw new Error(read.refused);
  expect(read.parts).toHaveLength(1);
  return read.parts[0]!.sheet;
}

const d = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const mid = (o: { a: Pt; b: Pt }): Pt => [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
const area = (o: Pt[]) => Math.abs(o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** Each true opening matched to one read opening, nearest first, within the tolerance; the rest are extra. */
function matchOpenings<T extends { kind: 'door' | 'window'; centre: P; width: number }>(read: OpeningItem[], truth: readonly T[], at: (p: P) => P) {
  const free = [...read];
  const pairs: Array<{ truth: T; got: OpeningItem }> = [];
  const missing: T[] = [];
  for (const t of truth) {
    const c = at(t.centre);
    let best = -1, bd = 0.2;
    free.forEach((o, i) => { const di = d(mid(o), c); if (di < bd) { bd = di; best = i; } });
    if (best < 0) { missing.push(t); continue; }
    pairs.push({ truth: t, got: free.splice(best, 1)[0]! });
  }
  return { pairs, missing, extra: free };
}

const ID = (p: P): P => p;
/** A column item has no rotation: a square turned 30° is read as the axis-aligned box around it. */
const TURNED_30 = 0.3 * (Math.cos(Math.PI / 6) + Math.sin(Math.PI / 6));
const cases: Array<{ file: string; at: (p: P) => P; unit: string; declaredOther?: boolean; columnBox?: number }> = [
  { file: 'house-AC1015.dwg', at: ID, unit: 'm' },
  { file: 'house-AC1018.dwg', at: ID, unit: 'm' },
  { file: 'house-AC1024.dwg', at: ID, unit: 'm' },
  { file: 'house-AC1032.dwg', at: ID, unit: 'm' },
  { file: 'house-AC1018.dxf', at: ID, unit: 'm' },
  { file: 'house-mm-AC1018.dwg', at: ID, unit: 'mm' },
  { file: 'house-in-AC1032.dwg', at: ID, unit: 'in' },
  { file: 'house-lying-mm-AC1018.dwg', at: ID, unit: 'm', declaredOther: true },
  { file: 'house-in-block-AC1032.dwg', at: inBlock, unit: 'm', columnBox: TURNED_30 },
];

describe('plan reading of the reference house, against the truth written by hand', () => {
  for (const c of cases) {
    it(`${c.file}: walls, openings, columns, rooms and unit`, async () => {
      const sheet = await sheetOf(c.file);
      const items = sheet.items;
      const by = <K extends PlanItem['kind']>(k: K) => items.filter((i) => i.kind === k) as Array<Extract<PlanItem, { kind: K }>>;
      expect(sheet.scale.unit).toBe(c.unit);
      expect(sheet.flags.some((f) => f.text.startsWith('planRead.flag.unitDeclared'))).toBe(!!c.declaredOther);

      const walls = by('wall') as WallItem[];
      for (const t of HOUSE.walls) {
        const a = c.at(t.a), b = c.at(t.b);
        const L = d(a, b);
        const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        let covered = 0;
        for (const w of walls) {
          const off = (p: Pt) => Math.abs((p[0] - a[0]) * -u[1] + (p[1] - a[1]) * u[0]);
          if (off(w.a) > 0.03 || off(w.b) > 0.03) continue;
          const s0 = (w.a[0] - a[0]) * u[0] + (w.a[1] - a[1]) * u[1], s1 = (w.b[0] - a[0]) * u[0] + (w.b[1] - a[1]) * u[1];
          covered += Math.max(0, Math.min(L, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1)));
          if (w.thicknessM !== undefined) expect(w.thicknessM).toBeCloseTo(t.thickness, 2);
        }
        const solid = L - t.gaps.reduce((s, [g0, g1]) => s + (g1 - g0), 0);
        expect(covered, `wall ${t.a}–${t.b}`).toBeGreaterThan(0.9 * solid);
      }

      const openings = items.filter((i): i is OpeningItem => i.kind === 'door' || i.kind === 'window');
      const m = matchOpenings(openings, HOUSE.openings, c.at);
      expect(m.missing.map((t) => t.block)).toEqual([]);
      expect(m.extra.map((o) => `${o.kind}@${mid(o).map((v) => v.toFixed(2))}`)).toEqual([]);
      for (const { truth, got } of m.pairs) {
        expect(got.kind, truth.block).toBe(truth.kind);
        expect(d(got.a, got.b), truth.block).toBeCloseTo(truth.width, 1);
        expect(got.certainty, truth.block).toBe('read');
      }
      expect(openings.some((o) => d(mid(o), c.at(HOUSE.legendSymbol.at)) < 3)).toBe(false);

      const columns = by('column');
      expect(columns).toHaveLength(HOUSE.columns.length);
      for (const t of HOUSE.columns) {
        const col = columns.find((x) => d(x.at, c.at(t.at)) < 0.02);
        expect(col, `column at ${t.at}`).toBeTruthy();
        expect(col!.bM).toBeCloseTo(c.columnBox ?? t.b, 3);
        expect(col!.hM).toBeCloseTo(c.columnBox ?? t.h, 3);
      }

      const rooms = items.filter((i): i is RegionItem => i.kind === 'room');
      expect(rooms).toHaveLength(HOUSE.rooms.length);
      for (const t of HOUSE.rooms) {
        const room = rooms.find((r) => r.name === t.label);
        expect(room, t.label).toBeTruthy();
        expect(area(room!.outline)).toBeCloseTo(t.centrelineArea, 1);
      }
    });
  }
});
