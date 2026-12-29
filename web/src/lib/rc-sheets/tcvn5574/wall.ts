import { wallCurtainLayout, wallStripDepth } from '../wall-curtain-layout';
import { boundaryBars, settleWall } from '../wall-proposal';
import { wallEndStrips, wallVerticalBars } from '../wall-member';
import { barArea, roundDown } from '../bars';
import { withCriterion } from '../criteria';
import type { Fmt } from '../format';
import { axialLimits, capacityAt, type RectSection } from '../nbr6118/biaxial';
import { stripCapacity } from '../nbr6118/section';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';
import { wallLabel, wallShearGoverning, WALL_BASE_FORMULA, type WallContext, type WallDemand, type WallRow } from '../wall-row';
import { check, isGenerous, ratioOf, type CheckLine, type ComboTable, type StepGroup, type WallAdopted } from '../types';
import { lapOf, muMin, tcvnMat, type TcvnMat } from './basis';
import { axisOf } from './column-design';
import { materialSteps } from './steps';

/** The sheets' criteria: horizontal steel of ACI 318-19 Table 11.6.1's order and walls of 10 cm or more. */
const RHO_H = 0.002, T_MIN = 0.1, S_MAX_H = 0.4;
/** ℓ0 of a wall held at its floors (8.1.2.4). */
const HELD = 0.8;

/** Bars cast upright stand 50 mm or more clear of each other (10.3.2). */
const pitchOf = (dia: number) => Math.max(0.05 + dia / 1000, 2 * dia / 1000);
const spaced = (a: WallAdopted): WallAdopted => (a.boundary && a.boundary.count > 0 ? { ...a, boundary: { ...a.boundary, pitch: pitchOf(a.boundary.diameter) } } : a);

const rhoOf = (m: { diameter: number; spacing: number }, curtains: number, t: number) => (m.spacing > 0 ? curtains * barArea(m.diameter) * 1e-4 / (m.spacing * t) : 0);
const ok1 = (v: number) => v <= 1 + 1e-6;

function atAxial(sec: RectSection, t: TcvnMat, theta: number, n: number, m: number): number {
  const lim = axialLimits(sec, t);
  if (!Number.isFinite(m)) return Infinity;
  if (n > lim.max) return n / Math.max(lim.max, 1e-9);
  if (n < lim.min) return n / Math.min(lim.min, -1e-9);
  if (m < 1e-6) return n >= 0 ? n / Math.max(lim.max, 1e-9) : n / Math.min(lim.min, -1e-9);
  const p = capacityAt(sec, t, theta, n), cap = p ? Math.abs(theta === 0 ? p.my : p.mx) : 0;
  return cap > 1e-9 ? m / cap : Infinity;
}

/**
 * The shear a panel of thickness t takes in its plane per metre (8.1.7), kN/m: 0.3·Rb·t on the concrete,
 * 0.5·Rs·(Asx + Asy) on the bars, and Nxy² ≤ (Nx,ult − Nx)·(Ny,ult − Ny) with each way's bars and the
 * vertical force `n` (kN/m, + compression). Steel in m²/m.
 */
export function panelShear(t: TcvnMat, thickness: number, ash: number, asv: number, n: number): number {
  const rs = t.rs * 1000;
  return Math.min(0.3 * t.rb * 1000 * thickness, 0.5 * rs * (ash + asv), Math.sqrt(ash * rs * Math.max(0, asv * rs + n)));
}

/** The horizontal bars that shear `v` (kN/m) asks beside vertical ones `asv`, m²/m; Infinity where no horizontal steel gives it. */
export function horizontalFor(t: TcvnMat, v: number, asv: number, n: number): number {
  const rs = t.rs * 1000, vertical = asv * rs + n;
  if (v <= 1e-9) return 0;
  return vertical > 1e-9 ? Math.max(v * v / (vertical * rs), 2 * v / rs - asv) : Infinity;
}

interface Eval { pm: number[]; out: number[]; outV: number[]; outH: number[]; shear: number[]; vr: number[]; eta: number; rhoL: number; rhoT: number; rhoTShear: number }

function evaluate(d: WallDemand, c: WallContext, t: TcvnMat, a: WallAdopted): Eval {
  const rhoL = rhoOf(a.vertical, a.curtains, d.thickness), rhoT = rhoOf(a.horizontal, a.curtains, d.thickness);
  const bars = { vertical: a.vertical, horizontal: a.horizontal, curtains: a.curtains, ...(a.boundary && a.boundary.count > 0 ? { boundary: a.boundary } : {}) };
  const inPlane: RectSection = { b: d.length, h: d.thickness, bars: wallVerticalBars(d.length, d.thickness, c.cover, bars) };
  const centres = wallCurtainLayout(d.thickness, c.cover, a);
  const strip: RectSection = { b: 1, h: d.thickness, bars: centres.vertical.map((y) => ({ x: 0, y, area: barArea(a.vertical.diameter) * 1e-4 / a.vertical.spacing })) };
  const mrH = stripCapacity({ b: 1, h: d.thickness, layers: [{ depth: wallStripDepth(d.thickness, centres.horizontal), area: barArea(a.horizontal.diameter) * 1e-4 / a.horizontal.spacing }] }, t, 0);
  let eta = 1;
  const outV = d.combos.map((k) => Math.max(...wallEndStrips(k.pu, k.mu, d.length).map((axial) => {
    const m = Math.abs(k.muV);
    const bent = axisOf({ b: 1, h: d.thickness, length: d.height, lu: d.height }, t, { pu: axial, mxTop: m, mxBot: m, myTop: 0, myBot: 0 }, strip.bars, 'x', HELD);
    if (axial > 0) eta = Math.max(eta, bent.eta);
    const total = axial > 0 ? bent.total : m;
    return Math.max(atAxial(strip, t, Math.PI / 2, axial, total), centres.vertical.length === 1 && centres.vertical[0] !== 0 ? atAxial(strip, t, -Math.PI / 2, axial, total) : 0);
  })));
  const outH = d.combos.map((k) => (Math.abs(k.muH) > 1e-6 ? ratioOf(k.muH, mrH) : 0));
  const vr = d.combos.map((k) => d.length * panelShear(t, d.thickness, rhoT * d.thickness, rhoL * d.thickness, k.pu / d.length));
  const rhoTShear = Math.max(0, ...d.combos.map((k) => horizontalFor(t, Math.abs(k.vu) / d.length, rhoL * d.thickness, k.pu / d.length) / d.thickness));
  return { pm: d.combos.map((k) => atAxial(inPlane, t, 0, k.pu, Math.abs(k.mu))), out: outV.map((v, i) => Math.max(v, outH[i]!)), outV, outH, shear: d.combos.map((k, i) => ratioOf(Math.abs(k.vu), vr[i]!)), vr, eta, rhoL, rhoT, rhoTShear };
}

export function wallRow(d: WallDemand, c: WallContext, adopted: WallAdopted | undefined, fmt: Fmt): WallRow {
  const t = tcvnMat(c.mat, true);
  const curtains: 1 | 2 = 2;
  const sMaxV = Math.min(2 * d.thickness, 0.4);
  const lambda = HELD * d.height / (d.thickness / Math.sqrt(12)), rhoV = 2 * muMin(lambda);
  const meshFor = (dia: number, rho: number, sMax: number) => ({ diameter: dia, spacing: roundDown(Math.max(0.075, Math.min(sMax, 0.3, curtains * barArea(dia) * 1e-4 / Math.max(rho * d.thickness, 1e-9)))) });
  const start: WallAdopted = { vertical: meshFor(c.barDia, rhoV, sMaxV), horizontal: meshFor(c.barDia, RHO_H, S_MAX_H), curtains };
  const crushed = d.combos.some((k) => Math.abs(k.vu) > 0.3 * t.rb * 1000 * d.thickness * d.length + 1e-6);
  const { a: proposed, e, iterations } = settleWall(d, c, start, (a) => evaluate(d, c, t, a), (x) => ({
    inPlane: !x.pm.every(ok1), vertical: !x.outV.every(ok1) || x.rhoL < rhoV - 1e-9 || (!crushed && !x.shear.every(ok1) && x.rhoL <= x.rhoT),
    horizontal: (!crushed && !x.shear.every(ok1)) || !x.outH.every(ok1) || x.rhoT < RHO_H - 1e-9,
  }), { boundary: boundaryBars(c.diameters), mesh: c.diameters, pitch: pitchOf });
  const ad = adopted ? spaced(adopted) : proposed, ev = adopted ? evaluate(d, c, t, ad) : e;
  const worst = (xs: number[]) => xs.reduce((w, x, i) => (x > xs[w]! ? i : w), 0);
  const ipm = worst(ev.pm), iout = worst(ev.out);
  const gov = wallShearGoverning(d.combos, ev.shear, ev.vr);
  const leastH = Math.max(RHO_H, ev.rhoTShear), pct = (x: number) => (Number.isFinite(x) ? `${fmt(x * 100, 3)} %` : '∞');

  const verifications: CheckLine[] = [
    ...((d.baseElements ?? 2) < 2 ? [check(WALL_MESH_CHECK, false, { clause: '', demand: String(d.baseElements ?? 0), capacity: '≥ 2' })] : []),
    ...(d.base && d.base.held < d.base.nodes ? [check('rcSheets.v.wallBase', false, { clause: '', demand: `${d.base.held} / ${d.base.nodes}`, capacity: `${d.base.nodes} / ${d.base.nodes}` })] : []),
    check('rcSheets.v.wallPM', ev.pm.every(ok1), { clause: '8.1.2', demand: d.combos[ipm]?.combo ?? '', ratio: Math.max(0, ...ev.pm) }),
    check('rcSheets.v.wallShear', ev.shear.every(ok1), { clause: '8.1.7', demand: `${fmt(gov.vu)} kN`, capacity: `${fmt(gov.capacity)} kN`, ratio: gov.ratio }),
    check('rcSheets.v.wallOut', ev.out.every(ok1), { clause: '8.1.2, 8.1.7', demand: d.combos[iout]?.combo ?? '', ratio: Math.max(0, ...ev.out) }),
    check('rcSheets.v.wallRhoL', ev.rhoL >= rhoV - 1e-9, { clause: '10.3.3', demand: pct(rhoV), capacity: pct(ev.rhoL), ratio: ratioOf(rhoV, ev.rhoL) }),
    check('rcSheets.v.wallRhoT', ev.rhoT >= leastH - 1e-9, { clause: `8.1.7; ${withCriterion('ACI 318-19 §11.6')}`, demand: pct(leastH), capacity: pct(ev.rhoT), ratio: ratioOf(leastH, ev.rhoT) }),
    check('rcSheets.v.wallSpacing', ad.vertical.spacing <= sMaxV + 1e-6 && ad.horizontal.spacing <= S_MAX_H + 1e-6, { clause: '10.3.3', capacity: `V ≤ ${fmt(sMaxV * 100, 0)} · H ≤ ${fmt(S_MAX_H * 100, 0)} cm` }),
    check('rcSheets.v.wallThickness', d.thickness >= T_MIN - 1e-6, { clause: withCriterion(), demand: `${fmt(d.thickness * 100, 0)} cm`, capacity: `≥ ${fmt(T_MIN * 100, 0)} cm` }),
  ];
  const allOk = verifications.every((v) => v.ok), generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['N', 'M', 'Q', 'Mv', 'Mh'],
    rows: d.combos.map((k, i) => {
      const ratio = Math.max(ev.pm[i] ?? 0, ev.shear[i] ?? 0, ev.out[i] ?? 0);
      return { combo: k.combo, values: [fmt(k.pu, 1), fmt(k.mu, 1), fmt(k.vu, 1), fmt(k.muV, 1), fmt(k.muH, 1)], ratio, ok: ok1(ratio), state: { n: k.pu, mx: 0, my: Math.abs(k.mu), ratio: ev.pm[i] ?? 0 } };
    }),
  };
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.wallGeometry', formula: 'ℓw × hw × t', value: `${fmt(d.length)} × ${fmt(d.height)} m × ${fmt(d.thickness * 100, 0)} cm` },
        ...materialSteps(t, fmt, true),
        { label: 'rcSheets.s.wallBase', formula: WALL_BASE_FORMULA, value: '' },
        { label: 'rcSheets.s.vu', formula: 'Q', value: `${fmt(gov.vu)} kN (${gov.combo})` },
        { label: 'rcSheets.tcvn5574.s.wallScope', value: '' },
      ],
    },
    {
      title: 'rcSheets.g.wallShear',
      steps: [
        { label: 'rcSheets.nbr6118.v.vrd2', formula: '0.3·Rb·t·ℓ (8.1.7)', value: `${fmt(0.3 * t.rb * 1000 * d.thickness * d.length)} kN`, ok: !crushed },
        { label: 'rcSheets.s.wallRhoTReq', formula: '(Q/ℓ)² ≤ Rs·Asx·(Rs·Asy + N/ℓ); Q/ℓ ≤ 0.5·Rs·(Asx + Asy)', value: pct(ev.rhoTShear) },
        { label: 'rcSheets.s.wallMin', formula: 'μv,min = 2·(0.1 … 0.25 %) (10.3.3) · μh,min', value: `${pct(rhoV)} · ${pct(RHO_H)}` },
        { label: 'rcSheets.s.wallVn', formula: 'Qult', value: `${fmt(gov.capacity)} kN`, ok: ev.shear.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.wallFlexure',
      steps: [
        { label: 'rcSheets.nbr6118.s.method', formula: `εb2 = ${fmt(t.ecu * 1000, 1)} ‰; C = ∫σb dA, σb = Rb·εb/1.5 ‰ ≤ Rb (6.1.4); −Rs ≤ σs = Es·εs ≤ Rsc (8.1.2)`, value: '' },
        { label: 'rcSheets.s.wallBoundary', formula: 'As (N, M)', value: ad.boundary && ad.boundary.count > 0 ? `${ad.boundary.count} Ø${ad.boundary.diameter}` : '—' },
        { label: 'rcSheets.s.wallPM', formula: 'Mult(N) ≥ M', value: `${fmt(Math.max(0, ...ev.pm), 3)} (${d.combos[ipm]?.combo ?? ''})`, ok: ev.pm.every(ok1) },
        { label: 'rcSheets.tcvn5574.s.eta', formula: 'η = 1/(1 − N/Ncr), ℓ0 = 0.8·hw; e0 ≥ max(hw/600; t/30; 10 mm)', value: Number.isFinite(ev.eta) ? `η = ${fmt(ev.eta, 3)}` : 'N ≥ Ncr', ok: Number.isFinite(ev.eta) },
        { label: 'rcSheets.s.wallOut', formula: 'η·Mv, Mh ≤ Mult (b = 1 m)', value: fmt(Math.max(0, ...ev.out), 3), ok: ev.out.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [
        { label: 'rcSheets.s.adopted', formula: wallLabel(ad), value: '' },
        adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'μmin → As → (N, M), Q, (Mv, Mh)', value: String(iterations) },
      ],
    },
  ];
  const lap = (dia: number) => lapOf(t, dia, true, 1);
  return {
    family: 'wall', key: d.key, mat: c.mat, name: d.name, level: d.level, length: d.length, height: d.height, thickness: d.thickness, demand: d,
    req: { rhoL: rhoV, rhoT: leastH, sMaxV, sMaxH: S_MAX_H, curtains, boundary: proposed.boundary ? `${proposed.boundary.count} Ø${proposed.boundary.diameter}` : '—' },
    proposed, adopted: ad, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, verifications, combos,
    utilization: Math.max(0, ...ev.pm, ...ev.shear, ...ev.out),
    cover: c.cover, hLap: lap(ad.horizontal.diameter),
    vLaps: [...new Set([ad.vertical.diameter, ...(ad.boundary ? [ad.boundary.diameter] : [])])].map((dia) => ({ dia, lap: lap(dia) })),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...(c.tieDiameters ? { tieDiameters: c.tieDiameters } : {}),
    ...(c.minTieSpacing !== undefined ? { minTieSpacing: c.minTieSpacing } : {}),
  };
}
