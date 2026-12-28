import { grownWallMesh, wallCurtainLayout, wallStripDepth } from '../wall-curtain-layout';
import { wallBoundaryFits, wallEndStrips, wallVerticalBars } from '../wall-member';
import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { boundaryBars, nextWallBar, wallLabel, wallShearGoverning, WALL_BASE_FORMULA, type WallContext, type WallDemand, type WallRow } from '../wall-row';
import { check, ratioOf, type CheckLine, type ComboTable, type Step, type StepGroup, type WallAdopted, isGenerous } from '../types';
import { is456Mat, lapOf, type Is456Mat } from './basis';
import { axialLimits, capacityAt, type RectSection } from './biaxial';
import { stripCapacity } from './section';
import { materialSteps } from './steps';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';

const T_MIN = 0.1;

const rhoOf = (m: { diameter: number; spacing: number }, curtains: number, t: number) => (m.spacing > 0 ? curtains * barArea(m.diameter) * 1e-4 / (m.spacing * t) : 0);

const ok1 = (v: number) => v <= 1 + 1e-6;

/** 32.5(a), (c): 0.0012 vertical and 0.0020 horizontal with deformed bars of 16 mm or less and fy of 415 MPa or more; 0.0015 and 0.0025 otherwise. */
const minima = (t: Is456Mat, dia: number) => {
  const deformed = !t.mild && t.fy >= 415 - 1e-9 && dia <= 16;
  return { v: deformed ? 0.0012 : 0.0015, h: deformed ? 0.002 : 0.0025 };
};

/** 32.5(b), (d): 3·t and 450 mm. */
const sMaxOf = (thickness: number) => Math.min(3 * thickness, 0.45);

/** 32.4.3 with the wall's overall height unknown to the sheet: the least τcw the clause gives, K3·√fck with K3 = 0.15. */
const tauCw = (t: Is456Mat) => 0.15 * Math.sqrt(t.fck);

function atAxial(sec: RectSection, t: Is456Mat, theta: number, n: number, m: number): number {
  const lim = axialLimits(sec, t);
  if (n > lim.max) return n / Math.max(lim.max, 1e-9);
  if (n < lim.min) return n / Math.min(lim.min, -1e-9);
  if (m < 1e-6) return n >= 0 ? n / Math.max(lim.max, 1e-9) : n / Math.min(lim.min, -1e-9);
  const p = capacityAt(sec, t, theta, n);
  const cap = p ? Math.abs(theta === 0 ? p.my : p.mx) : 0;
  return cap > 1e-9 ? m / cap : Number.POSITIVE_INFINITY;
}

interface Eval { pm: number[]; out: number[]; outV: number[]; outH: number[]; shear: number[]; vr: number[]; tauV: number[]; rhoL: number; rhoT: number; rhoTShear: number; rhoShear: number }

function evaluate(d: WallDemand, c: WallContext, t: Is456Mat, a: WallAdopted): Eval {
  const dv = 0.8 * d.length;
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
  const slender = d.height / Math.max(d.length, 1e-9) > 1;
  const rhoShear = slender ? rhoT : Math.min(rhoL, rhoT);
  const fys = Math.min(t.fy, 415) / 1.15;
  const vc = tauCw(t) * d.thickness * dv * 1000, vmax = 0.17 * t.fck * d.thickness * dv * 1000;
  const vr = d.combos.map(() => Math.min(vc + fys * rhoShear * d.thickness * dv * 1000, vmax));
  const shear = d.combos.map((k, i) => ratioOf(k.vu, vr[i]!));
  const tauV = d.combos.map((k) => Math.abs(k.vu) / (d.thickness * dv * 1000));
  const rhoTShear = Math.max(0, ...d.combos.map((k) => Math.max(0, Math.abs(k.vu) - vc) / (fys * 1000 * d.thickness * dv)));
  return { pm, out, outV, outH, shear, vr, tauV, rhoL, rhoT, rhoTShear, rhoShear };
}

export function wallRow(d: WallDemand, c: WallContext, adopted: WallAdopted | undefined, fmt: Fmt): WallRow {
  const t = is456Mat(c.mat);
  const curtains: 1 | 2 = 2;
  const sMax = sMaxOf(d.thickness);
  const slender = d.height / Math.max(d.length, 1e-9) > 1;
  const meshFor = (dia: number, rho: number) => ({ diameter: dia, spacing: roundDown(Math.max(0.075, Math.min(sMax, curtains * barArea(dia) * 1e-4 / Math.max(rho * d.thickness, 1e-9)))) });
  const probe = evaluate(d, c, t, { vertical: { diameter: c.barDia, spacing: 0.2 }, horizontal: { diameter: c.barDia, spacing: 0.2 }, curtains });
  const mins = (a: WallAdopted) => ({ v: minima(t, a.vertical.diameter).v, h: minima(t, a.horizontal.diameter).h });
  const m0 = minima(t, c.barDia);
  let a: WallAdopted = {
    vertical: meshFor(c.barDia, Math.max(m0.v, slender ? 0 : probe.rhoTShear)),
    horizontal: meshFor(c.barDia, Math.max(m0.h, probe.rhoTShear)), curtains,
  };
  let iterations = 0;
  let e = evaluate(d, c, t, a);
  const boundaries = boundaryBars(c.diameters).flatMap((diameter) => [2, 4, 6, 8, 10, 12].map((count) => ({ count, diameter })))
    .sort((p, q) => p.count * barArea(p.diameter) - q.count * barArea(q.diameter));
  const enough = (x: Eval, ad: WallAdopted) => x.rhoL >= mins(ad).v - 1e-9 && x.rhoT >= mins(ad).h - 1e-9;
  while (iterations < 12) {
    if (e.pm.every(ok1) && e.out.every(ok1) && e.shear.every(ok1) && enough(e, a)) break;
    iterations++;
    if (!e.pm.every(ok1)) {
      const cur = a.boundary ? a.boundary.count * barArea(a.boundary.diameter) : 0;
      const next = boundaries.find((b) => b.count * barArea(b.diameter) > cur + 1e-9 && wallBoundaryFits(d.length, d.thickness, c.cover, { ...a, boundary: b }));
      a = next ? { ...a, boundary: next } : { ...a, vertical: { ...a.vertical, spacing: roundDown(Math.max(0.075, a.vertical.spacing - 0.025)) } };
    }
    const shearShort = !e.shear.every(ok1);
    if (!e.outV.every(ok1) || e.rhoL < mins(a).v - 1e-9 || (shearShort && !slender && e.rhoL <= e.rhoT)) a = a.vertical.spacing > 0.1 + 1e-9 ? { ...a, vertical: { ...a.vertical, spacing: roundDown(a.vertical.spacing - 0.025) } } : grownWallMesh(d.thickness, c.cover, a, 'vertical', nextWallBar(c.diameters, a.vertical.diameter));
    if (shearShort || !e.outH.every(ok1) || e.rhoT < mins(a).h - 1e-9) a = a.horizontal.spacing > 0.1 + 1e-9 ? { ...a, horizontal: { ...a.horizontal, spacing: roundDown(a.horizontal.spacing - 0.025) } } : grownWallMesh(d.thickness, c.cover, a, 'horizontal', nextWallBar(c.diameters, a.horizontal.diameter));
    e = evaluate(d, c, t, a);
  }
  const proposed = a;
  const ad = adopted ?? proposed;
  const ev = adopted ? evaluate(d, c, t, ad) : e;
  const need = mins(ad);
  const worst = (xs: number[]) => xs.reduce((w, x, i) => (x > xs[w]! ? i : w), 0);
  const ipm = worst(ev.pm), iout = worst(ev.out);
  const gov = wallShearGoverning(d.combos, ev.shear, ev.vr);
  const tauMax = Math.max(0, ...ev.tauV), tauLimit = 0.17 * t.fck;

  const verifications: CheckLine[] = [
    ...((d.baseElements ?? 2) < 2 ? [check(WALL_MESH_CHECK, false, { clause: '', demand: String(d.baseElements ?? 0), capacity: '≥ 2' })] : []),
    ...(d.base && d.base.held < d.base.nodes ? [check('rcSheets.v.wallBase', false, { clause: '', demand: `${d.base.held} / ${d.base.nodes}`, capacity: `${d.base.nodes} / ${d.base.nodes}` })] : []),
    check('rcSheets.v.wallPM', ev.pm.every(ok1), { clause: '32.1, 39.5', demand: d.combos[ipm]?.combo ?? '', ratio: Math.max(0, ...ev.pm) }),
    check('rcSheets.is456.v.wallShearMax', tauMax <= tauLimit + 1e-6, { clause: '32.4.2.1', demand: `τvw = ${fmt(tauMax, 2)} MPa`, capacity: `≤ 0.17·fck = ${fmt(tauLimit, 2)} MPa`, ratio: tauMax / tauLimit }),
    check('rcSheets.v.wallShear', ev.shear.every(ok1), { clause: '32.4.3, 32.4.4', demand: `${fmt(gov.vu)} kN`, capacity: `${fmt(gov.capacity)} kN`, ratio: gov.ratio }),
    check('rcSheets.v.wallOut', ev.out.every(ok1), { clause: '32.1, 39.5', demand: d.combos[iout]?.combo ?? '', ratio: Math.max(0, ...ev.out) }),
    check('rcSheets.v.wallRhoL', ev.rhoL >= need.v - 1e-9, { clause: '32.5(a)', demand: `${fmt(need.v * 100, 3)} %`, capacity: `${fmt(ev.rhoL * 100, 3)} %`, ratio: ratioOf(need.v, ev.rhoL) }),
    check('rcSheets.v.wallRhoT', ev.rhoT >= need.h - 1e-9, { clause: '32.5(c)', demand: `${fmt(need.h * 100, 3)} %`, capacity: `${fmt(ev.rhoT * 100, 3)} %`, ratio: ratioOf(need.h, ev.rhoT) }),
    check('rcSheets.v.wallSpacing', ad.vertical.spacing <= sMax + 1e-6 && ad.horizontal.spacing <= sMax + 1e-6, { clause: '32.5(b), (d)', capacity: `V, H ≤ min(3·t; 45 cm) = ${fmt(sMax * 100, 0)} cm` }),
    check('rcSheets.v.wallThickness', d.thickness >= T_MIN - 1e-6, { clause: '32.1', demand: `${fmt(d.thickness * 100, 0)} cm`, capacity: `≥ ${fmt(T_MIN * 100, 0)} cm` }),
  ];
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Pu', 'Mu', 'Vu', 'Mv', 'Mh'],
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
        { label: 'rcSheets.s.wallGeometry', formula: 'Lw × Hw × t', value: `${fmt(d.length)} × ${fmt(d.height)} m × ${fmt(d.thickness * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.wallBase', formula: WALL_BASE_FORMULA, value: '' },
        { label: 'rcSheets.s.vu', formula: 'Vu', value: `${fmt(gov.vu)} kN (${gov.combo})` },
        { label: 'rcSheets.is456.s.wallScope', value: '' },
      ],
    },
    {
      title: 'rcSheets.g.wallShear',
      steps: [
        { label: 'rcSheets.is456.s.tauCw', formula: 'τcw = K3·√fck, K3 = 0.15 (32.4.3); d = 0.8·Lw', value: `${fmt(tauCw(t), 3)} MPa` },
        { label: 'rcSheets.s.wallRhoTReq', formula: `ρw ≥ (Vu − τcw·t·d)/(0.87·fy·t·d) (32.4.4); ρw = ${slender ? 'ρh (Hw/Lw > 1)' : 'min(ρv; ρh) (Hw/Lw ≤ 1)'}`, value: `${fmt(ev.rhoTShear * 100, 3)} %` },
        { label: 'rcSheets.s.wallMin', formula: 'ρv,min · ρh,min (32.5)', value: `${fmt(need.v * 100, 3)} · ${fmt(need.h * 100, 3)} %` },
        { label: 'rcSheets.s.wallVn', formula: 'Vu,r = min(τcw·t·d + 0.87·fy·ρw·t·d; 0.17·fck·t·d)', value: `${fmt(gov.capacity)} kN`, ok: ev.shear.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.wallFlexure',
      steps: [
        { label: 'rcSheets.is456.s.method', formula: 'εcu = 3.5 ‰ − 0.75·εmin (39.1); 0.36·fck·xu (38.1); σs by Fig. 23', value: '' },
        { label: 'rcSheets.s.wallBoundary', formula: 'As (Pu, Mu)', value: boundaryLabel },
        { label: 'rcSheets.s.wallPM', formula: 'Mu,r(Pu) ≥ Mu', value: `${fmt(Math.max(0, ...ev.pm), 3)} (${d.combos[ipm]?.combo ?? ''})`, ok: ev.pm.every(ok1) },
        { label: 'rcSheets.s.wallOut', formula: 'Mv, Mh ≤ Mu,r (b = 1 m)', value: `${fmt(Math.max(0, ...ev.out), 3)}`, ok: ev.out.every(ok1) },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [
        { label: 'rcSheets.s.adopted', formula: wallLabel(ad), value: '' } as Step,
        adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρmin → As,ends → (Pu, Mu), Vu, (Mv, Mh)', value: String(iterations) },
      ],
    },
  ];

  return {
    family: 'wall', key: d.key, mat: c.mat, name: d.name, level: d.level, length: d.length, height: d.height, thickness: d.thickness, demand: d,
    req: { rhoL: need.v, rhoT: Math.max(need.h, ev.rhoTShear), sMaxV: sMax, sMaxH: sMax, curtains, boundary: proposed.boundary ? `${proposed.boundary.count} Ø${proposed.boundary.diameter}` : '—' },
    proposed, adopted: ad, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, verifications, combos,
    utilization: Math.max(0, ...ev.pm, ...ev.shear, ...ev.out),
    cover: c.cover, hLap: lapOf(t, ad.horizontal.diameter, true, { cover: c.cover }),
    vLaps: [...new Set([ad.vertical.diameter, ...(ad.boundary ? [ad.boundary.diameter] : [])])].map((dia) => ({ dia, lap: lapOf(t, dia, true, { cover: c.cover }) })),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...(c.tieDiameters ? { tieDiameters: c.tieDiameters } : {}),
    ...(c.minTieSpacing !== undefined ? { minTieSpacing: c.minTieSpacing } : {}),
  };
}
