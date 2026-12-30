import { describe, expect, it } from 'vitest';
import { ACI_COLUMN, CIRSOC_COLUMN } from '../../column-row';
import { aciRound, aciRoundShear } from '../aci';
import { roundRow } from '../design';
import { discArea, ringArea, ringBars } from '../geometry';
import { utilisationOf } from '../section';
import { context, failed, fmt, lineOf, roundDemand } from './fixture';

const INCH = 0.0254, PSI = 6894.757e-6, KIP = 4.448222, KIP_FT = 1.3558179;
const cirsoc = roundRow(aciRound(CIRSOC_COLUMN)), aci = roundRow(aciRound(ACI_COLUMN));

describe('ACI 318-19 against StructurePoint’s circular spiral column', () => {
  const d = roundDemand(20 * INCH, []), c = context({ mat: { fc: 5000 * PSI, fy: 60000 * PSI }, cover: 1.5 * INCH });
  const r = 7.365 * INCH, bars = Array.from({ length: 8 }, (_, k) => ({ x: r * Math.cos(Math.PI / 2 + (k * Math.PI) / 4), y: r * Math.sin(Math.PI / 2 + (k * Math.PI) / 4), area: 1.27 * INCH * INCH }));
  const cap = aciRound(ACI_COLUMN)({ d, c, fmt, stack: {} }).capacity(bars, { tieDia: 9.5, tieSpacing: 0.05, spiral: true });
  it('caps the compression at 0.85·φ·Po with φ = 0.75', () => expect(cap.max / KIP).toBeCloseTo(1212.3, 0));
  it('runs out of tension at 0.9·fy·Ast', () => expect(cap.min / KIP).toBeCloseTo(-548.6, 0));
  it.each([[984.5, 208.16], [642.2, 281.43], [389.2, 305.8], [26.6, 295.31], [0, 288.09]])('φPn = %f kip', (n, m) => {
    // The published points hold a bar on the plane of bending, the other orientation being within 2 % of it, and take φ from fy/Es where §21.2.2.1 allows 0.002.
    const own = cap.momentAt(n * KIP) / KIP_FT;
    expect(own).toBeLessThanOrEqual(m * 1.003);
    expect(own).toBeGreaterThan(m * 0.98);
  });
});

describe('a round column by CIRSOC 201-2025', () => {
  const d = roundDemand(0.5, [{ pu: 1800, mxTop: 90, mxBot: -60, myTop: 60, myBot: -40, vx: 50, vy: 33 }, { pu: 900, mxTop: 140, mxBot: -100, vx: 80 }]);
  const row = cirsoc(d, context(), undefined, fmt);
  it('is designed in hoops with six bars or more', () => {
    expect(failed(row)).toEqual([]);
    expect(row.adopted.ring).toBeGreaterThanOrEqual(6);
    expect(row.adopted).toMatchObject({ nx: 0, ny: 0 });
    expect(row.adopted.spiral).toBeUndefined();
    expect(row.checks.area).toBeCloseTo(ringArea(row.adopted), 9);
    expect(row.checks.area).toBeGreaterThanOrEqual(0.01 * discArea(0.5) * 1e4);
  });
  it('checks the resultant of both planes', () => {
    const spec = aciRound(CIRSOC_COLUMN)({ d, c: context(), fmt, stack: {} }), cap = spec.capacity(ringBars(0.5, row.adopted, 0.04), row.adopted);
    expect(row.checks.ratio).toBeCloseTo(Math.max(utilisationOf(cap, { pu: 1800, m: Math.hypot(90, 60) }), utilisationOf(cap, { pu: 900, m: 140 }), utilisationOf(cap, { pu: 1800, m: Math.hypot(60, 40) })), 9);
    expect(row.combos.rows[0]!.state).toMatchObject({ mx: Math.hypot(90, 60), my: 0 });
    expect(lineOf(row, 'rcSheets.round.v.shear')!.demand).toMatch(/kN/);
  });
  it('turning the demand about the axis changes nothing', () => {
    for (const t of [0.3, 1.1, 2.5]) {
      const turn = (x = 0, y = 0) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)] as const;
      const cases = d.cases.map((k) => { const [mxTop, myTop] = turn(k.mxTop, k.myTop), [mxBot, myBot] = turn(k.mxBot, k.myBot), [vx, vy] = turn(k.vx, k.vy); return { ...k, mxTop, myTop, mxBot, myBot, vx, vy }; });
      const other = cirsoc({ ...d, cases }, context(), undefined, fmt);
      expect(other.adopted).toEqual(row.adopted);
      expect(other.checks.ratio).toBeCloseTo(row.checks.ratio, 9);
      expect(other.checks.shearX).toBeCloseTo(row.checks.shearX, 9);
    }
  });
  it('a spiral takes more axial force, with its ratio and its pitch checked', () => {
    const heavy = roundDemand(0.5, [{ pu: 3900, mxTop: 20, mxBot: 20 }]);
    const tied = cirsoc(heavy, context(), undefined, fmt), wound = cirsoc(heavy, context({ spiral: true }), undefined, fmt);
    expect(failed(wound)).toEqual([]);
    expect(wound.adopted.spiral).toBe(true);
    expect(wound.adopted.tieDia).toBeGreaterThanOrEqual(10);
    expect(wound.adopted.tieSpacing - wound.adopted.tieDia / 1000).toBeGreaterThanOrEqual(0.025 - 1e-9);
    expect(wound.adopted.tieSpacing - wound.adopted.tieDia / 1000).toBeLessThanOrEqual(0.075 + 1e-9);
    expect(lineOf(wound, 'rcSheets.round.v.spiralRatio')!.ok).toBe(true);
    expect(wound.checks.area).toBeLessThan(tied.checks.area);
  });
  it('says so when the user’s bars fall short', () => {
    const own = cirsoc(d, context(), { corner: 12, nx: 0, dx: 12, ny: 0, dy: 12, ring: 3, tieDia: 6, tieSpacing: 0.25 }, fmt);
    expect(failed(own)).toEqual(expect.arrayContaining(['rcSheets.round.v.leastBars', 'rcSheets.v.rhoMin', 'rcSheets.v.tieSpacing']));
    expect(own.status).toBe('fail');
  });
  it('ignores a rectangular layout left over from before the section turned round', () => {
    const own = cirsoc(d, context(), { corner: 16, nx: 2, dx: 16, ny: 2, dy: 16, tieDia: 8, tieSpacing: 0.15 }, fmt);
    expect(own.isAdopted).toBe(false);
    expect(own.adopted.ring).toBe(row.adopted.ring);
  });
  it('keeps the ring of the storey below', () => {
    const up = cirsoc(roundDemand(0.5, [{ pu: 700, mxTop: 40, mxBot: -30 }]), context(), undefined, fmt, { pattern: { nx: 0, ny: 0, ring: 10, maxDia: 20 }, fromBelow: true, belowDia: 20 });
    expect(up.adopted.ring).toBe(10);
    expect(up.lap!.length).toBeGreaterThan(0.3);
    expect(up.step).toBeUndefined();
  });
});

describe('shear of a disc by §22.5.2.2', () => {
  it('reads bw = D, d = 0.8·D and two bars of the hoop', () => {
    const a = { corner: 20, nx: 0, dx: 20, ny: 0, dy: 20, ring: 8, tieDia: 10, tieSpacing: 0.15 };
    const [none, pressed] = aciRoundShear(0.5, 0.04, { fc: 30, fy: 420 }, a, [0, 1000]);
    // Table 22.5.5.1 with the least stirrups in place: the greater of (a) and (b).
    const vs = (2 * 78.54 * 420 * 400) / 150 / 1000;
    const far = 3 * Math.PI * 100, rho = far / (500 * 400), vcA = 0.17 * Math.sqrt(30) * 500 * 400 / 1000, vcB = 0.66 * Math.cbrt(rho) * Math.sqrt(30) * 500 * 400 / 1000;
    expect(none).toBeCloseTo(0.75 * (Math.max(vcA, vcB) + vs), 0);
    expect(pressed! - none!).toBeCloseTo(0.75 * Math.min(1000 / 6 / discArea(0.5) / 1000, 0.05 * 30) * 500 * 400 / 1000, 0);
  });
});

describe('a round column of a special moment frame', () => {
  const d = roundDemand(0.6, [{ pu: 1500, puMin: 1400, mxTop: 220, mxBot: -200, vx: 150 }], { lu: 2.8 });
  it.each([false, true])('is confined over lo, spiral: %s', (spiral) => {
    const row = aci(d, context({ seismic: { overstrength: 1.25 }, spiral, minTieSpacing: 0.075, tieDiameters: [10, 12.7, 16], diameters: [16, 19, 22, 25] }), undefined, fmt);
    expect(failed(row)).toEqual([]);
    expect(row.confinement!.lo).toBeCloseTo(0.6, 9);
    expect(row.adopted.tieSpacing).toBeLessThanOrEqual(row.confinement!.so + 1e-9);
    const own = lineOf(row, 'rcSheets.round.v.confinement')!;
    expect(own.ratio).toBeLessThanOrEqual(1);
    expect(row.adopted.ring).toBeGreaterThanOrEqual(6);
    expect(row.req.barsTension).toBe(true);
  });
  it('asks 0.12·f’c/fyt or 0.45·(Ag/Ach − 1)·f’c/fyt of the hoops’ volume, whichever is more', () => {
    const row = aci(d, context({ seismic: { overstrength: 1.25 }, minTieSpacing: 0.075, tieDiameters: [10, 12.7, 16] }), undefined, fmt);
    const need = Math.max(0.12, 0.45 * ((0.6 / 0.52) ** 2 - 1)) * 30 / 420 * 100;
    expect(lineOf(row, 'rcSheets.round.v.confinement')!.demand).toBe(`ρs ≥ ${fmt(need, 2)} %`);
  });
});
