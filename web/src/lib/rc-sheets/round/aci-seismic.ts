import { columnCapacityShear, highAxialColumn, probableColumnMoments } from '../../engine/design/seismic/capacity';
import { columnLeastMn } from '../../engine/design/seismic/frame-checks';
import { roundDown } from '../bars';
import type { ColumnContext, ColumnDemand } from '../column-row';
import type { Fmt } from '../format';
import { columnAxialRange, type Seismic } from '../seismic';
import { check, ratioOf, tieDiametersOf, tieFloorOf, type CheckLine, type ColumnAdopted } from '../types';
import { coreDiameter, discArea, ringArea, ringBars, ringChord, spiralRatio, type RingBar } from './geometry';
import type { RoundSeismic } from './spec';

interface Input { d: ColumnDemand; c: ColumnContext & { seismic: Seismic }; a: ColumnAdopted; fmt: Fmt; minMn: number }

/** The bars turned half their spacing about the centre, the ring's other extreme orientation. */
export const turned = (bars: readonly RingBar[]): RingBar[] => {
  const t = Math.PI / Math.max(1, bars.length), cos = Math.cos(t), sin = Math.sin(t);
  return bars.map((b) => ({ x: b.x * cos - b.y * sin, y: b.x * sin + b.y * cos, area: b.area }));
};

export const discOutline = (D: number) => ({ kind: 'circle' as const, D });

/** The least nominal moment the storey reaches over its axial forces, either way round the ring (§18.7.3.2), kN·m. */
export function leastNominal(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): number {
  const axial = columnAxialRange(d.cases), bars = ringBars(d.b, a, c.cover);
  return axial ? Math.min(...[bars, turned(bars)].map((x) => columnLeastMn({ outline: discOutline(d.b), bars: x }, c.mat.fc, c.mat.fy, axial))) : 0;
}

/**
 * Chapter 18 on a round column: the hoops or the spiral over lo at so (§18.7.5.1, §18.7.5.3), their
 * volume by (d), (e) and, under a high axial force, (f) of Table 18.7.5.4, every bar held by them, and
 * the shear of the probable moments at both ends (§18.7.6).
 */
export function aciSeismic({ d, c, a, fmt, minMn }: Input, probable?: number): RoundSeismic & { mpr?: number } {
  const D = d.b, Ag = discArea(D), { fc, fy } = c.mat, axial = columnAxialRange(d.cases);
  if (!axial) return { checks: [check('seisDes.issue.confinementUnassessed', false)], steps: [], ok: false };
  const Ach = discArea(coreDiameter(D, c.cover)), side = Math.sqrt(Ag), puMax = Math.max(0, axial.max), fyt = Math.min(fy, 700);
  const high = highAxialColumn({ b: side, h: side, fc, pu: axial.max }), hx = ringChord(D, a, c.cover), hxMax = high ? 0.2 : 0.35;
  const lo = Math.max(D, d.lu / 6, 0.45), so = Math.min(D / 4, (6 * a.corner) / 1000, Math.min(0.15, Math.max(0.1, 0.1 + (0.35 - hx) / 3)));
  const kf = Math.max(1, fc / 175 + 0.6);
  const need = Math.max(0.45 * (Ag / Ach - 1) * fc / fyt, (0.12 * fc) / fyt, high ? (0.35 * kf * puMax) / 1000 / (fyt * Ach) : 0), own = spiralRatio(D, a, c.cover);
  const bars = ringBars(D, a, c.cover);
  const mpr = probable ?? Math.max(...[bars, turned(bars)].flatMap((x) => { const m = probableColumnMoments(discOutline(D), x, fc, c.seismic.overstrength * fy, axial); return [m.x, m.y]; }));
  const vu = Math.max(0, ...d.cases.map((k) => Math.hypot(k.vx ?? 0, k.vy ?? 0)));
  const shear = columnCapacityShear({ b: D, h: Ag / D, d: 0.8 * D, fc, fyt: fy, mpr: [mpr, mpr], lu: d.lu, vu, pu: puMax, ties: { diameter: a.tieDia, legs: 2, spacing: a.tieSpacing } });
  const rho = ringArea(a) * 1e-4 / Ag, mn = minMn > 0 ? leastNominal(d, c, a) : 0, cm = (v: number, digits = 1) => fmt(v * 100, digits);
  const terms = `0.45·(Ag/Ach − 1)·f'c/fyt; 0.12·f'c/fyt${high ? '; 0.35·kf·Pu/(fyt·Ach)' : ''}`;
  const checks: CheckLine[] = [
    check('rcSheets.v.seisColDim', D >= 0.3 - 1e-9, { clause: '§18.7.2.1', demand: `⌀${cm(D, 0)} cm`, capacity: '≥ 30 cm' }),
    check('rcSheets.v.seisColRho', rho >= 0.01 - 1e-9 && rho <= 0.06 + 1e-9, { clause: '§18.7.4.1', demand: `${fmt(rho * 100, 2)} %`, capacity: '1 … 6 %' }),
    check('rcSheets.v.seisColHx', hx <= hxMax + 1e-6, { clause: '§18.7.5.2', demand: `hx = ${cm(hx)} cm`, capacity: `≤ ${cm(hxMax, 0)} cm`, ratio: hx / hxMax }),
    check('rcSheets.v.seisColSo', a.tieSpacing <= so + 1e-6, { clause: '§18.7.5.3', demand: `${cm(a.tieSpacing)} cm`, capacity: `≤ ${cm(so)} cm (lo = ${cm(lo, 0)} cm)` }),
    check('rcSheets.round.v.confinement', own >= need - 1e-9, { clause: '§18.7.5.4', demand: `ρs ≥ ${fmt(need * 100, 2)} %`, capacity: `${fmt(own * 100, 2)} %`, ratio: ratioOf(need, own) }),
    check('rcSheets.v.seisColVe', shear.utilization <= 1 + 1e-6, { clause: '§18.7.6', demand: `${fmt(shear.ve)} kN`, capacity: `${fmt(shear.phiVn)} kN`, ratio: shear.utilization }),
    ...(minMn > 0 ? [check('rcSheets.v.seisColMn', mn >= minMn - 1e-6, { clause: '§18.7.3.2', demand: `Mn ≥ ${fmt(minMn)} kN·m`, capacity: `Mn = ${fmt(mn)} kN·m`, ratio: ratioOf(minMn, mn) })] : []),
  ];
  return {
    checks, confinement: { lo, so }, mpr, ok: checks.every((x) => x.ok),
    steps: [
      { label: 'rcSheets.s.seisColMpr', formula: `Mpr = Mn(${fmt(c.seismic.overstrength)}·fy; Pu,max)`, value: `${fmt(mpr)} kN·m` },
      { label: 'rcSheets.s.seisColConf', formula: 'lo = max(D; lu/6; 450 mm); so = min(D/4; 6·db; 100 + (350 − hx)/3 mm)', value: `${cm(lo, 0)} cm · ${cm(so)} cm` },
      { label: 'rcSheets.round.v.confinement', formula: `ρs ≥ max(${terms})`, value: `${fmt(own * 100, 2)} ≥ ${fmt(need * 100, 2)} %`, ok: own >= need - 1e-9 },
    ],
  };
}

/** The widest spacing, `so` at most, the ring's hoops or spiral hold at, a thicker bar tried before a closer spacing; the last tried where none does. */
export function tightenRing(c: ColumnContext, start: ColumnAdopted, so: number, holds: (a: ColumnAdopted) => boolean): ColumnAdopted {
  const step = start.spiral ? 0.005 : 0.025, floor = start.spiral ? 0.025 + start.tieDia / 1000 : tieFloorOf(c);
  const widest = Math.max(floor, roundDown(Math.min(start.tieSpacing || 1, so) + 1e-9, step));
  let last = start;
  for (let s = widest; s >= floor - 1e-9; s = Math.round((s - step) * 1000) / 1000) {
    for (const tieDia of tieDiametersOf(c).filter((t) => t >= start.tieDia)) {
      last = { ...start, tieDia, tieSpacing: s };
      if (holds(last)) return last;
    }
  }
  return last;
}

/** `tightenRing` to chapter 18. */
export function confineRing(o: Input): ColumnAdopted {
  const { confinement, mpr } = aciSeismic(o);
  if (!confinement) return o.a;
  return tightenRing(o.c, o.a, confinement.so, (a) => aciSeismic({ ...o, a }, a.tieDia === o.a.tieDia ? mpr : undefined)
    .checks.every((x) => x.ok || ['rcSheets.v.seisColDim', 'rcSheets.v.seisColRho', 'rcSheets.v.seisColMn'].includes(x.label)));
}
