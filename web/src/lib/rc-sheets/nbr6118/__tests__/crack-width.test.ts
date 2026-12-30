import { describe, expect, it } from 'vitest';
import { barArea, faceBars, faceLayout, groupsArea } from '../../bars';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { Serviceable, ServiceSpan } from '../../deflection';
import { makeFmt } from '../../format';
import type { BarGroup } from '../../types';
import { nbrMat } from '../basis';
import { beamRow } from '../beam';
import { crackLimit, crackOf, eta1Of, frequentMoments, psi1Of, widthAt } from '../crack-width';
import { beamLine } from '../line';

const fmt = makeFmt('.');
const mat = (fc: number, fy = 500) => nbrMat({ fc, fy });

describe('the two expressions of 17.3.3.2', () => {
  it('give the widths of the worked examples of P. S. Bastos (UNESP Bauru, Vigas de Concreto Armado, 17.1 and 19.9)', () => {
    const c40 = { fctm: 3.51, fyk: 500 }, c30 = { fctm: 2.9, fyk: 500 };
    expect(widthAt(25, 251.8, 0.07264, c40)).toBeCloseTo(0.11, 2);
    expect(widthAt(25, 224.3, 0.07264, c40)).toBeCloseTo(0.10, 2);
    expect(widthAt(12.5, 282.7, 0.024983, c30)).toBeCloseTo(0.12, 2);
    expect(widthAt(12.5, 262.9, 0.024983, c30)).toBeCloseTo(0.11, 2);
    expect(widthAt(12.5, 282.7, 1e-6, c30)).toBeCloseTo(0.175, 3);
  });

  it('take the bond, the occupancy and the limit of the tables', () => {
    expect([250, 500, 600].map(eta1Of)).toEqual([1, 2.25, 1]);
    expect([0, 0.3, 0.4, 0.6, 0.8].map(psi1Of)).toEqual([0.4, 0.4, 0.6, 0.7, 1]);
    expect([0.025, 0.04, 0.05].map(crackLimit)).toEqual([0.3, 0.3, 0.2]);
  });
});

describe('the crack of a face', () => {
  const four: BarGroup[] = [{ count: 4, dia: 16 }];

  it('balances the moment: the bars and the triangle of concrete carry it in state II', () => {
    for (const groups of [four, [{ count: 4, dia: 20 }, { count: 4, dia: 20 }]] as BarGroup[][]) {
      const b = 0.25, h = 0.6, ms = 90, r = crackOf(groups, b, h, 0.03, 8, ms, mat(25));
      const bars = faceBars(groups, b, 0.03, 8), low = Math.min(...bars.map((p) => p.depth)), k = r.sigma / (h - low - r.x);
      const steel = bars.reduce((s, p) => { const F = barArea(p.dia) * 1e-4 * k * (h - p.depth - r.x) * 1000; return { F: s.F + F, M: s.M + F * (h - p.depth - r.x) }; }, { F: 0, M: 0 });
      const concrete = (k / 15) * r.x * r.x * b * 1000 / 2;
      expect(concrete).toBeCloseTo(steel.F, 6);
      expect(steel.M + (concrete * 2 * r.x) / 3).toBeCloseTo(ms, 6);
    }
  });

  it('shares the concrete out among the bars, never past 7.5 diameters nor past the section', () => {
    const r = crackOf(four, 0.25, 0.6, 0.03, 8, 90, mat(25));
    expect(r.acr).toBeLessThanOrEqual((15 * 0.016) ** 2);
    expect(2 * crackOf([{ count: 2, dia: 16 }], 0.2, 0.6, 0.03, 8, 90, mat(25)).acr).toBeCloseTo(0.2 * (0.046 + 0.12), 9);
    expect(crackOf([{ count: 2, dia: 10 }], 1, 0.6, 0.03, 8, 20, mat(25)).acr).toBeCloseTo((0.043 + 0.075) * (0.043 + 0.075), 9);
  });

  it('grows with the moment, and does not exist below the cracking moment', () => {
    let last = 0;
    for (let ms = 10; ms <= 200; ms += 10) { const { wk } = crackOf(four, 0.25, 0.6, 0.03, 8, ms, mat(25)); expect(wk).toBeGreaterThan(last); last = wk; }
    const mr = (1.5 * mat(25).fctkInf * 1000 * 0.25 * 0.6 ** 2) / 6;
    expect(crackOf(four, 0.25, 0.6, 0.03, 8, 20, mat(25), mr - 0.01)).toMatchObject({ uncracked: true, wk: 0 });
    expect(crackOf(four, 0.25, 0.6, 0.03, 8, 20, mat(25), mr + 0.01).wk).toBeGreaterThan(0);
  });
});

const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const combo = (pos: number, neg: number, v: number): BeamComboForces => ({ combo: 'U', mStart: 0, mSpan: pos, mEnd: 0, mPos: pos, mNeg: neg, nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t: 0 });
const ctx = (cover = 0.03) => ({ mat: { fc: 30, fy: 500 }, cover, stirrupDia: 6.3, diameters: [10, 12.5, 16, 20, 25], torsion: 'equilibrium' as const });
const span = (dead: number, live: number, more: Partial<ServiceSpan> = {}): ServiceSpan => ({ dead: { k: 0, m: dead }, live: { k: 0, m: live }, roof: { k: 0, m: 0 }, names: { dead: 'G', live: 'Q', roof: 'Lr' }, ...more });
const beam = (b: number, h: number, mu: number, service?: ServiceSpan): BeamDemand & Serviceable => ({
  key: 'b', name: 'V1', length: 6, b, h, start: sec(0, 0, 0), span: sec(3, mu, 0), end: sec(6, 0, 0), negAny: { value: 0 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 0 }, combos: [combo(mu, 0, 60)], ...(service && { service }),
});

describe('the frequent combination', () => {
  it('is G + ψ1·Q, with the ψ1 of the ψ2 the project gives', () => {
    const at = (s: ServiceSpan, sustained?: number) => frequentMoments(beam(0.25, 0.6, 200, s), { ...ctx(), ...(sustained !== undefined && { deflection: { sustained } }) } as never).whole.bottom;
    expect(at(span(80, 50))).toBeCloseTo(80 + 0.4 * 50, 9);
    expect(at(span(80, 50), 0.4)).toBeCloseTo(80 + 0.6 * 50, 9);
    expect(at(span(80, 50, { psiCombo: 0.6 }))).toBeCloseTo(80 + 0.7 * 50, 9);
  });

  it('is read the same from states already combined', () => {
    const states = { sustained: { k: 0, m: 80 + 0.3 * 50 }, total: { k: 0, m: 130 } };
    expect(frequentMoments(beam(0.25, 0.6, 200, span(80, 0, { states })), ctx()).whole.bottom).toBeCloseTo(80 + 0.4 * 50, 9);
  });

  it('is not known without service results, and the sheet says so', () => {
    const r = beamRow(beam(0.25, 0.6, 120), ctx(), undefined, fmt);
    expect(r.verifications.some((v) => v.label === 'rcSheets.ec2.v.crack')).toBe(false);
    expect(r.steps.flatMap((g) => g.steps).some((s) => s.label === 'rcSheets.nbr6118.s.crackOut')).toBe(true);
    expect(r.status).not.toBe('fail');
  });
});

describe('the beams the sheets propose', () => {
  it('keep their cracks within the limit, whatever the cover', () => {
    let checked = 0, raised = 0;
    for (const [b, h] of [[0.2, 0.5], [0.25, 0.6], [0.4, 0.8]] as const) for (const cover of [0.025, 0.04, 0.05]) for (const mu of [0.05, 0.1, 0.16]) for (const share of [0.45, 0.68]) {
      const m = mu * b * (0.9 * h) ** 2 * 21430, r = beamRow(beam(b, h, m, span(share * m, 0)), ctx(cover), undefined, fmt), name = `${b}×${h} c ${cover} μ ${mu} ${share}`;
      const line = r.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack')!;
      expect(line.ok, name).toBe(true);
      expect(r.status, name).not.toBe('fail');
      expect(r.wide, name).toEqual([]);
      expect(faceLayout(r.adopted.bottom, b, cover, r.adopted.stirrups.dia).fits, name).toBe(true);
      if (groupsArea(r.adopted.bottom) > 1.15 * r.req.bottom + barArea(20)) raised++;
      checked++;
    }
    expect(checked).toBe(54);
    expect(raised).toBeLessThan(15);
  });

  it('two thick bars that carry the moment and crack too wide fail, and say where', () => {
    const d = beam(0.4, 0.6, 180, span(125, 0));
    const r = beamRow(d, ctx(0.05), { bottom: [{ count: 2, dia: 25 }], top: [{ count: 2, dia: 10 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } }, fmt);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toContain('rcSheets.ec2.v.crack');
    expect(r.wide).toEqual([{ face: 'bottom', x: 3 }]);
  });
});

describe('a continuous beam whose bars are cut off', () => {
  const L = 6.5, xs = Array.from({ length: 27 }, (_, i) => (i * L) / 26);
  it.each([[25, 0.55], [40, 0.68], [55, 0.68]])('%d kN/m, %d of it permanent: every section stays within the limit', (q, share) => {
    const c = ctx(0.035), rows = [0, 1].map((k) => {
      const hog = (q * L * L) / 8, m = (x: number) => (q * x * (L - x)) / 2 - hog * (k ? 1 - x / L : x / L);
      const at = (x: number) => sec(x, Math.max(0, m(x)), Math.max(0, -m(x))), peak = xs.reduce((w, x) => (m(x) > m(w) ? x : w)), zeros = xs.map(() => 0);
      return beamRow({
        key: `beam:1:${k}`, name: `V${k + 1}`, length: L, b: 0.3, h: 0.6, start: at(0), span: at(peak), end: at(L), negAny: { value: hog, source: { combo: 'U', x: k ? 0 : L } }, nNegAny: 0, vu: { value: 0.625 * q * L }, nAtV: 0, tu: { value: 0 },
        combos: [{ ...combo(m(peak), hog, 0.625 * q * L), mStart: m(0), mEnd: m(L), stations: xs.map((x) => ({ x, m: m(x), n: 0, v: q * Math.abs(L / 2 - x), t: 0 })) } as BeamComboForces],
        line: { group: 1, index: k, spans: 2, startNode: k, endNode: k + 1, lineName: 'V' }, supportHalf: { start: 0.25, end: 0.25 }, ends: { start: { kind: 'column', half: 0.25 }, end: { kind: 'column', half: 0.25 } },
        env: xs.map((x) => ({ x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)), v: q * Math.abs(L / 2 - x) })),
        service: span(share * m(peak), 0, { along: { dead: xs.map((x) => share * m(x)), live: zeros, roof: zeros, x: xs } }),
      } as BeamDemand & Serviceable, c, undefined, fmt);
    });
    const line = beamLine(rows, c, undefined, fmt);
    expect(line.status).not.toBe('fail');
    line.spanAdopted!.forEach((a, k) => {
      const r = beamRow(rows[k]!.demand, c, a, fmt), check = r.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack')!;
      expect(r.wide, `span ${k}`).toEqual([]);
      expect(check.ok && check.ratio! > 0, `span ${k}`).toBe(true);
    });
  });
});
