import { grownWallMesh, wallCurtainLayout, wallStripDepth } from '../wall-curtain-layout';
import { wallBoundaryFits, wallEndStrips, wallVerticalBars } from '../wall-member';
import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { boundaryBars, nextWallBar, wallLabel, wallShearGoverning, WALL_BASE_FORMULA, type WallContext, type WallDemand, type WallRow } from '../wall-row';
import { check, ratioOf, type CheckLine, type ComboTable, type Step, type StepGroup, type WallAdopted, isGenerous } from '../types';
import { fywdOf, lapOf, nbrMat, type NbrMat } from './basis';
import { axialLimits, capacityAt, type RectSection } from './biaxial';
import { stripCapacity } from './section';
import { materialSteps } from './steps';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';

/** NBR 16055:2022 17.3 and 13: vertical 0.09 %, horizontal 0.15 %, bars at most 30 cm apart, walls of 10 cm or more. */
const RHO_V = 0.0009, RHO_H = 0.0015, S_MAX = 0.3, T_MIN = 0.1;

/** NBR 16055 17.6: VRd = 0.3·fctd·t·ℓ, the compression factor (1 + 3·σcmk/fck) taken as 1; past it the horizontal bars at fywd. */
const vrdOf = (t: NbrMat, thickness: number, length: number) => 0.3 * t.fctd * thickness * length * 1000;

const rhoOf = (m: { diameter: number; spacing: number }, curtains: number, t: number) => (m.spacing > 0 ? curtains * barArea(m.diameter) * 1e-4 / (m.spacing * t) : 0);

const ok1 = (v: number) => v <= 1 + 1e-6;

function atAxial(sec: RectSection, t: NbrMat, theta: number, n: number, m: number): number {
  const lim = axialLimits(sec, t);
  if (n > lim.max) return n / Math.max(lim.max, 1e-9);
  if (n < lim.min) return n / Math.min(lim.min, -1e-9);
  if (m < 1e-6) return n >= 0 ? n / Math.max(lim.max, 1e-9) : n / Math.min(lim.min, -1e-9);
  const p = capacityAt(sec, t, theta, n);
  const cap = p ? Math.abs(theta === 0 ? p.my : p.mx) : 0;
  return cap > 1e-9 ? m / cap : Number.POSITIVE_INFINITY;
}

interface Eval { pm: number[]; out: number[]; outV: number[]; outH: number[]; shear: number[]; vr: number[]; rhoL: number; rhoT: number; rhoTShear: number }

function evaluate(d: WallDemand, c: WallContext, t: NbrMat, a: WallAdopted): Eval {
  const rhoL = rhoOf(a.vertical, a.curtains, d.thickness), rhoT = rhoOf(a.horizontal, a.curtains, d.thickness);
  const r = { vertical: a.vertical, horizontal: a.horizontal, curtains: a.curtains, ...(a.boundary && a.boundary.count > 0 ? { boundary: a.boundary } : {}) };
  const inPlane: RectSection = { b: d.length, h: d.thickness, bars: wallVerticalBars(d.length, d.thickness, c.cover, r) };
  const centres = wallCurtainLayout(d.thickness, c.cover, a);
  const strip: RectSection = { b: 1, h: d.thickness, bars: centres.vertical.map(y => ({ x: 0, y, area: barArea(a.vertical.diameter) * 1e-4 / a.vertical.spacing })) };
  const dh = wallStripDepth(d.thickness, centres.horizontal);
  const mrH = stripCapacity({ b: 1, h: d.thickness, layers: [{ depth: dh, area: barArea(a.horizontal.diameter) * 1e-4 / a.horizontal.spacing }] }, t, 0);
  const pm = d.combos.map((k) => atAxial(inPlane, t, 0, k.pu, Math.abs(k.mu)));
  const outV = d.combos.map(k => {
    const moment = Math.abs(k.muV);
    const vertical = (axial: number) => Math.max(atAxial(strip, t, Math.PI / 2, axial, moment), centres.vertical.length === 1 && centres.vertical[0] !== 0 ? atAxial(strip, t, -Math.PI / 2, axial, moment) : 0);
    return Math.max(...wallEndStrips(k.pu, k.mu, d.length).map(vertical));
  });
  const outH = d.combos.map(k => (Math.abs(k.muH) > 1e-6 ? ratioOf(k.muH, mrH) : 0));
  const out = outV.map((v, i) => Math.max(v, outH[i]!));
  const sw = a.horizontal.spacing > 0 ? a.curtains * barArea(a.horizontal.diameter) * 1e-4 / a.horizontal.spacing : 0;
  const vc = vrdOf(t, d.thickness, d.length);
  const vr = d.combos.map(() => vc + sw * fywdOf(t) * 1000 * d.length);
  const shear = d.combos.map((k, i) => ratioOf(k.vu, vr[i]!));
  const rhoTShear = Math.max(0, ...d.combos.map((k) => Math.max(0, Math.abs(k.vu) - vc) / (fywdOf(t) * 1000 * d.thickness * d.length)));
  return { pm, out, outV, outH, shear, vr, rhoL, rhoT, rhoTShear };
}

export function wallRow(d: WallDemand, c: WallContext, adopted: WallAdopted | undefined, fmt: Fmt): WallRow {
  const t = nbrMat(c.mat);
  const curtains: 1 | 2 = 2;
  const meshFor = (dia: number, rho: number) => ({ diameter: dia, spacing: roundDown(Math.max(0.075, Math.min(S_MAX, curtains * barArea(dia) * 1e-4 / Math.max(rho * d.thickness, 1e-9)))) });
  const probe = evaluate(d, c, t, { vertical: { diameter: c.barDia, spacing: 0.2 }, horizontal: { diameter: c.barDia, spacing: 0.2 }, curtains });
  let a: WallAdopted = { vertical: meshFor(c.barDia, RHO_V), horizontal: meshFor(c.barDia, Math.max(RHO_H, probe.rhoTShear)), curtains };
  let iterations = 0;
  let e = evaluate(d, c, t, a);
  const boundaries = boundaryBars(c.diameters).flatMap((diameter) => [2, 4, 6, 8, 10, 12].map((count) => ({ count, diameter })))
    .sort((p, q) => p.count * barArea(p.diameter) - q.count * barArea(q.diameter));
  while (iterations < 12) {
    if (e.pm.every(ok1) && e.out.every(ok1) && e.shear.every(ok1) && e.rhoL >= RHO_V - 1e-9 && e.rhoT >= RHO_H - 1e-9) break;
    iterations++;
    if (!e.pm.every(ok1)) {
      const cur = a.boundary ? a.boundary.count * barArea(a.boundary.diameter) : 0;
      const next = boundaries.find((b) => b.count * barArea(b.diameter) > cur + 1e-9 && wallBoundaryFits(d.length, d.thickness, c.cover, { ...a, boundary: b }));
      a = next ? { ...a, boundary: next } : { ...a, vertical: { ...a.vertical, spacing: roundDown(Math.max(0.075, a.vertical.spacing - 0.025)) } };
    }
    if (!e.outV.every(ok1) || e.rhoL < RHO_V - 1e-9) a = a.vertical.spacing > 0.1 + 1e-9 ? { ...a, vertical: { ...a.vertical, spacing: roundDown(a.vertical.spacing - 0.025) } } : grownWallMesh(d.thickness, c.cover, a, 'vertical', nextWallBar(c.diameters, a.vertical.diameter));
    if (!e.shear.every(ok1) || !e.outH.every(ok1) || e.rhoT < RHO_H - 1e-9) a = a.horizontal.spacing > 0.1 + 1e-9 ? { ...a, horizontal: { ...a.horizontal, spacing: roundDown(a.horizontal.spacing - 0.025) } } : grownWallMesh(d.thickness, c.cover, a, 'horizontal', nextWallBar(c.diameters, a.horizontal.diameter));
    e = evaluate(d, c, t, a);
  }
  const proposed = a;
  const ad = adopted ?? proposed;
  const ev = adopted ? evaluate(d, c, t, ad) : e;
  const worst = (xs: number[]) => xs.reduce((w, x, i) => (x > xs[w]! ? i : w), 0);
  const ipm = worst(ev.pm), iout = worst(ev.out);
  const gov = wallShearGoverning(d.combos, ev.shear, ev.vr);

  const verifications: CheckLine[] = [
    ...((d.baseElements ?? 2) < 2 ? [check(WALL_MESH_CHECK, false, { clause: '', demand: String(d.baseElements ?? 0), capacity: '≥ 2' })] : []),
    ...(d.base && d.base.held < d.base.nodes ? [check('rcSheets.v.wallBase', false, { clause: '', demand: `${d.base.held} / ${d.base.nodes}`, capacity: `${d.base.nodes} / ${d.base.nodes}` })] : []),
    check('rcSheets.v.wallPM', ev.pm.every(ok1), { clause: 'NBR 16055 17.5.4; 17.2.2', demand: d.combos[ipm]?.combo ?? '', ratio: Math.max(0, ...ev.pm) }),
    check('rcSheets.v.wallShear', ev.shear.every(ok1), { clause: 'NBR 16055 17.6', demand: `${fmt(gov.vu)} kN`, capacity: `${fmt(gov.capacity)} kN`, ratio: gov.ratio }),
    check('rcSheets.v.wallOut', ev.out.every(ok1), { clause: '17.2.2', demand: d.combos[iout]?.combo ?? '', ratio: Math.max(0, ...ev.out) }),
    check('rcSheets.v.wallRhoL', ev.rhoL >= RHO_V - 1e-9, { clause: 'NBR 16055 17.3', demand: `${fmt(RHO_V * 100, 3)} %`, capacity: `${fmt(ev.rhoL * 100, 3)} %`, ratio: ratioOf(RHO_V, ev.rhoL) }),
    check('rcSheets.v.wallRhoT', ev.rhoT >= Math.max(RHO_H, ev.rhoTShear) - 1e-9, { clause: 'NBR 16055 17.3, 17.6', demand: `${fmt(Math.max(RHO_H, ev.rhoTShear) * 100, 3)} %`, capacity: `${fmt(ev.rhoT * 100, 3)} %`, ratio: ratioOf(Math.max(RHO_H, ev.rhoTShear), ev.rhoT) }),
    check('rcSheets.v.wallSpacing', ad.vertical.spacing <= S_MAX + 1e-6 && ad.horizontal.spacing <= S_MAX + 1e-6, { clause: 'NBR 16055 17.3', capacity: `V, H ≤ ${fmt(S_MAX * 100, 0)} cm` }),
    check('rcSheets.v.wallThickness', d.thickness >= T_MIN - 1e-6, { clause: 'NBR 16055 13', demand: `${fmt(d.thickness * 100, 0)} cm`, capacity: `≥ ${fmt(T_MIN * 100, 0)} cm` }),
  ];
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Nd', 'Md', 'Vd', 'Mv', 'Mh'],
    rows: d.combos.map((k, i) => {
      const ratio = Math.max(ev.pm[i] ?? 0, ev.shear[i] ?? 0, ev.out[i] ?? 0);
      return { combo: k.combo, values: [fmt(k.pu, 1), fmt(k.mu, 1), fmt(k.vu, 1), fmt(k.muV, 1), fmt(k.muH, 1)], ratio, ok: ratio <= 1 + 1e-6, state: { n: k.pu, mx: 0, my: Math.abs(k.mu), ratio: ev.pm[i] ?? 0 } };
    }),
  };
  const boundaryLabel = ad.boundary && ad.boundary.count > 0 ? `${ad.boundary.count} Ø${ad.boundary.diameter}` : '—';
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.wallGeometry', formula: 'ℓw × hw × t', value: `${fmt(d.length)} × ${fmt(d.height)} m × ${fmt(d.thickness * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.wallBase', formula: WALL_BASE_FORMULA, value: '' },
        { label: 'rcSheets.s.vu', formula: 'Vd', value: `${fmt(gov.vu)} kN (${gov.combo})` },
        { label: 'rcSheets.nbr6118.s.wallScope', value: '' },
      ],
    },
    {
      title: 'rcSheets.g.wallShear',
      steps: [
        { label: 'rcSheets.nbr6118.s.wallVrd', formula: 'VRd = 0.3·fctd·t·ℓ; (1 + 3·σcmk/fck) = 1 (NBR 16055 17.6)', value: `${fmt(vrdOf(t, d.thickness, d.length))} kN` },
        { label: 'rcSheets.s.wallRhoTReq', formula: 'ρh ≥ (VSd − VRd)/(fywd·t·ℓ) (NBR 16055 17.6)', value: `${fmt(ev.rhoTShear * 100, 3)} %` },
        { label: 'rcSheets.s.wallMin', formula: 'ρv,mín · ρh,mín (NBR 16055 17.3)', value: `${fmt(RHO_V * 100, 3)} · ${fmt(RHO_H * 100, 3)} %` },
        { label: 'rcSheets.s.wallVn', formula: 'VRd + ρh·fywd·t·ℓ', value: `${fmt(gov.capacity)} kN`, ok: ev.shear.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.wallFlexure',
      steps: [
        { label: 'rcSheets.nbr6118.s.method', formula: `εcu = ${fmt(t.ecu * 1000, 1)} ‰, εc2 = ${fmt(t.ec2 * 1000, 2)} ‰; C = σcd·b·λ·x; σsd = Es·εs ≤ fyd (17.2.2)`, value: '' },
        { label: 'rcSheets.s.wallBoundary', formula: 'As (Nd, Md)', value: boundaryLabel },
        { label: 'rcSheets.s.wallPM', formula: 'Mr(Nd) ≥ Md', value: `${fmt(Math.max(0, ...ev.pm), 3)} (${d.combos[ipm]?.combo ?? ''})`, ok: ev.pm.every(ok1) },
        { label: 'rcSheets.s.wallOut', formula: 'Mv, Mh ≤ Mr (b = 1 m)', value: `${fmt(Math.max(0, ...ev.out), 3)}`, ok: ev.out.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [
        { label: 'rcSheets.s.adopted', formula: wallLabel(ad), value: '' } as Step,
        adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρmin → As,ends → (Nd, Md), Vd, (Mv, Mh)', value: String(iterations) },
      ],
    },
  ];

  return {
    family: 'wall', key: d.key, mat: c.mat, name: d.name, level: d.level, length: d.length, height: d.height, thickness: d.thickness, demand: d,
    req: { rhoL: RHO_V, rhoT: Math.max(RHO_H, ev.rhoTShear), sMaxV: S_MAX, sMaxH: S_MAX, curtains, boundary: proposed.boundary ? `${proposed.boundary.count} Ø${proposed.boundary.diameter}` : '—' },
    proposed, adopted: ad, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, verifications, combos,
    utilization: Math.max(0, ...ev.pm, ...ev.shear, ...ev.out),
    cover: c.cover, hLap: lapOf(t, ad.horizontal.diameter, true, true, 1),
    vLaps: [...new Set([ad.vertical.diameter, ...(ad.boundary ? [ad.boundary.diameter] : [])])].map((dia) => ({ dia, lap: lapOf(t, dia, true, true, 1) })),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...(c.tieDiameters ? { tieDiameters: c.tieDiameters } : {}),
    ...(c.minTieSpacing !== undefined ? { minTieSpacing: c.minTieSpacing } : {}),
  };
}

