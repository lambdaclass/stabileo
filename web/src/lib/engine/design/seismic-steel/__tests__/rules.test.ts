/** INPRES-CIRSOC 103 Parte IV (2005) against values worked by hand from its text. */
import { describe, expect, it } from 'vitest';
import {
  beamBracing, beamJointMoment, braceSlenderness, columnAxialRows, expectedYield, flangeLimit, overstrength, panelZone, steelRow, strongColumn, tubeLimit, webLimit, widthRows,
  type JointBeam, type SeismicSection,
} from '../rules';

const I = (h: number, b: number, tw: number, tf: number, A: number, iy: number, Zstrong: number, Zweak: number): SeismicSection =>
  ({ shape: 'I', h, b, tw, tf, A, rStrong: 0.4 * h, rWeak: iy, Zstrong, Zweak });
const IPE300 = I(0.3, 0.15, 0.0071, 0.0107, 53.8e-4, 0.0335, 628e-6, 125e-6);
const HEB240 = I(0.24, 0.24, 0.01, 0.017, 106e-4, 0.0608, 1053e-6, 498e-6);
const beam = (o: Partial<JointBeam> = {}): JointBeam => ({ id: 1, section: IPE300, fy: 235, span: 6, farEndRigid: true, gravityShear: 0, cos: 1, ...o });

describe('INPRES-CIRSOC 103 Parte IV', () => {
  it('reads Ry from Tabla 3.1 and Ω0 from Tabla 5.1', () => {
    expect(['CHS', 'RHS', 'I', 'I', 'I'].map((shape, i) => expectedYield({ shape, builtUp: i === 4 }, i === 3 ? 355 : 235))).toEqual([1.4, 1.3, 1.5, 1.3, 1.1]);
    expect([overstrength({ moment: 'special' }), overstrength({ braced: 'special' }), overstrength({ moment: 'special', braced: 'special' })]).toEqual([3, 2, 2.5]);
  });

  it('caps Fy at 350 MPa and Fy/Fu at 0.85 (3.1)', () => {
    expect(steelRow(235, 360)).toMatchObject({ status: 'ok', unit: '%', capacity: 85 });
    expect(steelRow(235, 360).ratio).toBeCloseTo(235 / 360 / 0.85, 9);
    expect(steelRow(345, 480)).toMatchObject({ status: 'nearLimit', demand: 345 });
    expect(steelRow(360, 520).status).toBe('fail');
    const tight = steelRow(240, 270);
    expect([tight.formula, tight.status]).toEqual(['Fy/Fu ≤ 0.85', 'fail']);
  });

  it('takes the web limit of Tabla 9.1 down with the axial force, never up at its break', () => {
    expect(webLimit(0, 235)).toBeCloseTo(89.04, 2);
    expect(webLimit(0.1, 235)).toBeCloseTo(75.33, 2);
    expect(webLimit(0.4, 235)).toBeCloseTo(63.2, 2);
    expect(webLimit(1.2, 235)).toBeCloseTo(43.31, 2);
    expect(Math.abs(webLimit(0.1250001, 235) / webLimit(0.125, 235) - 1)).toBeLessThan(0.006);
    for (let p = 0; p < 1.5; p += 0.01) if (Math.abs(p - 0.12) > 0.02) expect(webLimit(p + 0.01, 235)).toBeLessThanOrEqual(webLimit(p, 235));
  });

  it('holds rectangular tubes to the stricter of Tabla 9.1 and the λp of CIRSOC 301', () => {
    expect(758 / Math.sqrt(235)).toBeGreaterThan(tubeLimit(235));
    expect(tubeLimit(235)).toBeCloseTo(32.67, 2);
  });

  it('checks flanges to 136/√Fy where Tabla 9.1 applies and to λp elsewhere', () => {
    expect(flangeLimit(235, true)).toBeCloseTo(8.872, 3);
    expect(flangeLimit(235, false)).toBeCloseTo(11.086, 3);
    const [flange, web] = widthRows(HEB240, 235, { member: 'column', strict: true, Pu: 500, clause: '9.4.2' });
    expect(flange!.demand).toBeCloseTo(7.059, 3);
    expect(web!.demand).toBeCloseTo(20.6, 3);
    expect(web!.capacity).toBeCloseTo(webLimit(500 / (0.9 * 2491), 235), 6);
    expect(widthRows({ ...HEB240, shape: 'T' }, 235, { member: 'column', strict: true, Pu: 0, clause: '9.4.2' })[0]!.status).toBe('notVerified');
  });

  it('limits brace slenderness and the beams’ unbraced length', () => {
    expect(braceSlenderness(150, 235, false).capacity).toBeCloseTo(171.3, 1);
    expect(braceSlenderness(150, 235, true)).toMatchObject({ clause: '14.2', status: 'fail' });
    expect(beamBracing(2, 0.0335, 235, true).capacity).toBeCloseTo(2.495, 3);
    expect(beamBracing(3, 0.0335, 235, true).status).toBe('fail');
    expect(beamBracing(3, 0.0335, 235, false).capacity).toBeCloseTo(3.592, 3);
  });

  it('sums the joint moments of 9.5 with the shear between hinges', () => {
    const m = beamJointMoment(beam({ gravityShear: 20 }), 0.24);
    expect(m.Mpr).toBeCloseTo(243.507, 2);
    expect(m.V).toBeCloseTo((2 * 243.507) / 5.46 + 20, 2);
    expect(m.Mv).toBeCloseTo(m.V * 0.27, 6);
    const column = { Z: 1053e-6, A: 106e-4, fy: 235, Puc: 400 };
    const { row, ratio } = strongColumn([column, column], [beam()], 0.24, '4');
    const Mc = 2 * 1053e-6 * (235 - 400 / 10.6) * 1000;
    expect(row.capacity).toBeCloseTo(Mc, 6);
    expect(ratio).toBeCloseTo(Mc / (243.507 * (1 + (2 * 0.27) / 5.46)), 3);
    expect(strongColumn([column], [beam(), beam({ id: 2 })], 0.24, '4').row.status).toBe('fail');
    expect(strongColumn([column, column], [beam({ cos: 0.5 })], 0.24, '4').ratio).toBeCloseTo(2 * ratio, 6);
  });

  it('asks for the panel thickness a column web lacks, and passes one that has it', () => {
    const [shear, thickness] = panelZone(HEB240, 235, 400, [beam()], '4');
    const Ru = (0.8 * 1.5 * 235 * 628e-6 * 1000) / 0.2893;
    expect([shear!.status, shear!.ratio]).toEqual(['notVerified', null]);
    const need = Number(shear!.derivationMessages!.at(-1)!.params!.t);
    const flanges = (3 * 0.24 * 0.017 ** 2) / 0.3;
    expect(need).toBeCloseTo(((Ru / (0.75 * 0.6 * 235 * 1000) - flanges) / 0.24) * 1000, 1);
    expect(thickness!.capacity).toBe(10);
    expect(thickness!.demand).toBeCloseTo((278.6 + 206) / 90, 3);
    const [ok] = panelZone({ ...HEB240, tw: (need + 0.1) / 1000 }, 235, 400, [beam()], '4');
    expect(ok!.status).toMatch(/ok|nearLimit/);
    expect(panelZone(HEB240, 235, 2000, [beam()], '4')[0]!.clause).toBe('9.3.2');
  });

  it('reads the special combinations only past 0.40 of the design strength (8.2)', () => {
    const base = { phiPn: 1000, fy: 235, A: 106e-4, compression: 900, tension: 200, combo: { compression: 'a', tension: 'b' }, omega: 3 };
    expect(columnAxialRows({ ...base, Pu: 400 })).toEqual([]);
    const [c, t] = columnAxialRows({ ...base, Pu: 401 });
    expect([c!.ratio, c!.combination]).toEqual([0.9, 'a']);
    expect(t!.capacity).toBeCloseTo(0.9 * 2491, 6);
  });
});
