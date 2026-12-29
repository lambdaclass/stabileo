import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { WallDemand } from '../../wall-row';
import type { SlabDemand } from '../../slab-row';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import { SHEET_CODES, sheetCodeOfOption } from '../../types';
import { concreteClasses, concreteModulus } from '../../concrete-classes';
import { alpha0t, etaC, fbdOf, lapOf, lbOf, md0Of, nbrMat, vc0Of, vrd2Of } from '../basis';
import { designFlexure, strainAt, stripCapacity } from '../section';
import { minArea, w0Of } from '../beam-flexure';
import { shearState, torsionState } from '../beam-shear';
import { axis, gammaN, tieDiaFor, tieMaxOf } from '../column-design';
import { keOf, kOf, wpOf } from '../punching';
import { nbr6118Rules } from '..';
import { NBR6118_LINE } from '../line';

const f = makeFmt('.');
const C25 = nbrMat({ fc: 25, fy: 500 });
const env = (x: number, pos: number, neg: number, n = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: n, nNeg: n });
const beamCtx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 6.3, diameters: [8, 10, 12.5, 16, 20, 25], torsion: 'equilibrium' as const };

describe('NBR 6118 materials (8.2, 8.3, 12.3)', () => {
  it('C25 / CA-50: fcd = 25/1.4, fct,m = 0.3·fck^⅔, fctd = 0.7·fct,m/1.4, fyd = 500/1.15, Ecs = αi·5600·√fck', () => {
    expect(C25.fcd).toBeCloseTo(17.857, 3);
    expect(C25.fctm).toBeCloseTo(0.3 * 25 ** (2 / 3), 9);
    expect(C25.fctd).toBeCloseTo(0.7 * 0.3 * 25 ** (2 / 3) / 1.4, 9);
    expect(C25.fyd).toBeCloseTo(434.78, 2);
    expect(C25.ecs).toBeCloseTo((0.8 + 0.2 * 25 / 80) * 5600 * 5, 6);
    expect(concreteModulus('nbr6118-2023', 25)).toBe(Math.round(C25.ecs));
  });

  it('past C50: fct,m = 2.12·ln(1 + 0.11·fck) (8.2.5) and εc2 = 2 ‰ + 0.085 ‰·(fck − 50)^0.53, the pivot of domain 5 (8.2.10.1)', () => {
    const c70 = nbrMat({ fc: 70, fy: 500 });
    expect(c70.fctm).toBeCloseTo(2.12 * Math.log(1 + 0.11 * 70), 12);
    expect(c70.ec2).toBeCloseTo((2 + 0.085 * 20 ** 0.53) / 1000, 12);
    expect(C25.ec2).toBe(0.002);
    expect(strainAt(c70, 0.1, 1e6, 0.5)).toBeCloseTo(c70.ec2, 6);
    expect(strainAt(c70, (1 - c70.ec2 / c70.ecu) * 0.5, 0.9, 0.5)).toBeCloseTo(c70.ec2, 12);
  });

  it('ηc of 8.2.10.1 (2023): 1 up to C40, (40/fck)^⅓ past it', () => {
    expect(etaC(40)).toBe(1);
    expect(etaC(50)).toBeCloseTo((40 / 50) ** (1 / 3), 12);
    expect(nbrMat({ fc: 50, fy: 500 }).sigmaC).toBeCloseTo(0.85 * (40 / 50) ** (1 / 3) * 50 / 1.4, 9);
    expect(nbrMat({ fc: 70, fy: 500 }).ecu).toBeCloseTo((2.6 + 35 * 0.2 ** 4) / 1000, 12);
  });
});

describe('flexure (17.2.2, 17.3.5.2.1)', () => {
  it('reproduces Tabela 17.3 within 0.003 % from Md,mín = 0.8·W0·fctk,sup (CA-50, d/h = 0.8)', () => {
    const table: Array<[number, number]> = [[20, 0.15], [25, 0.15], [30, 0.15], [35, 0.164], [40, 0.179], [45, 0.194], [50, 0.208]];
    for (const [fck, pct] of table) {
      const rho = minArea(nbrMat({ fc: fck, fy: 500 }), 0.2, 0.5, 0.4) / (0.2 * 0.5 * 1e4) * 100;
      expect(Math.abs(rho - pct), `C${fck}`).toBeLessThanOrEqual(0.003 + 1e-9);
    }
  });

  it('keeps Md,mín\'s steel per material and section: a second call returns it, another concrete or steel its own', () => {
    const t = nbrMat({ fc: 45, fy: 500 });
    const fresh = Math.max(designFlexure({ b: 0.25, h: 0.6 }, t, md0Of(t, 0.25, 0.6), 0, 0.55, 0.05).as, 0.0015 * 0.25 * 0.6 * 1e4);
    expect(minArea(t, 0.25, 0.6, 0.55)).toBe(fresh);
    expect(minArea(t, 0.25, 0.6, 0.55)).toBe(fresh);
    expect(minArea(nbrMat({ fc: 50, fy: 500 }), 0.25, 0.6, 0.55)).toBeGreaterThan(fresh);
    expect(minArea(nbrMat({ fc: 45, fy: 600 }), 0.25, 0.6, 0.55)).toBeLessThan(fresh);
  });

  it('a T\'s W0 at the fibre in tension: a sagging T asks more than its web alone, a hogging one more still', () => {
    const flange = { bf: 1.0, hf: 0.1 };
    expect(w0Of(0.2, 0.5, undefined, 'pos')).toBeCloseTo(0.2 * 0.25 / 6, 12);
    expect(w0Of(0.2, 0.5, flange, 'pos')).toBeGreaterThan(0.2 * 0.25 / 6);
    expect(w0Of(0.2, 0.5, flange, 'neg')).toBeGreaterThan(w0Of(0.2, 0.5, flange, 'pos'));
    const t = nbrMat({ fc: 40, fy: 500 });
    expect(minArea(t, 0.2, 0.5, 0.45, flange, 'neg')).toBeGreaterThan(minArea(t, 0.2, 0.5, 0.45));
  });

  it('Md,mín = 0.8·W0·fctk,sup with W0 = b·h²/6', () => {
    expect(md0Of(C25, 0.2, 0.5)).toBeCloseTo(0.8 * (0.2 * 0.25 / 6) * 1.3 * C25.fctm * 1000, 9);
  });

  it('a singly reinforced section: the block σcd over 0.8·x', () => {
    const as = 6e-4, T = C25.fyd * as * 1000, x = T / (C25.sigmaC * 1000 * 0.2 * 0.8);
    expect(stripCapacity({ b: 0.2, h: 0.5, layers: [{ depth: 0.45, area: as }] }, C25)).toBeCloseTo(T * (0.45 - 0.4 * x), 2);
  });

  it('compression steel past x/d = 0.45 (14.6.4.3)', () => {
    const r = designFlexure({ b: 0.2, h: 0.5 }, C25, 200, 0, 0.45, 0.05);
    expect(r.asComp).toBeGreaterThan(0);
    expect(r.c).toBeLessThanOrEqual(0.45 * 0.45 + 1e-6);
  });
});

describe('shear and torsion (17.4, 17.5)', () => {
  it('model I: Vc0 = 0.6·fctd·bw·d, VRd2 = 0.27·(1 − fck/250)·fcd·bw·d, Asw/s = (VSd − Vc)/(0.9·d·fywd)', () => {
    const s = shearState(C25, 0.2, 0.45, 150, 0);
    expect(s.vc).toBeCloseTo(0.6 * C25.fctd * 0.2 * 0.45 * 1000, 6);
    expect(s.vrd2).toBeCloseTo(0.27 * 0.9 * C25.fcd * 0.2 * 0.45 * 1000, 6);
    expect(s.swReq).toBeCloseTo((150 - s.vc) / (0.9 * 0.45 * 434.78 * 1000) * 1e4, 2);
    expect(s.swMin).toBeCloseTo(0.2 * C25.fctm / 500 * 0.2 * 1e4, 6);
    expect(vc0Of(C25, 0.2, 0.45, -10)).toBe(0);
    expect(vrd2Of(C25, 0.2, 0.45)).toBeCloseTo(s.vrd2, 9);
  });

  it('stirrup spacing of 18.3.3.2: 0.6·d ≤ 300 mm up to 0.67·VRd2, 0.3·d ≤ 200 mm past it', () => {
    expect(shearState(C25, 0.2, 0.45, 50, 0).sMax).toBeCloseTo(0.27, 9);
    expect(shearState(C25, 0.2, 0.45, 300, 0).sMax).toBeCloseTo(0.135, 9);
  });

  it('torsion on the equivalent hollow section: A90/s = TSd/(2·Ae·fywd), Asℓ = TSd·ue/(2·Ae·fywd)', () => {
    const sh = shearState(C25, 0.25, 0.45, 80, 0);
    const t = torsionState(C25, beamCtx, 0.25, 0.5, sh, 15, 'equilibrium', 6.3, 12.5);
    expect(t.he).toBeCloseTo(Math.min(0.125 / 1.5, 0.25 - 2 * (0.025 + 0.0063 + 0.00625)), 6);
    expect(t.aoS).toBeCloseTo(15 / (2 * t.ae * 434.78 * 1000) * 1e4, 3);
    expect(t.trd2).toBeCloseTo(0.5 * 0.9 * C25.fcd * t.ae * t.he * 1000, 6);
    expect(t.interaction).toBeCloseTo(80 / sh.vrd2 + 15 / t.trd2, 9);
    expect(torsionState(C25, beamCtx, 0.25, 0.5, sh, 15, 'compatibility').design).toBe(false);
  });

  it('17.5.1.4.1: where A/u < 2·c1, Ae and ue run on the axes of the corner bars', () => {
    const sh = shearState(C25, 0.14, 0.2, 10, 0);
    const t = torsionState(C25, beamCtx, 0.14, 0.2, sh, 2, 'equilibrium', 6.3, 12.5);
    const c1 = 0.025 + 0.0063 + 0.00625, au = 0.14 * 0.2 / (2 * 0.34);
    expect(au).toBeLessThan(2 * c1);
    expect(t.he).toBeCloseTo(au, 9);
    expect(t.ae).toBeCloseTo((0.14 - 2 * c1) * (0.2 - 2 * c1), 9);
    expect(t.ue).toBeCloseTo(2 * (0.14 - 2 * c1 + 0.2 - 2 * c1), 9);
  });
});

describe('anchorage and laps (9.3, 9.4, 9.5)', () => {
  it('ℓb = (Ø/4)·(fyd/fbd) ≥ 25·Ø: 38·Ø for CA-50 in C25 in good bond', () => {
    expect(fbdOf(C25, 16)).toBeCloseTo(2.25 * C25.fctd, 9);
    expect(lbOf(C25, 16) / 0.016).toBeCloseTo(37.7, 1);
    expect(lbOf(C25, 16, false)).toBeCloseTo(lbOf(C25, 16) / 0.7, 9);
  });

  it('laps: α0t·ℓb in tension, ℓb in compression, never under 15·Ø and 200 mm', () => {
    expect(alpha0t(0.2)).toBe(1.2);
    expect(alpha0t(1)).toBe(2);
    expect(lapOf(C25, 16, true, true, 0.5)).toBeCloseTo(1.8 * lbOf(C25, 16), 9);
    expect(lapOf(C25, 8, false)).toBeCloseTo(Math.max(lbOf(C25, 8), 0.2), 9);
  });
});

describe('columns (15.8, 17.3.5.3, 18.4)', () => {
  it('ℓe = min(ℓ0 + h; ℓ), λ1 = (25 + 12.5·e1/h)/αb within 35 … 90, approximate curvature past it', () => {
    const d: ColumnDemand = { key: 'c', name: 'C', b: 0.2, h: 0.3, length: 3.2, lu: 2.8, psiTop: 1, psiBot: 1, cases: [] };
    const r = axis(d, C25, { combo: 'U', pu: 600, mxTop: 20, mxBot: -10, myTop: 0, myBot: 0 }, 'y');
    expect(r.le).toBeCloseTo(Math.min(2.8 + 0.2, 3.2), 9);
    expect(r.lambda).toBeCloseTo(3 / (0.2 / Math.sqrt(12)), 6);
    expect(r.alphaB).toBe(1);
    expect(r.lambda1).toBeCloseTo(Math.max(35, 25 + 12.5 * (0.015 + 0.03 * 0.2) / 0.2), 9);
    expect(r.slender).toBe(true);
    const nu = 600 / (0.06 * C25.fcd * 1000);
    const curv = Math.min(0.005 / (0.2 * (nu + 0.5)), 0.005 / 0.2);
    expect(r.total).toBeCloseTo(600 * 0.021 + 600 * 9 / 10 * curv, 6);
  });

  it('γn = 1.95 − 0.05·b under 19 cm (13.2.3)', () => {
    expect(gammaN(0.2, 0.4)).toBe(1);
    expect(gammaN(0.15, 0.4)).toBeCloseTo(1.2, 9);
  });

  it('ties of 18.4.3: Øt ≥ max(5 mm; Øℓ/4); s ≤ min(200 mm; b; 12·Øℓ)', () => {
    expect(tieDiaFor(16)).toBe(5);
    expect(tieDiaFor(25)).toBe(6.3);
    expect(tieMaxOf(12.5, 0.2, 500)).toBeCloseTo(0.15, 9);
    expect(tieMaxOf(20, 0.3, 500)).toBeCloseTo(0.2, 9);
  });

  it('proposes a column that verifies with As between max(0.15·NSd/fyd; 0.4 %) and 4 %', () => {
    const d: ColumnDemand = { key: 'column:1:0', name: 'P1', b: 0.3, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
      { combo: 'U', pu: 1500, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 },
    ] };
    const r = nbr6118Rules.columnRow(d, { mat: { fc: 30, fy: 500 }, cover: 0.03, tieDia: 6.3, diameters: [10, 12.5, 16, 20, 25] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.checks.area).toBeGreaterThanOrEqual(Math.max(0.004 * 0.12, 0.15 * 1500 / (500 / 1.15 * 1000)) * 1e4 - 1e-6);
  });

  it('17.3.5.3.2 counts the splice: 5 % of bars passes on a column of its own and fails lapped with the one below', () => {
    const d: ColumnDemand = { key: 'column:1:0', name: 'P1', b: 0.3, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
      { combo: 'U', pu: 500, mxTop: 20, mxBot: -10, myTop: 5, myBot: -5, vx: 10, vy: 5 },
    ] };
    const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, tieDia: 8, diameters: [10, 12.5, 16, 20, 25] };
    const cage = { corner: 25, nx: 2, dx: 25, ny: 2, dy: 25, tieDia: 8, tieSpacing: 0.15 };
    const rho = (r: ReturnType<typeof nbr6118Rules.columnRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.rhoMax')!;
    expect(nbr6118Rules.columnRow(d, ctx, cage, f).checks.area / (0.12 * 1e4)).toBeGreaterThan(0.04);
    expect(rho(nbr6118Rules.columnRow(d, ctx, cage, f)).ok).toBe(true);
    expect(rho(nbr6118Rules.columnRow(d, ctx, cage, f, { fromBelow: true, belowDia: 25 })).ok).toBe(false);
  });
});

describe('beam, slab, wall and punching rows', () => {
  const L = 6;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 120 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 80 * Math.abs(1 - 2 * x / L) }; });
  const d: BeamDemand = {
    key: 'beam:1:0', name: 'V1', length: L, b: 0.2, h: 0.5,
    start: env(0, 0, 0), span: env(3, 120, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 120, mEnd: 0, mPos: 120, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 80, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' },
  };

  it('a beam proposed with x/d ≤ 0.45 that verifies, and its line covering the envelope with ℓb', () => {
    const r = nbr6118Rules.beamRow(d, beamCtx, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!.phiMn).toBeGreaterThanOrEqual(120);
    const line = nbr6118Rules.beamLine([r], beamCtx, undefined, f);
    expect(line.utilization).toBeLessThanOrEqual(1 + 1e-6);
  });

  it('a beam under torsion gets stirrups and longitudinal bars, within VSd/VRd2 + TSd/TRd2 ≤ 1', () => {
    const r = nbr6118Rules.beamRow({ ...d, b: 0.25, tu: { value: 12 }, combos: d.combos.map((k) => ({ ...k, t: 12 })) }, beamCtx, undefined, f);
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.req.al).toBeGreaterThan(0);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });

  it('a two-way slab gets the least steel of 19.3.3.2 and bars at most min(2·h; 200 mm) apart', () => {
    const s: SlabDemand = { key: 'slab:1', name: 'L1', lx: 4, ly: 5, h: 0.12, m: { bottomX: { value: 10 }, bottomY: { value: 5 }, topX: { value: 0 }, topY: { value: 0 } }, q: { x: { value: 20 }, y: { value: 15 } } };
    const r = nbr6118Rules.slabRow(s, { mat: { fc: 25, fy: 500 }, cover: 0.025, diameters: [6.3, 8, 10] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.faces.bottomX.sMax).toBeCloseTo(0.2, 9);
  });

  it('a wall meets the minimums of NBR 16055 and carries the base NSd–MSd', () => {
    const w: WallDemand = { key: 'wall:1', name: 'P1', length: 3, height: 3, thickness: 0.15, combos: [{ combo: 'U', pu: 900, mu: 600, vu: 150, muV: 3, muH: 2 }] };
    const r = nbr6118Rules.wallRow(w, { mat: { fc: 25, fy: 500 }, cover: 0.025, barDia: 8, diameters: [8, 10, 12.5] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.req.rhoL).toBeCloseTo(0.0009, 9);
  });

  it('punching of an interior column: Tabela 19.2, Wp and ke, and the ρ τRd1 asks', () => {
    expect(kOf(1)).toBeCloseTo(0.6, 9);
    expect(kOf(1.5)).toBeCloseTo(0.65, 9);
    expect(wpOf(0.4, 0.4, 0.15)).toBeCloseTo(0.08 + 0.16 + 4 * 0.4 * 0.15 + 16 * 0.0225 + 2 * Math.PI * 0.15 * 0.4, 9);
    expect(keOf(0.25)).toBeCloseTo(1 + Math.sqrt(20 / 25), 9);
    expect(keOf(0.15)).toBe(2);
    const grid = { 1: [0, 0], 2: [3, 0], 3: [6, 0], 4: [0, 3], 5: [3, 3], 6: [6, 3], 7: [0, 6], 8: [3, 6], 9: [6, 6] } as const;
    const pt = (n: keyof typeof grid) => ({ x: grid[n][0], y: grid[n][1], z: 3 });
    const shell = (id: number, nodes: Array<keyof typeof grid>) => ({ elementId: id, nodeIds: nodes, points: nodes.map(pt) });
    const demand: PunchingDemand = {
      key: 'punch:5', name: 'N5', thickness: 0.2,
      adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
      joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
        forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 700, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    };
    const r = nbr6118Rules.punchingRow(demand, { fc: 25, fy: 500, cover: 0.025, topBarDia: 10 }, f);
    const dd = 0.2 - 0.025 - 0.01, u = 1.6 + 4 * Math.PI * dd;
    const tau = 300 / (u * dd * 1000);
    expect(r.status).not.toBe('fail');
    const rho = (tau / (0.13 * keOf(dd))) ** 3 / (100 * 25);
    expect(r.verifications.find((v) => v.label === 'rcSheets.nbr6118.v.punchingRho')?.demand).toBe(`ρ ≥ ${f(rho * 100, 3)} %`);
  });
});

describe('registry', () => {
  it('the line cites 17.3.5.2.1 on its minimum-steel check and 17.2.2 with 18.3.2.3 on the envelope', () => {
    expect(NBR6118_LINE.text.clause.minimum).toContain('17.3.5.2.1');
    expect(NBR6118_LINE.text.clause.envelope).toBe('17.2.2, 18.3.2.3');
  });

  it('ABNT NBR 6118:2023 resolves to its own rules for Brazil, its classes C20 … C90', () => {
    expect(rulesFor('nbr6118-2023').columnRow).toBe(nbr6118Rules.columnRow);
    expect(SHEET_CODES['nbr6118-2023']).toMatchObject({ name: 'ABNT NBR 6118:2023', country: 'BR', maturity: 'provisional' });
    expect(sheetCodeOfOption('nbr6118-2023')).toBe('nbr6118-2023');
    expect(concreteClasses('nbr6118-2023').map((k) => k.name)).toEqual(['C20', 'C25', 'C30', 'C35', 'C40', 'C45', 'C50', 'C60', 'C70', 'C80', 'C90']);
  });
});
