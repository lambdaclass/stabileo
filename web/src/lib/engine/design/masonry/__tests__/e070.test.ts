/** Norma E.070, against figures worked by hand from its text. */
import { describe, it, expect } from 'vitest';
import { axialLimit, coreArea, countsForShear, crackingShear, e070Moduli, e070StoreyRows, e070Wall, E070_UNITS, panelMoment, reinforcedMn, reinforcedPhi, slenderness, tieColumnForces, tieSpacing, type E070Wall } from '../e070';

const tie = { b: 0.13, d: 0.25, bars: 4, barDia: 12, tieDia: 6, s: 0.05 };
const wall = (over: Partial<E070Wall> = {}): E070Wall => ({
  kind: 'confined', material: 'clay', fm: 6.4, vm: 0.8, zone: 4, storey: 1, storeys: 2, L: 3, t: 0.13, h: 2.4,
  pm: 150, pg: 130, ve: 40, me: 100, fc: 17.5, fy: 420,
  columns: { n: 2, lm: 3, pcEnd: 40, pcInner: 60, crossWalls: false, end: tie }, beam: { b: 0.13, d: 0.2, bars: 4, barDia: 10 },
  out: { zuc1: 0.3, e: 0.15, gamma: 18, edges: 4 }, ...over,
});
const get = (w: E070Wall, key: string) => { const r = e070Wall(w).rows.find((x) => x.titleKey === `check.e070.${key}`); if (!r) throw new Error(key); return r; };
const has = (w: E070Wall, key: string) => e070Wall(w).rows.some((x) => x.titleKey === `check.e070.${key}`);

describe('the masonry', () => {
  it('its moduli are 500, 600 and 700·f\'m by the unit, and Gm 0,4·Em', () => {
    expect(e070Moduli(6.4, 'clay')).toEqual({ Em: 3200, Gm: 1280 });
    expect(e070Moduli(10, 'silica').Em).toBe(6000);
    expect(e070Moduli(10, 'concrete').Em).toBe(7000);
  });

  it('no unit of Tabla 9 is stated above the 0,319·√f\'m that caps v\'m', () => {
    for (const [k, u] of Object.entries(E070_UNITS)) expect(u.vm, k).toBeLessThanOrEqual(0.319 * Math.sqrt(u.fm) + 0.03);
  });
});

describe('cracking', () => {
  it('α = Ve·L/Me stays between a third and one', () => {
    expect(slenderness(40, 200, 3)).toBeCloseTo(0.6, 9);
    expect(slenderness(40, 1000, 3)).toBeCloseTo(1 / 3, 9);
    expect(slenderness(40, 100, 3)).toBe(1);
    expect(slenderness(-40, 200, 3)).toBeCloseTo(0.6, 9);
  });

  it('Vm = 0,5·v\'m·α·t·L + 0,23·Pg = 156 + 29,9 kN; 0,35 with sand-lime units', () => {
    expect(crackingShear(wall(), 1)).toBeCloseTo(185.9, 6);
    expect(crackingShear(wall({ material: 'silica' }), 1)).toBeCloseTo(139.1, 6);
    expect(crackingShear(wall({ vm: 5 }), 1)).toBeCloseTo(0.5 * 319 * Math.sqrt(6.4) * 0.39 + 29.9, 6);
  });

  it('the moderate earthquake may reach 0,55·Vm', () => {
    const r = get(wall(), 'cracking');
    expect(r.capacity).toBeCloseTo(102.245, 3);
    expect(r.ratio).toBeCloseTo(0.391, 3);
    expect(get(wall({ ve: 103 }), 'cracking').status).toBe('fail');
  });

  it('the severe earthquake is the moderate one times Vm1/Ve1, no less than 2 and no more than 3', () => {
    expect(e070Wall(wall())).toMatchObject({ factor: 3, vu: 120, mu: 300 });
    expect(e070Wall(wall({ ve: 74.36, me: 100 })).factor).toBeCloseTo(2.5, 6);
    expect(e070Wall(wall({ ve: 150, me: 100 })).factor).toBe(2);
    expect(e070Wall(wall({ storey: 2, crack1: 2.2, ve: 20 })).vu).toBeCloseTo(44, 9);
  });
});

describe('service', () => {
  it('σm is held by slenderness (0,924 MPa here) or by 0,15·f\'m', () => {
    expect(axialLimit(6.4, 2.4, 0.13)).toBeCloseTo(0.9239, 3);
    expect(axialLimit(6.4, 2.4, 0.23)).toBeCloseTo(0.96, 9);
    expect(axialLimit(6.4, 5, 0.13)).toBe(0);
    expect(get(wall(), 'axial').demand).toBeCloseTo(0.385, 3);
  });

  it('t ≥ h/20, or h/25 in zone 1', () => {
    expect(get(wall(), 'thickness').ratio).toBeCloseTo(0.12 / 0.13, 3);
    expect(get(wall({ zone: 1 }), 'thickness').ratio).toBeCloseTo(0.096 / 0.13, 3);
  });
});

describe('tie columns of a cracked storey (Tabla 11)', () => {
  it('end columns: M = 300 − ½·185,9·2,4 = 76,92; F = 25,64; Vc = 92,95; C = 65,64 kN', () => {
    const f = tieColumnForces({ vm: 185.9, mu: 300, L: 3, h: 2.4, lm: 3, n: 2, pc: 40, end: true });
    expect(f.v).toBeCloseTo(92.95, 6);
    expect(f.t).toBe(0);
    expect(f.c).toBeCloseTo(65.64, 6);
    expect(tieColumnForces({ vm: 185.9, mu: 300, L: 3, h: 2.4, lm: 3, n: 2, pc: 10, end: true }).t).toBeCloseTo(15.64, 6);
  });

  it('inner columns of a wall of two panels: Vc = 200·3/(6·4) = 25; T = 200·2,4/6 − 30 = 50; C = 30 − 40 → 0', () => {
    expect(tieColumnForces({ vm: 200, mu: 999, L: 6, h: 2.4, lm: 3, n: 3, pc: 30, end: false })).toEqual({ v: 25, t: 50, c: 0 });
  });

  it('the bars carry shear friction and tension: 92 950/(420·0,8·0,85) = 325,5 mm²', () => {
    const r = get(wall(), 'columnEndSteel');
    expect(r.demand).toBeCloseTo(325.46, 1);
    expect(r.capacity).toBeCloseTo(452.39, 1);
    expect(get(wall(), 'columnEndFriction').capacity).toBeCloseTo(96.69, 1);
  });

  it('a core with bars enough for C is no larger than them, and grows with C without cross walls', () => {
    expect(coreArea(65.64, 452.39, 420, 17.5, false)).toBeCloseTo(452.39, 6);
    expect(coreArea(300, 400, 420, 17.5, false)).toBeCloseTo(400 + (300000 / 0.7 - 168000) / (0.85 * 0.8 * 17.5), 6);
    expect(coreArea(300, 400, 420, 17.5, true)).toBeLessThan(coreArea(300, 400, 420, 17.5, false));
  });

  it('the ties at the ends: s2 = 56,5·420/(0,12·90·17,5) = 125,7 mm, s1 less, d/4 = 62,5 mm governs', () => {
    expect(tieSpacing({ ...tie, d: 0.25 }, 17.5, 420)).toBeCloseTo(0.0625, 6);
    expect(tieSpacing({ ...tie, d: 0.15 }, 17.5, 420)).toBeCloseTo(0.05, 6);
    const s1 = (2 * Math.PI * 9 * 420) / (0.3 * 90 * 17.5 * (32500 / 18900 - 1));
    expect(tieSpacing({ ...tie, d: 0.25, tieDia: 6 }, 17.5, 420) * 1000).toBeLessThanOrEqual(s1);
  });

  it('the tie beam pulls Ts = Vm·Lm/(2·L) = 92,95 kN: 245,9 mm² at φ 0,9', () => {
    expect(get(wall(), 'beamSteel').demand).toBeCloseTo(245.9, 1);
  });
});

describe('storeys above the first', () => {
  const upper = (over: Partial<E070Wall> = {}) => wall({ storey: 2, crack1: 2.5, ve: 20, me: 30, pm: 70, pg: 60, ...over });
  it('one that does not crack is designed for bending alone: T = Mu/L − Pc', () => {
    const r = e070Wall(upper({ me: 90 }));
    expect(r.cracked).toBe(false);
    expect(get(upper({ me: 90, columns: { ...wall().columns!, pcEnd: 15 } }), 'columnEndSteel').inputs.find((i) => i.symbol === 'T')!.value).toBeCloseTo(60, 6);
    expect(has(upper(), 'columnEndFriction')).toBe(false);
  });

  it('one whose Vu passes Vm cracks, and its ties are designed as those of the first', () => {
    const u = upper({ ve: 80, me: 100 });
    expect(e070Wall(u)).toMatchObject({ cracked: true, needsHorizontal: true });
    expect(has(u, 'columnEndFriction')).toBe(true);
  });
});

describe('horizontal reinforcement', () => {
  it('is asked for where Vu reaches Vm, σm passes 0,05·f\'m, or on the first of more than three storeys', () => {
    expect(e070Wall(wall({ pm: 100 })).needsHorizontal).toBe(false);
    expect(e070Wall(wall({ pm: 126 })).needsHorizontal).toBe(true);
    expect(e070Wall(wall({ pm: 100, storeys: 4 })).needsHorizontal).toBe(true);
    expect(e070Wall(wall({ pm: 100, ve: 74.36 })).needsHorizontal).toBe(true);
  });

  it('missing, it fails; 1 Ø6 every 200 mm in 130 mm gives 0,00109 and passes', () => {
    expect(get(wall(), 'horizontalSteel').status).toBe('fail');
    const r = get(wall({ horizontal: { bars: 1, barDia: 6, s: 0.2 } }), 'horizontalSteel');
    expect(r.capacity).toBeCloseTo(0.001, 3);
    expect(r.ratio).toBeCloseTo(0.92, 2);
  });
});

describe('reinforced masonry', () => {
  const reinforced = (over: Partial<E070Wall> = {}) => wall({
    kind: 'reinforced', material: 'concrete', fm: 8.3, vm: 0.9, t: 0.14, columns: undefined, beam: undefined, ve: 60, me: 180,
    vertical: { endBars: 2, endDia: 12, dia: 10, s: 0.4 }, horizontal: { bars: 1, barDia: 10, s: 0.2 }, ...over });

  it('Mn = As·fy·D + Pu·L/2 and φ by the axial load, worked by hand', () => {
    expect(reinforcedMn(226.19, 420, 3, 117)).toBeCloseTo(226.19 * 0.42 * 2.4 + 175.5, 6);
    expect(reinforcedPhi(117, { fm: 8.3, t: 0.14, L: 3 })).toBeCloseTo(0.85 - (0.2 * 117) / 348.6, 9);
    expect(reinforcedPhi(1e6, { fm: 8.3, t: 0.14, L: 3 })).toBe(0.65);
    const r = get(reinforced(), 'flexure');
    expect(r.demand).toBe(225);
    expect(r.capacity).toBeCloseTo((0.85 - 23.4 / 348.6) * (226.195 * 1.008 + 175.5), 1);
  });

  it('the shear follows the bending it can really take, never below Vm1, all of it on the horizontal bars', () => {
    const w = reinforced(), r = e070Wall(w), mn = reinforcedMn(226.195, 420, 3, 187.5);
    expect(r.vuf).toBeCloseTo(Math.max(1.25 * 75 * (mn / 225), r.vmr), 1);
    expect(get(w, 'shear').capacity).toBeCloseTo((78.54 * 420 * 2.4) / 0.2 / 1000, 0);
    expect(get(reinforced({ me: 100 }), 'shear').inputs.find((i) => i.symbol === 'D')!.value).toBe(3);
  });

  it('with neither its bars nor its hold stated, nothing reads as verified', () => {
    const rows = e070Wall(reinforced({ vertical: undefined, out: undefined })).rows.filter((x) => x.ratio === null);
    expect(rows.map((x) => x.titleKey)).toEqual(['check.e070.reinforcement', 'check.e070.outOfPlane']);
    expect(rows.every((x) => x.status === 'notVerified')).toBe(true);
  });

  it('free ends past 0,3·f\'m need confining, and then bars of at least s/13', () => {
    const heavy = reinforced({ freeEnds: true, me: 400 });
    expect(get(heavy, 'edges').status).toBe('fail');
    expect(get({ ...heavy, edgeConfinement: 0.1 }, 'edges')).toMatchObject({ demand: 7.692, capacity: 12, status: 'ok' });
  });
});

describe('loads across the wall', () => {
  it('Tabla 12, at its points, between them and past its end', () => {
    expect(panelMoment(4, 3, 2.5)).toMatchObject({ m: 0.0627, a: 2.5 });
    expect(panelMoment(4, 2.5, 2.75).m).toBeCloseTo((0.0479 + 0.0627) / 2, 9);
    expect(panelMoment(4, 10, 2)).toEqual({ m: 0.125, a: 2 });
    expect(panelMoment(3, 3, 3)).toEqual({ m: 0.112, a: 3 });
    expect(panelMoment(2, 9, 3)).toEqual({ m: 0.125, a: 3 });
    expect(panelMoment(1, 9, 1)).toEqual({ m: 0.5, a: 1 });
  });

  it('a wall held on its four edges within 7.1.1 needs no check; an eccentric load, or two edges, brings it back', () => {
    expect(e070Wall(wall()).outExempt).toBe(true);
    expect(has(wall({ out: { zuc1: 0.3, e: 0.15, gamma: 18, edges: 4, eccentricMoment: 0.1 } }), 'outCombined')).toBe(true);
    const r = get(wall({ storeys: 1, out: { zuc1: 0.3, e: 0.15, gamma: 18, edges: 2 } }), 'outTension');
    const m = 0.125 * (0.8 * 0.3 * 18 * 0.15) * 2.4 ** 2, fm = (6 * m) / 0.13 ** 2 / 1000, fa = 130 / 0.39 / 1000;
    expect(r.demand).toBeCloseTo(fm - fa, 3);
    expect(r.ratio).toBeGreaterThanOrEqual(0);
  });
});

describe('a storey', () => {
  const o = { z: 0.45, u: 1, s: 1.05, storeys: 2 };
  it('sums the walls long enough to count, against the severe earthquake and the least density', () => {
    const s = { direction: 'x' as const, storey: 1, area: 100, vSevere: 300, walls: [{ L: 3, t: 0.13, vmr: 180 }, { L: 4, t: 0.13, vmr: 200 }, { L: 1.1, t: 0.13, vmr: 50 }] };
    const [shear, density] = e070StoreyRows(s, o);
    expect(shear!.capacity).toBe(380);
    expect(density!.demand).toBeCloseTo((0.45 * 1.05 * 2) / 56, 3);
    expect(density!.ratio).toBeCloseTo(0.016875 / 0.0091, 2);
    expect(countsForShear(1.2)).toBe(true);
  });
});

describe('any wall', () => {
  it('more shear never lowers a ratio of shear, and nothing comes out not a number', () => {
    for (const kind of ['confined', 'reinforced'] as const) for (const storey of [1, 2]) {
      let last = 0;
      for (let ve = 0; ve <= 200; ve += 10) {
        const w = wall({ kind, storey, crack1: 2.5, ve, me: ve * 2, vertical: { endBars: 2, endDia: 12, dia: 10, s: 0.4 }, horizontal: { bars: 1, barDia: 8, s: 0.2 } });
        const { rows } = e070Wall(w);
        for (const r of rows) if (r.ratio !== null) expect(Number.isNaN(r.ratio), `${r.titleKey} at ${ve}`).toBe(false);
        const c = rows.find((r) => r.titleKey === 'check.e070.cracking')!.ratio!;
        expect(c).toBeGreaterThanOrEqual(last);
        last = c;
      }
    }
  });
});
