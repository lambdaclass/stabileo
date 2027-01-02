import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import type { PressureField } from '../../engine/foundation/pressure-field';
import { criticalSections, footingPunching, toldOf, type CriticalSection } from '../footing-critical';
import { columnRect } from '../footing-mechanics';
import { eccentricShear } from '../../engine/detailing/punching-moment';
import { outToAnEdge } from './punching-by-hand';
import { punchingReading, type PunchingSite } from '../footing-punching';
import { punchingChecks } from '../footing-punching-row';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { SheetCode } from '../types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const uniform = (q: number): PressureField => ({ at: () => q, qMax: q, contact: 1, plane: { a: 0, b: 0, c: q } } as unknown as PressureField);
const act = (N: number) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const lengthOf = (k: CriticalSection) => k.sides.reduce((t, s) => t + Math.hypot(s.x1 - s.x0, s.y1 - s.y0), 0);
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const LABEL = 'rcSheets.u.footPunchSection';
const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;

describe('a footing column is punched on the worst of the sections its plan allows, and where two facing edges cut it nothing is verified', () => {
  it('a footing 0,8 m wide cut on both sides by the section (two sides left, read as one edge) is not verified', () => {
    const plan = { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(false);
  });

  it('the same column through the mat reading is not verified either', () => {
    const site: PunchingSite = { plan: { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, d: 0.5, stub: 0, fc: 25, fy: 420, h: 0.6, cover: 0.05, reach: 1 };
    const r = punchingReading([{ f: uniform(200), a: act(400), combo: 'U' }], site)!;
    expect(r.sectionChecked).toBe(false);
    expect(punchingChecks([{ name: 'C1', punching: { ...r } }], fmt).filter((v) => !v.ok).map((v) => [v.label, v.clause])).toEqual([[LABEL, '§22.6.4.1 · C1']]);
  });

  it('a column 0,1 m in from an edge runs its side faces to that edge: bo = 0,9 + 2 × 0,75 m', () => {
    const plan = { B: 3, L: 3, xc: 1.2, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(0.9 + 2 * 0.75, 9);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(true);
  });

  it('a column flush with an edge keeps the three-sided section it had: bo = 0,9 + 2 × 0,65 m', () => {
    const plan = { B: 3, L: 3, xc: 1.3, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(0.9 + 2 * 0.65, 9);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(true);
  });

  it('a section shorter towards the edge than the footing is deep takes its moment by its own extents', () => {
    const plan = { B: 3, L: 3, xc: 1.4, yc: 0, b: 0.2, h: 0.2 }, by = outToAnEdge(900, 100, 0.2 + 0.8, 0.2 + 0.4, 0.8);
    const r = footingPunching(uniform(100), plan, 0.8, act(900), 0, 25);
    expect(r.bo).toBeCloseTo(by.bo, 9);
    expect(r.vu).toBeCloseTo(by.vu, 4);
    const held = footingPunching(uniform(100), plan, 0.8, act(900), 0, 25, true);
    expect(held.vu).toBeCloseTo(eccentricShear({ b: 0.2, h: 0.2, d: 0.8, position: 'edge', Vu: 900 - 100 * 0.6, Mx: 0, My: 0 }).vu, 9);
  });

  it('a column whose section clears the edge by a millimetre reads as one a millimetre short of it', () => {
    const at = (gap: number) => footingPunching(uniform(200), { B: 3, L: 3, xc: 1.5 - 0.2 - gap, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    const clear = at(0.251), short = at(0.249);
    expect(clear.bo).toBeCloseTo(0.9 + 2 * 0.901, 9);
    expect(short.bo).toBeCloseTo(0.9 + 2 * 0.899, 9);
    for (const r of [clear, short]) expect([r.position, r.sectionChecked]).toEqual(['edge', true]);
    expect(Math.abs(clear.utilization / short.utilization - 1)).toBeLessThan(0.01);
  });

  it('runs out to an edge while 2 × (0,9 + gap) + 0,9 is under 4 × 0,9 m, a gap of 0,45 m past d/2, beside the closed one', () => {
    const at = (gap: number) => criticalSections(columnRect({ B: 4, L: 3, xc: 2 - 0.2 - 0.25 - gap, yc: 0, b: 0.4, h: 0.4 }), 0.25, 4, 3).map(lengthOf);
    expect(at(0.451)).toEqual([expect.closeTo(3.6, 9)]);
    expect(at(0.449)).toEqual([expect.closeTo(3.6, 9), expect.closeTo(0.9 + 2 * 1.349, 9)]);
  });

  it('the shortest may hold more soil and be the less stressed: the closed one governs there', () => {
    const plan = { B: 4, L: 3, xc: 2 - 0.2 - 0.25 - 0.449, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25), told = toldOf(r.load).filter((k) => k.read);
    expect(told.map((k) => [k.position, k.read])).toEqual([['interior', true], ['edge', true]]);
    expect(told[0]!.use).toBeCloseTo(r.utilization, 12);
    expect(told[1]!.use!).toBeLessThan(told[0]!.use!);
    expect(told[1]!.bo).toBeLessThan(told[0]!.bo);
  });

  it('a column near two edges that meet leaves two sides, and is as loaded at any of the four corners', () => {
    const at = (x: number, y: number) => footingPunching(uniform(200), { B: 3, L: 3, xc: 0.9 * x, yc: 0.9 * y, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    const first = at(1, 1);
    expect(first.position).toBe('corner');
    expect(first.bo).toBeCloseTo(2 * (0.6 + 0.2 + 0.25), 9);
    for (const [x, y] of [[1, -1], [-1, 1], [-1, -1]] as const) expect(at(x, y).vu).toBeCloseTo(first.vu, 9);
  });

  it('a column midway between two edges is read closed and out to each; one nearer to an edge, out to that one', () => {
    const plan = (xc: number) => ({ B: 1.4, L: 3, xc, yc: 0, b: 0.4, h: 0.4 });
    const read = (xc: number) => sorted(criticalSections(columnRect(plan(xc)), 0.25, 1.4, 3).map(lengthOf));
    expect(read(0)).toEqual([0.9 + 2 * 1.15, 0.9 + 2 * 1.15, 3.6].map((v) => expect.closeTo(v, 9)));
    for (const xc of [0.1, -0.1]) expect(read(xc)).toEqual([0.9 + 2 * 1.05, 0.9 + 2 * 1.25, 3.6].map((v) => expect.closeTo(v, 9)));
    const at = (xc: number) => footingPunching(uniform(200), plan(xc), 0.5, act(400), 0, 25);
    expect(at(0.1).bo).toBeCloseTo(0.9 + 2 * 1.05, 9);
    expect(at(0.1).vu).toBeCloseTo(at(-0.1).vu, 9);
  });

  it('a column in the middle of its footing, or of its line at an edge, is not read at a corner; past the middle third, or close to both edges, it is', () => {
    const corners = (B: number, L: number, xc: number, yc: number) => criticalSections(columnRect({ B, L, xc, yc, b: 0.4, h: 0.4 }), 0.25, B, L).filter((k) => k.sides.length === 2).length;
    expect(corners(3, 3, 0, 0)).toBe(0);
    expect(corners(3, 3, 0.43, 0.43)).toBe(0);
    expect(corners(3, 3, 0.44, 0.44)).toBe(1);
    expect(corners(3, 3, 0.44, 0.43)).toBe(0);
    expect(corners(1.79, 1.79, 0, 0)).toBe(4);
    expect(corners(1.81, 1.81, 0, 0)).toBe(0);
    expect(corners(1.5, 2, 0.55, 0)).toBe(0);
    expect(corners(1.5, 2, 0.55, 0.3)).toBe(1);
  });

  it('over random plans, the sections read are those a hand count admits, the worst of them governs, and every mirror reads the same', () => {
    const m = (lo: number, hi: number) => fc.integer({ min: lo * 100, max: hi * 100 }).map((v) => v / 100);
    fc.assert(fc.property(m(1.5, 6), m(1.5, 6), m(0.25, 0.7), m(0.25, 0.7), m(0.3, 0.8), fc.double({ min: 0.01, max: 1, noNaN: true }), fc.double({ min: 0.01, max: 1, noNaN: true }), (B, L, b, h, d, u, v) => {
      const xc = u * (B - b) / 2, yc = v * (L - h) / 2, plan = (sx: number, sy: number) => ({ B, L, xc: sx * xc, yc: sy * yc, b, h });
      const at = (sx: number, sy: number) => footingPunching(uniform(200), plan(sx, sy), d, act(1500), 0, 25);
      const ways = (size: number, c: number, off: number, other: number) => {
        const near = size / 2 - off - c / 2, far = size / 2 + off - c / 2, close = (room: number, facing: number) => room < facing / 2 || 2 * (room - d / 2) < other + d;
        const out = (room: number, facing: number) => ({ faces: 1, along: room + c + d / 2, near: close(room, facing) });
        fc.pre(far > d / 2 + 1e-4 && [near - d / 2, near - far / 2, near - far, 2 * (near - d / 2) - other - d, 2 * (far - d / 2) - other - d].every((x) => Math.abs(x) > 1e-4));
        return near <= d / 2 ? [{ ...out(near, far), near: true }] : [{ faces: 2, along: c + d, near: true }, out(near, far), out(far, near)];
      };
      const xs = ways(B, b, xc, h), ys = ways(L, h, yc, b), length = (i: number, j: number) => xs[i]!.faces * ys[j]!.along + ys[j]!.faces * xs[i]!.along;
      const admitted: number[] = [];
      xs.forEach((x, i) => ys.forEach((y, j) => {
        const less = [[0, 0], [0, j], [i, 0]].filter(([k, n]) => k !== i || n !== j);
        if (less.some(([k, n]) => Math.abs(length(i, j) - length(k!, n!)) < 1e-6)) fc.pre(false);
        if (less.every(([k, n]) => length(i, j) < length(k!, n!)) && (x.faces === 2 || y.faces === 2 || (x.near && y.near))) admitted.push(length(i, j));
      }));
      expect(sorted(criticalSections(columnRect(plan(1, 1)), d / 2, B, L).map(lengthOf))).toEqual(sorted(admitted).map((x) => expect.closeTo(x, 6)));
      const r = at(1, 1), told = toldOf(r.load);
      expect(Math.max(...told.filter((k) => k.read).map((k) => k.use!))).toBeCloseTo(r.utilization, 9);
      for (const [sx, sy] of [[-1, 1], [1, -1], [-1, -1]] as const) expect(at(sx, sy).utilization).toBeCloseTo(r.utilization, 9);
    }), { seed: 22641, numRuns: 400 });
  });

  it('an interior column keeps bo = 4 × 0,9 m and vu = Vu/(bo·d) (negative case)', () => {
    const r = footingPunching(uniform(200), { B: 3, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(3.6, 9);
    expect(r.vu).toBeCloseTo((400 - 200 * 0.81) / (3.6 * 0.5) / 1000, 9);
    expect(r.sectionChecked).toBe(true);
  });

  it('a combined footing 0,6 m wide, cut on both sides at each column, is not verified at either column; through every footing code the row fails on that line', () => {
    const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
    const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
      key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
      service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
      combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
    });
    const pair: FootingDemand = { ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 3, 600) };
    const B = 3 + 0.3 + 2;
    const a: FootingAdopted = { B, L: 0.6, h: 0.6, ex: B / 2 - 0.15 - 1, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 12, spacing: 0.2 } };
    const r = analyseCombined(pair, ctx, a, { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE });
    expect(r.punching.map((p) => p.sectionChecked)).toEqual([false, false]);
    for (const code of CODES) {
      const row = rulesFor(code).footingRow(pair, ctx, a, fmt);
      expect(row.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.clause])).toEqual([[false, '§22.6.4.1 · C1'], [false, '§22.6.4.1 · C2']]);
      expect(row.status).toBe('fail');
    }
  });

  it('a single footing with its column 0,1 m in from an edge is verified in every footing code, on a shorter section than centred', () => {
    const d: FootingDemand = { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 }, service: { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0, combos: [{ combo: 'U', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true } };
    const ctx1: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };
    const base: FootingAdopted = { B: 3, L: 3, h: 0.6, ex: 0, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 16, spacing: 0.15 } };
    for (const code of CODES) {
      const off = rulesFor(code).footingRow(d, ctx1, { ...base, ex: -1.2 }, fmt);
      const mid = rulesFor(code).footingRow(d, ctx1, base, fmt);
      for (const r of [off, mid]) expect(r.verifications.some((v) => v.label === LABEL)).toBe(false);
      expect([off.punching!.position, mid.punching!.position]).toEqual(['edge', 'interior']);
      expect(off.punching!.bo).toBeLessThan(mid.punching!.bo);
      expect(off.punching!.utilization).toBeGreaterThan(mid.punching!.utilization);
    }
  });

  it('the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict[LABEL], l).toMatch(/\S/);
  });
});
