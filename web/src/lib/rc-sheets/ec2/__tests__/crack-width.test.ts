import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { Serviceable } from '../../deflection';
import { makeFmt } from '../../format';
import { barArea, faceLayout, groupsArea } from '../../bars';
import type { BarGroup, SheetCode } from '../../types';
import { EC2_SET, matOf } from '../basis';
import { crackFace, sustainedAt } from '../beam-checks';
import { makeBeamLine } from '../beam-line';
import { makeBeamRow } from '../beam-row';
import { CRACK_LIMIT, crackWidth, equivalentDia, type CrackSection } from '../crack-width';

const mat = (fck: number) => matOf(fck, 500, EC2_SET.p);

/** fck, b, h, d, As, φ, c, s (mm, mm²), creep, Ms (kN·m) → sr,max and wk of the functions of 7.3.4 in fib-international/structuralcodes d0b8a60c82, Apache-2.0. */
const REFERENCE: ReadonlyArray<readonly number[]> = [
  [40, 400, 300, 270.0, 549.78, 10, 25, 90, 1.5, 37.2, 173.6524, 0.172623],
  [25, 250, 700, 670.0, 471.24, 10, 25, 320, 0, 47.62, 760.1436, 0.428185],
  [25, 400, 700, 662.5, 1472.62, 25, 25, 150, 2.5, 237.78, 193.2255, 0.23898],
  [60, 1000, 300, 240.0, 314.16, 10, 55, 90, 2.5, 11.28, 644.0026, 0.309058],
  [40, 250, 500, 462.5, 2454.37, 25, 25, 150, 0, 277.05, 125.5845, 0.1624],
  [60, 250, 700, 650.0, 549.78, 10, 45, 90, 2.5, 51.6, 249.6296, 0.119826],
  [60, 400, 300, 237.0, 1206.37, 16, 55, 320, 1.5, 53.87, 257.358, 0.222566],
  [30, 1000, 300, 260.0, 549.78, 10, 35, 220, 2.5, 28.74, 302.6119, 0.199743],
  [40, 400, 700, 642.5, 1472.62, 25, 45, 90, 2.5, 182.01, 318.9457, 0.25073],
  [30, 250, 500, 435.0, 942.48, 20, 55, 90, 2.5, 97.55, 278.3907, 0.336563],
  [40, 1000, 500, 442.5, 2945.24, 25, 45, 320, 0, 191.86, 512.0959, 0.245806],
  [40, 1000, 500, 470.0, 628.32, 10, 25, 220, 2.5, 77.02, 524.4541, 0.440521],
  [50, 1000, 500, 437.0, 603.19, 16, 55, 320, 1.5, 39.72, 550.6963, 0.26435],
  [60, 400, 300, 269.0, 565.49, 12, 25, 150, 2.5, 21.5, 184.0406, 0.088336],
  [50, 400, 500, 469.0, 678.58, 12, 25, 320, 2.5, 62.85, 462.91, 0.316733],
  [30, 1000, 500, 445.0, 1570.8, 20, 45, 320, 0, 104.87, 541.835, 0.26008],
  [25, 250, 300, 259.0, 339.29, 12, 35, 320, 2.5, 12.28, 262.0194, 0.134556],
  [40, 250, 500, 455.0, 2199.11, 20, 35, 220, 2.5, 226.66, 149.8353, 0.194259],
  [40, 1000, 300, 265.0, 2513.27, 20, 25, 320, 1.5, 126.92, 251.6962, 0.221488],
  [50, 400, 300, 240.0, 314.16, 10, 55, 90, 0, 15.64, 373.9, 0.24671],
  [30, 400, 300, 270.0, 235.62, 10, 25, 150, 2.5, 9.29, 301.4502, 0.144699],
  [40, 250, 700, 669.0, 791.68, 12, 25, 320, 0, 138.09, 730.3785, 0.868],
  [40, 1000, 500, 445.0, 942.48, 20, 45, 90, 1.5, 85.59, 638.1358, 0.421145],
  [50, 400, 500, 469.0, 339.29, 12, 25, 220, 2.5, 32.34, 510.4629, 0.336934],
];

const base: CrackSection = { b: 0.3, h: 0.6, d: 0.552, as: 12.57e-4, dia: 20, c: 38, s: 68, ms: 150, creep: 2 };

describe('the crack width of 7.3.4', () => {
  it.each(REFERENCE)('C%d, %d × %d: the spacing and the width of the reference', (...r) => {
    const [fck, b, h, d, as, dia, c, s, creep, ms, sr, wk] = r as number[];
    const got = crackWidth({ b: b! / 1000, h: h! / 1000, d: d! / 1000, as: as! * 1e-6, dia: dia!, c: c!, s: s!, creep: creep!, ms: ms! }, mat(fck!));
    expect(got.sr).toBeCloseTo(sr!, 2);
    expect(got.wk).toBeCloseTo(wk!, 5);
  });

  it('is nothing without a moment and grows with the moment and the cover', () => {
    expect(crackWidth({ ...base, ms: 0 }, mat(30)).wk).toBe(0);
    let last = 0;
    for (let ms = 10; ms <= 300; ms += 10) { const { wk } = crackWidth({ ...base, ms }, mat(30)); expect(wk).toBeGreaterThan(last); last = wk; }
    expect(crackWidth({ ...base, c: 58 }, mat(30)).wk).toBeGreaterThan(crackWidth(base, mat(30)).wk);
  });

  it('never takes the concrete between cracks for more than four tenths of the steel strain', () => {
    for (const fck of [20, 30, 50, 90]) for (const ms of [5, 20, 80, 200]) {
      const r = crackWidth({ ...base, ms }, mat(fck));
      expect(r.strain).toBeGreaterThanOrEqual(0.6 * r.sigma / 200000 - 1e-12);
      expect(r.strain).toBeLessThan(r.sigma / 200000);
    }
  });

  it('takes the distance to the neutral axis where the bars are too far apart', () => {
    const near = crackWidth({ ...base, s: 5 * (38 + 10) }, mat(30)), far = crackWidth({ ...base, s: 5 * (38 + 10) + 1 }, mat(30));
    expect([near.far, far.far]).toEqual([false, true]);
    expect(far.sr).toBeCloseTo(1300 * (0.6 - far.x), 9);
  });

  it('finds no crack where no service moment reaches fctm, and only there (7.1(2))', () => {
    const mcr = (mat(30).fctm * 1000 * 0.3 * 0.6 ** 2) / 6;
    expect(crackWidth({ ...base, ms: 30, most: mcr - 0.01 }, mat(30))).toMatchObject({ uncracked: true, wk: 0 });
    const cracked = crackWidth({ ...base, ms: 30, most: mcr + 0.01 }, mat(30));
    expect(cracked.uncracked).toBe(false);
    expect(cracked.wk).toBeCloseTo(crackWidth({ ...base, ms: 30 }, mat(30)).wk, 12);
  });

  it('reads two diameters as the one of (7.12)', () => {
    expect(equivalentDia([{ count: 3, dia: 20 }, { count: 5, dia: 12 }])).toBeCloseTo(16, 9);
    expect(equivalentDia([{ count: 6, dia: 24 }, { count: 2, dia: 10 }])).toBeCloseTo(22.29268, 4);
  });
});

describe('a face the tables of 7.3.3 let through', () => {
  it('fails where two thick bars stand at the corners of a wide beam', () => {
    const groups: BarGroup[] = [{ count: 2, dia: 20 }];
    const d = 0.8 - faceLayout(groups, 0.4, 0.02, 8).centroidFromFace;
    const r = crackFace(groups, 0.4, 0.8, d, 0.02, 8, true, 160, 0, mat(40), true);
    expect(r.s).toBeGreaterThan(300);
    expect(r.read!.far).toBe(true);
    expect(r.read!.wk).toBeGreaterThan(3 * CRACK_LIMIT);
    expect(r.ok).toBe(false);
  });

  it('is not checked where the face is not in tension, and is refused where the service moment is unknown', () => {
    const groups: BarGroup[] = [{ count: 4, dia: 20 }];
    expect(crackFace(groups, 0.3, 0.6, 0.55, 0.03, 8, false, 200, 2, mat(30), true)).toMatchObject({ ok: true, read: null, noService: false });
    expect(crackFace(groups, 0.3, 0.6, 0.55, 0.03, 8, true, null, 2, mat(30), true)).toMatchObject({ ok: false, read: null, noService: true });
  });
});

const fmt = makeFmt('.');
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const combo = (pos: number, neg: number): BeamComboForces => ({ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, nStart: 0, nSpan: 0, nEnd: 0, v: 90, nV: 0, t: 0 });
const beam = (b: number, h: number, pos: number, share: number): BeamDemand & Serviceable => ({
  key: 'beam:1:0', name: 'V1', length: 7, b, h, start: sec(0, 0, 0), span: sec(3.5, pos, 0), end: sec(7, 0, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 90 }, nAtV: 0, tu: { value: 0 }, combos: [combo(pos, 0)],
  service: { dead: { k: 0, m: share * pos }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
});
const CODES: SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete'];

describe('the distance between the bars of a face', () => {
  const face = (groups: BarGroup[]) => crackFace(groups, 0.35, 0.65, 0.65 - faceLayout(groups, 0.35, 0.03, 8).centroidFromFace, 0.03, 8, true, 60, 2, mat(30), true);
  it('counts every bar of the outer row, however the bars are grouped', () => {
    const one = face([{ count: 6, dia: 12 }]), split = face([{ count: 2, dia: 12 }, { count: 2, dia: 12 }, { count: 2, dia: 12 }]);
    expect(one.s).toBeCloseTo((350 - 76 - 12) / 5, 6);
    expect(split.s).toBeCloseTo(one.s, 9);
    expect(split.read!.wk).toBeCloseTo(one.read!.wk, 12);
    expect(split.read!.far).toBe(false);
  });
  it('stays that of the two corner bars where nothing stands between them, and the web where one bar stands alone', () => {
    expect(face([{ count: 2, dia: 16 }]).s).toBeCloseTo(350 - 76 - 16, 6);
    expect(face([{ count: 1, dia: 16 }]).s).toBe(350);
  });
});

describe('the beams the sheets propose', () => {
  it.each(CODES)('keep their cracks within the limit under %s, whatever the cover', (code) => {
    let checked = 0, governed = 0;
    for (const [b, h] of [[0.25, 0.5], [0.3, 0.6], [0.4, 0.8]] as const) for (const cover of [0.02, 0.03, 0.045]) for (const mu of [0.05, 0.1, 0.16]) for (const share of [0.45, 0.65]) {
      const d = beam(b, h, mu * b * (0.9 * h) ** 2 * 20000, share);
      const row = rulesFor(code).beamRow(d, { mat: { fc: 30, fy: 500 }, cover, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' }, undefined, fmt);
      const line = row.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack')!;
      expect(line.ok, `${b}×${h} c ${cover} μ ${mu} share ${share}`).toBe(true);
      expect(line.ratio!).toBeLessThanOrEqual(1 + 1e-6);
      expect(row.status, `${b}×${h} c ${cover} μ ${mu} share ${share}`).not.toBe('fail');
      if (groupsArea(row.adopted.bottom) > 1.15 * row.req.bottom + barArea(20)) governed++;
      checked++;
    }
    expect(checked).toBe(54);
    expect(governed).toBeLessThan(15);
  });
});

describe('a continuous beam whose bars are cut off', () => {
  const L = 6.5, ctx = { mat: { fc: 30, fy: 500 }, cover: 0.035, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const xs = Array.from({ length: 27 }, (_, i) => (i * L) / 26);
  const rowsOf = (q: number, share: number) => [0, 1].map((k) => {
    const hog = (q * L * L) / 8, m = (x: number) => (q * x * (L - x)) / 2 - hog * (k ? 1 - x / L : x / L);
    const at = (x: number) => sec(x, Math.max(0, m(x)), Math.max(0, -m(x))), peak = xs.reduce((w, x) => (m(x) > m(w) ? x : w));
    const forces: BeamComboForces = { ...combo(m(peak), hog), v: 0.625 * q * L, mStart: m(0), mEnd: m(L), stations: xs.map((x) => ({ x, m: m(x), n: 0, v: q * Math.abs(L / 2 - x), t: 0 })) } as BeamComboForces;
    const zeros = xs.map(() => 0), dead = xs.map((x) => share * m(x));
    return makeBeamRow(EC2_SET)({
      key: `beam:1:${k}`, name: `V${k + 1}`, length: L, b: 0.3, h: 0.6, start: at(0), span: at(peak), end: at(L),
      negAny: { value: hog }, nNegAny: 0, vu: { value: 0.625 * q * L }, nAtV: 0, tu: { value: 0 }, combos: [forces],
      line: { group: 1, index: k, spans: 2, startNode: k, endNode: k + 1, lineName: 'V' }, supportHalf: { start: 0.15, end: 0.15 },
      env: xs.map((x) => ({ x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)), v: q * Math.abs(L / 2 - x) })),
      ends: { start: { kind: 'column', half: 0.15 }, end: { kind: 'column', half: 0.15 } },
      service: { dead: { k: 0, m: share * m(peak) }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, along: { dead, live: zeros, roof: zeros, x: xs }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
    } as BeamDemand & Serviceable, ctx, undefined, fmt);
  });

  it.each([[25, 0.55], [40, 0.6], [55, 0.65], [70, 0.65]])('%d kN/m, %d of it sustained: the bars laid out keep every section within the limit', (q, share) => {
    const rows = rowsOf(q, share), line = makeBeamLine(EC2_SET)(rows, ctx, undefined, fmt);
    expect(line.status).not.toBe('fail');
    line.spanAdopted!.forEach((a, k) => {
      const span = makeBeamRow(EC2_SET)(rows[k]!.demand, ctx, a, fmt);
      expect(span.wide, `span ${k}`).toEqual([]);
      expect(span.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack')!.ok).toBe(true);
    });
  });

  it('reads the moment of the section, so the two bars that reach a support are not given the moment of midspan', () => {
    const d = rowsOf(40, 0.6)[0]!.demand as BeamDemand & Serviceable;
    const at = sustainedAt(d, undefined)!;
    expect(at(0).bottom.ms).toBeCloseTo(0, 9);
    expect(at(L).top.ms).toBeCloseTo((0.6 * 40 * L * L) / 8, 9);
    expect(at(L).bottom.ms).toBe(0);
    expect(at(L / 2 + 0.01).bottom.ms).toBeGreaterThan(at(L).bottom.ms);
  });
});
