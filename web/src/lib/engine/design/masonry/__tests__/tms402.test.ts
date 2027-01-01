/** TMS 402-22 walls, against a worked wall in US units and figures worked by hand. */
import { describe, expect, it } from 'vitest';
import { netShare, tms402Wall, tmsAxial, tmsPhi, tmsShear, type TmsLoad, type TmsWall } from '../tms402';
import { barArea, barsAlong, wallMoment } from '../wall-section';

const IN = 0.0254, KIP = 4.4482216, PSI = 0.0068947573;
const load = (o: Partial<TmsLoad> = {}): TmsLoad => ({ name: '1', n: 300, v: 150, m: 400, across: 0, seismic: true, ...o });
const wall = (o: Partial<TmsWall> = {}): TmsWall => ({
  unit: 'concrete', fm: 13.8, fy: 420, grout: 'full', wallClass: 'special', L: 4, t: 0.194, h: 3, service: 300, loads: [load()],
  vertical: { endBars: 1, endDia: 15.9, dia: 15.9, s: 0.8 }, horizontal: { bars: 1, barDia: 15.9, s: 0.6 }, ...o,
});
const get = (w: TmsWall, key: string) => { const r = tms402Wall(w).rows.find((x) => x.titleKey === `check.tms402.${key}`); if (!r) throw new Error(key); return r; };
const has = (w: TmsWall, key: string) => tms402Wall(w).rows.some((x) => x.titleKey === `check.tms402.${key}`);

describe('shear', () => {
  const clay = { fm: 2500 * PSI, fy: 414, anv: 7.5 * 285 * IN * IN, dv: 285 * IN, av: 0, s: 1, grout: 'full' as const };

  it('a grouted clay wall 7.5 × 285 in, f\'m 2500 psi, 324 kip on it: Vnm = 240.5 + 81 = 321.5 kip', () => {
    const s = tmsShear({ ...clay, v: 120 * KIP, m: 3000 * 12 * KIP * IN, n: 324 * KIP });
    expect(s.ratio).toBe(1);
    expect(s.vnm / KIP).toBeCloseTo(321.5, 0);
    expect(s.limit / KIP).toBeGreaterThan(s.vn / KIP);
  });

  it('the steel counts by half, and Vn stops at 6 to 4·An·√f\'m by the slenderness of the shear', () => {
    const at = (m: number, av = 1e6) => tmsShear({ ...clay, av, v: 100, m, n: 0 });
    const root = 7.5 * 285 * 50 / 1000;
    expect(at(0).vn / KIP).toBeCloseTo(6 * root, -1);
    expect(at(0).vn / at(1e9).vn).toBeCloseTo(1.5, 6);
    expect(at(100 * 0.625 * clay.dv).vn / at(1e9).vn).toBeCloseTo(1.25, 6);
    expect(at(1e9, 200).vns).toBeCloseTo((0.5 * 200 * 414 * clay.dv) / 1000, 6);
  });

  it('a partially grouted wall keeps 0.70 of it', () => {
    const v = { ...clay, av: 129, v: 100, m: 1e6, n: 0 };
    expect(tmsShear({ ...v, grout: 'partial' }).vn / tmsShear(v).vn).toBeCloseTo(0.7, 9);
  });

  it('tension on the wall takes shear away and never leaves it negative', () => {
    expect(tmsShear({ ...clay, v: 100, m: 1e6, n: -100 }).vnm).toBeLessThan(tmsShear({ ...clay, v: 100, m: 1e6, n: 0 }).vnm);
    expect(tmsShear({ ...clay, v: 100, m: 1e6, n: -1e6 }).vn).toBe(0);
  });

  it('a special wall stands the shear of 1.25·Mn, no more than twice Vu; other walls and other loads are not asked for it', () => {
    const w = wall(), mn = wallMoment({ L: 4, b: 0.194, bars: barsAlong(4, w.vertical), fy: 420, stress: 0.8 * 13.8, depth: 0.8, strain: 0.0025 }, 300)!.M;
    expect(get(w, 'shearCapacity').demand).toBeCloseTo(Math.min(300, (1.25 * mn * 150) / 400), 1);
    const strained = wall({ loads: [load({ m: 0.95 * mn })] });
    expect(get(strained, 'shearCapacity').demand).toBeCloseTo((1.25 * 150) / 0.95, 1);
    expect(has(wall({ wallClass: 'ordinary' }), 'shearCapacity')).toBe(false);
    expect(has(wall({ loads: [load({ seismic: false })] }), 'shearCapacity')).toBe(false);
    expect(has(wall({ loads: [load({ seismic: undefined })] }), 'shearCapacity')).toBe(true);
  });
});

describe('a wall that is pulled', () => {
  const steel = barsAlong(4, { endBars: 1, endDia: 15.9, dia: 15.9, s: 0.8 }).reduce((s, b) => s + b.area, 0), holds = (0.9 * steel * 420) / 1000;
  const pulled = (n: number, o: Partial<TmsLoad> = {}) => wall({ loads: [load({ n: -n, m: 0, v: 0, ...o })] });

  it('fails past φ·As·fy with no moment on it, and is not asked for it under compression', () => {
    expect(get(pulled(1.05 * holds), 'tension')).toMatchObject({ status: 'fail', demand: expect.closeTo(1.05 * holds, 0), capacity: expect.closeTo(holds, 0) });
    expect(get(pulled(0.8 * holds), 'tension').ratio).toBeCloseTo(0.8, 2);
    expect(has(wall(), 'tension')).toBe(false);
  });

  it('has less left to bend across than with no load', () => {
    const at = (n: number) => get(wall({ loads: [load({ n, m: 0, v: 0, across: 2 })] }), 'outOfPlane').capacity!;
    expect(at(-0.5 * holds)).toBeLessThan(0.6 * at(0));
    expect(at(-2 * holds)).toBe(0);
    expect(at(100)).toBeGreaterThan(at(0));
  });
});

describe('axial load and bending', () => {
  it('Pn falls with h/r and has one value where its two expressions meet', () => {
    const squash = 0.64 * 13.8 * 1000;
    const r = 0.194 / Math.sqrt(12);
    expect(tmsAxial(13.8, 1, 0, 0.194)).toBeCloseTo(squash, 6);
    expect(tmsAxial(13.8, 1, 70 * r, 0.194)).toBeCloseTo(0.75 * squash, 6);
    expect(tmsAxial(13.8, 1, 140 * r, 0.194)).toBeCloseTo(0.25 * squash, 6);
    expect(tmsAxial(13.8, 1, 98.999 * r, 0.194) / tmsAxial(13.8, 1, 99.001 * r, 0.194)).toBeCloseTo(1, 2);
  });

  it('φ goes from 0.65 at yield to 0.90 past it by 0.003', () => {
    expect(tmsPhi(0.0021, 420)).toBeCloseTo(0.65, 9);
    expect(tmsPhi(0.0036, 420)).toBeCloseTo(0.775, 9);
    expect(tmsPhi(0.0051, 420)).toBeCloseTo(0.9, 9);
    expect(tmsPhi(-1, 420)).toBe(0.65);
    expect(tmsPhi(1, 420)).toBe(0.9);
  });

  it('a wall with one bar and no axial load bends as a beam: As·fy·(d − a/2)', () => {
    const s = wallMoment({ L: 4, b: 0.2, bars: [{ x: 3.9, area: 400 }], fy: 420, stress: 11.04, depth: 0.8, strain: 0.0025 }, 0)!;
    const a = 168 / (11.04 * 1000 * 0.2);
    expect(s.M).toBeCloseTo(168 * (3.9 - a / 2), 3);
    expect(s.c).toBeCloseTo(a / 0.8, 6);
  });

  it('axial load up to balance helps bending; none is left at the ends of the diagram', () => {
    const s = { L: 4, b: 0.194, bars: barsAlong(4, wall().vertical), fy: 420, stress: 11.04, depth: 0.8, strain: 0.0025 };
    expect(wallMoment(s, 600)!.M).toBeGreaterThan(wallMoment(s, 0)!.M);
    expect(wallMoment(s, 1e5)).toBeNull();
    expect(wallMoment(s, -1e5)).toBeNull();
    const total = s.bars.reduce((x, b) => x + b.area, 0) * 0.42;
    expect(wallMoment(s, -0.999 * total)!.M).toBeLessThan(0.05 * wallMoment(s, 0)!.M);
    expect(get(wall({ loads: [load({ n: -1e5 })] }), 'flexure').status).toBe('fail');
  });

  it('only the shells and the cells with a bar count where the others are empty', () => {
    expect(netShare(0.194, 'full', 0.8)).toBe(1);
    expect(netShare(0.194, 'partial', 0.8)).toBeCloseTo(0.3299 + 0.6701 / 4, 3);
    expect(netShare(0.194, 'partial', 0.2)).toBeCloseTo(1, 9);
    expect(get(wall({ grout: 'partial' }), 'axial').capacity).toBeLessThan(get(wall(), 'axial').capacity!);
  });

  it('bending across the wall grows with the load on it, past any limit at buckling', () => {
    const at = (n: number, h = 3) => get(wall({ h, loads: [load({ n, across: 3 })] }), 'outOfPlane');
    expect(at(0).demand).toBeCloseTo(3, 6);
    expect(at(400).demand).toBeGreaterThan(3);
    expect(at(1e5).status).toBe('fail');
    const as = barArea(15.9) / 0.8, a = (as * 0.42) / 11040;
    expect(at(0).capacity).toBeCloseTo(0.9 * as * 0.42 * (0.097 - a / 2), 3);
    expect(has(wall(), 'outOfPlane')).toBe(false);
  });
});

describe('the reinforcement chapter 7 prescribes', () => {
  it('a special wall: a third of its length and height, 1219 mm, 0.0007 each way and 0.002 in all', () => {
    expect(get(wall(), 'spacingV').capacity).toBe(1000);
    expect(get(wall({ h: 6, L: 9 }), 'spacingV').capacity).toBe(1219);
    expect(get(wall(), 'rhoH').capacity).toBeCloseTo(barArea(15.9) / (600 * 194), 5);
    expect(get(wall({ horizontal: { bars: 1, barDia: 12.7, s: 1 } }), 'rhoH').status).toBe('fail');
    const v = barsAlong(4, wall().vertical).reduce((s, b) => s + b.area, 0) / (4000 * 194);
    expect(get(wall(), 'rhoTotal').capacity).toBeCloseTo(v + barArea(15.9) / (600 * 194), 5);
  });

  it('an intermediate wall 1219 mm and an ordinary one 3048 mm, with no ratios', () => {
    expect(get(wall({ wallClass: 'intermediate' }), 'spacingV').capacity).toBe(1219);
    expect(get(wall({ wallClass: 'ordinary' }), 'spacingV').capacity).toBe(3048);
    for (const c of ['intermediate', 'ordinary'] as const) expect(has(wall({ wallClass: c }), 'rhoTotal')).toBe(false);
  });

  it('a No. 4 passes as the least bar and a No. 3 does not', () => {
    const bar = (d: number) => wall({ horizontal: { bars: 1, barDia: d, s: 0.6 } });
    expect(has(bar(12.7), 'minBar')).toBe(false);
    expect(get(bar(9.5), 'minBar').status).toBe('fail');
  });

  it('the most vertical steel: free under little load and shear, else by the strain of the farthest bar', () => {
    expect(get(wall(), 'maxSteel').clause).toBe('9.3.5.6.1');
    const heavy = get(wall({ service: 3500, loads: [load({ n: 4500, m: 6000 })] }), 'maxSteel');
    expect(heavy.clause).toBe('9.3.5.6');
    expect(heavy.status).toBe('fail');
    expect(has(wall({ wallClass: 'ordinary' }), 'maxSteel')).toBe(false);
  });
});
