/** EN 1996-1-1 and EN 1998-1 walls, against figures worked by hand from their text. */
import { describe, expect, it } from 'vitest';
import { ec6ConcreteShear, ec6Partial, ec6Reduction, ec6ShearStrength, ec6Strengths, ec6Wall, type Ec6Load, type Ec6Wall } from '../ec6';

const load = (o: Partial<Ec6Load> = {}): Ec6Load => ({ name: '1', n: 300, v: 60, m: 150, across: 0, seismic: true, ...o });
const tie = { b: 0.25, h: 0.25, bars: 4, barDia: 16, tieDia: 6, s: 0.15 };
const wall = (o: Partial<Ec6Wall> = {}): Ec6Wall => ({
  kind: 'confined', unit: 'clay', group: 2, fb: 10, mortar: 10, ...ec6Strengths('clay', 2, 10, 10), gammaM: 2.2, fck: 20, fyk: 500, L: 4, t: 0.25, h: 3, loads: [load()], seismic: true,
  columns: { at: [0.125, 3.875], lm: 3.75, tie }, beam: tie, ...o,
});
const reinforced = (o: Partial<Ec6Wall> = {}) => wall({ kind: 'reinforced', columns: undefined, beam: undefined, vertical: { endBars: 2, endDia: 16, dia: 10, s: 0.4 }, horizontal: { bars: 2, barDia: 8, s: 0.2 }, ...o });
const get = (w: Ec6Wall, key: string) => { const r = ec6Wall(w).rows.find((x) => x.titleKey === `check.ec6.${key}`); if (!r) throw new Error(key); return r; };
const has = (w: Ec6Wall, key: string) => ec6Wall(w).rows.some((x) => x.titleKey === `check.ec6.${key}`);

describe('the masonry', () => {
  it('fk = K·fb^0,7·fm^0,3: 0,45·10 = 4,5 MPa of clay of group 2 with 10 and 10', () => {
    expect(ec6Strengths('clay', 2, 10, 10)).toEqual({ fk: expect.closeTo(4.5, 9), fvk0: 0.3, fxk1: 0.1 });
    expect(ec6Strengths('concrete', 1, 10, 10).fk).toBeCloseTo(5.5, 9);
    expect(ec6Strengths('concrete', 3, 5, 5)).toMatchObject({ fk: expect.closeTo(2, 9), fvk0: 0.15 });
    expect(ec6Strengths('clay', 1, 10, 2)).toMatchObject({ fvk0: 0.1, fxk1: 0.1 });
    expect(ec6Strengths('concrete', 1, 10, 2).fxk1).toBe(0.05);
  });

  it('the mortar counts to 20 MPa and to twice the unit, and the unit to 75', () => {
    expect(ec6Strengths('clay', 1, 5, 30).fk).toBe(ec6Strengths('clay', 1, 5, 10).fk);
    expect(ec6Strengths('clay', 1, 30, 30).fk).toBe(ec6Strengths('clay', 1, 30, 20).fk);
    expect(ec6Strengths('clay', 1, 100, 10).fk).toBe(ec6Strengths('clay', 1, 75, 10).fk);
  });

  it('with an earthquake γM is two thirds, no less than 1,5, and γs 1', () => {
    expect(ec6Partial(2.7, true)).toEqual({ m: expect.closeTo(1.8, 9), s: 1 });
    expect(ec6Partial(2, true)).toEqual({ m: 1.5, s: 1 });
    expect(ec6Partial(2, false)).toEqual({ m: 2, s: 1.15 });
  });
});

describe('a wall that is pulled', () => {
  const holds = (seismic: boolean) => (2 * 4 * Math.PI * 64 * 500) / (seismic ? 1 : 1.15) / 1000;

  it('fails past As·fyd with no moment on it, and is not asked for it under compression', () => {
    for (const seismic of [true, false]) {
      const pulled = (k: number) => get(wall({ loads: [load({ n: -k * holds(seismic), m: 0, v: 0, seismic })] }), 'tension');
      expect(pulled(1.05)).toMatchObject({ status: 'fail', capacity: expect.closeTo(holds(seismic), 0) });
      expect(pulled(0.8).ratio).toBeCloseTo(0.8, 2);
    }
    expect(has(wall(), 'tension')).toBe(false);
  });

  it('spends the tension of its mortar before it bends across', () => {
    const at = (n: number) => get(wall({ loads: [load({ n, across: 0.5 })] }), 'outOfPlane').capacity!;
    expect(at(-20)).toBeLessThan(at(1e-6));
    expect(at(-1000)).toBe(0);
  });
});

describe('axial load', () => {
  it('Φ = 0,9 at the ends with the least eccentricity, less with slenderness and none with the load off the wall', () => {
    expect(ec6Reduction(0, 0.25, 0.5)).toBeCloseTo(0.9, 9);
    const u = (12 - 2) / (23 - 37 * 0.05);
    expect(ec6Reduction(0, 0.25, 3)).toBeCloseTo(0.9 * Math.exp((-u * u) / 2), 9);
    expect(ec6Reduction(0.125, 0.25, 3)).toBe(0);
    let last = 1;
    for (let e = 0; e < 0.13; e += 0.01) { const f = ec6Reduction(e, 0.25, 3); expect(f).toBeLessThanOrEqual(last); last = f; }
  });

  it('NRd = Φ·t·L·fd', () => {
    const r = get(wall(), 'axial');
    expect(r.capacity).toBeCloseTo(ec6Reduction(3 / 450, 0.25, 3) * (4.5 / 1.5) * 1000, 0);
    expect(r.demand).toBe(300);
  });

  it('a wall with little load that bends across counts the tension of its mortar', () => {
    const r = get(wall({ loads: [load({ n: 4, across: 0.5 })] }), 'outOfPlane');
    expect(r.capacity).toBeCloseTo(((0.1 / 1.5 + 0.004) * 1000 * 0.0625) / 6, 2);
    expect(r.status).toBe('ok');
    expect(has(wall(), 'outOfPlane')).toBe(false);
  });
});

describe('shear', () => {
  it('fvk = fvk0 + 0,4·σd, no more than 0,065·fb', () => {
    expect(ec6ShearStrength(0.3, 0.3, 10)).toBeCloseTo(0.42, 9);
    expect(ec6ShearStrength(0.3, 2, 10)).toBeCloseTo(0.65, 9);
    expect(ec6ShearStrength(0.3, -1, 10)).toBe(0.3);
  });

  it('a confined wall adds the masonry between its columns and their concrete, not their bars', () => {
    const r = get(wall(), 'shear'), column = ec6ConcreteShear(0.25, 0.25, 20);
    expect(column).toBeCloseTo(0.035 * (1 + Math.sqrt(0.2 / 0.22)) ** 1.5 * Math.sqrt(20) * 55, 6);
    expect(r.capacity).toBeCloseTo((0.42 / 1.5) * 1000 * 0.25 * 3.5 + 2 * column, 2);
    expect(get(wall({ columns: { at: [0.125, 3.875], lm: 3.75, tie: { ...tie, bars: 8, barDia: 20 } } }), 'shear').capacity).toBe(r.capacity);
  });

  it('a reinforced wall adds 0,9·Asw·fyd of the layers a 45° crack meets, up to 2 N/mm²', () => {
    const base = get(reinforced({ horizontal: { bars: 1, barDia: 4, s: 0.6 } }), 'shear').capacity!;
    expect(base).toBeCloseTo((0.42 / 1.5) * 1000, 2);
    const layers = 2 * 50.265 * 15;
    expect(get(reinforced(), 'shear').capacity).toBeCloseTo(base + (0.9 * layers * 500) / 1000, 0);
    expect(get(reinforced({ horizontal: { bars: 2, barDia: 20, s: 0.05 } }), 'shear').capacity).toBeCloseTo(2000, 6);
    const short = get(reinforced({ L: 1.5 }), 'shear').inputs.find((i) => i.symbol === 'VRd2')!.value;
    expect(short).toBeCloseTo((0.9 * layers * 0.5 * 500) / 1000, 0);
  });
});

describe('in-plane bending', () => {
  it('the tension of the far column and the load, about the middle of the wall', () => {
    const r = get(wall(), 'flexure'), T = 4 * 201.062 * 0.5, C = 300 + T, fd = 3000 * 0.25;
    expect(r.capacity).toBeCloseTo(Math.min(C * (2 - C / fd / 2) + T * 1.875, 0.3 * 3000 * 0.25 * 3.875 ** 2), 0);
  });

  it('is the same whichever way the earthquake pushes and never better than its worst side', () => {
    const uneven = (m: number) => get(wall({ columns: { at: [0.125, 2.5], lm: 2.4, tie }, loads: [load({ m })] }), 'flexure').capacity;
    expect(uneven(150)).toBe(uneven(-150));
    expect(uneven(150)!).toBeLessThan(get(wall(), 'flexure').capacity!);
  });
});

describe('details', () => {
  it('with an earthquake: 240 mm, 15, 1 % and 300 mm², stirrups every 150 mm', () => {
    expect(get(wall({ t: 0.2 }), 'thickness').status).toBe('fail');
    expect(get(wall({ h: 3.9 }), 'slenderness').status).toBe('fail');
    expect(get(wall(), 'columnSteel').demand).toBe(625);
    expect(get(wall({ beam: { ...tie, b: 0.15, h: 0.15 } }), 'beamSteel').demand).toBe(300);
    expect(get(wall({ beam: { ...tie, s: 0.2 } }), 'beamTies').status).toBe('fail');
    expect(get(wall({ mortar: 4 }), 'mortar').status).toBe('fail');
    expect(get(reinforced({ mortar: 8 }), 'mortar').status).toBe('fail');
  });

  it('with none: 27, 0,8 % and 200 mm², every 300 mm, and no row of EN 1998-1', () => {
    const calm = wall({ seismic: false, t: 0.15, beam: { ...tie, s: 0.3 } });
    expect(ec6Wall(calm).rows.some((r) => r.code === 'en-1998-1')).toBe(false);
    expect(get(calm, 'slenderness').capacity).toBe(27);
    expect(get(calm, 'columnSteel').demand).toBe(500);
    expect(get(calm, 'beamTies').status).not.toBe('fail');
  });

  it('a column every 4 m, and none stated is not a wall that verifies', () => {
    expect(get(wall({ columns: { at: [0.125, 4.875], lm: 4.75, tie } }), 'columnSpacing').status).toBe('fail');
    expect(get(wall({ columns: undefined }), 'columns')).toMatchObject({ ratio: null, status: 'notVerified' });
    expect(get(reinforced({ vertical: undefined }), 'reinforcement').status).toBe('notVerified');
  });
});
