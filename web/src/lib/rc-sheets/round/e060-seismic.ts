import { probableColumnMoments } from '../../engine/design/seismic/capacity';
import { aci08Mat, fytOf, type Aci08Set } from '../aci318-08/basis';
import { phiVnOf, shearState } from '../aci318-08/beam-shear';
import type { ColumnContext, ColumnDemand } from '../column-row';
import { columnCapacity } from '../e060-seismic/column';
import { FC_RANGE, FRAME_RULES, columnHoopSpacing, columnOutsideSpacing, concreteAllowed, confinedLength, frameOf, leastHoop, type E060System } from '../e060-seismic/rules';
import type { Fmt } from '../format';
import { columnAxialRange } from '../seismic';
import { check, ratioOf, type CheckLine, type ColumnAdopted, type Step } from '../types';
import { discOutline, tightenRing, turned } from './aci-seismic';
import { coreDiameter, discArea, ringArea, ringBars, spiralRatio } from './geometry';
import type { RoundSeismic } from './spec';

interface Input { set: Aci08Set; system: E060System; d: ColumnDemand; c: ColumnContext; a: ColumnAdopted; fmt: Fmt }

/** The largest nominal moment over the axial forces of the combinations, either way round the ring, kN·m (21.4.3 (a), 21.6.5.1). */
function largestMoment(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): number | null {
  const axial = columnAxialRange(d.cases), bars = ringBars(d.b, a, c.cover);
  return axial ? Math.max(...[bars, turned(bars)].flatMap((x) => { const m = probableColumnMoments(discOutline(d.b), x, c.mat.fc, c.mat.fy, axial); return [m.x, m.y]; })) : null;
}

/**
 * Chapter 21 of E.060 on a round column: 21.6 in frames and type II duals, with the hoops' volume of
 * 21.6.4.1 (a), and 21.4.5 in walls and type I duals, where a spiral answers to 7.10.4 and 10.9.3 alone
 * (21.4.5.2); the shear of its own moments by 21.6.5.1 or 21.4.3 in both.
 */
export function e060RoundSeismic({ set, system, d, c, a, fmt }: Input, moment = largestMoment(d, c, a)): RoundSeismic & { moment?: number } {
  if (moment === null) return { checks: [check('seisDes.issue.confinementUnassessed', false)], steps: [], ok: false, title: 'rcSheets.g.seismic21' };
  const frame = frameOf(system), rules = FRAME_RULES[frame], special = frame === 'special', hoops = !a.spiral, own21 = special || hoops;
  const t = aci08Mat(c.mat, set), D = d.b, Ag = discArea(D), depth = 0.8 * D, cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`;
  const least = Math.min(...d.cases.map((k) => Math.min(k.puMin ?? k.pu, k.axialRange?.min ?? Infinity)));
  const analysis = Math.max(0, ...d.cases.map((k) => Math.hypot(k.vx ?? 0, k.vy ?? 0)));
  const amplified = special || !d.amplifiedShear ? undefined : Math.hypot(d.amplifiedShear.x, d.amplifiedShear.y);
  const ve = columnCapacity(moment, rules.probable, d.lu, analysis, amplified);
  const strength = (spacing: number) => phiVnOf(t, shearState(t, D, depth, ve, least, Ag), { dia: a.tieDia, legs: 2, spacing });
  const phi = strength(a.tieSpacing), ratio = ratioOf(ve, phi);
  const so = columnHoopSpacing(frame, D, a.corner), lo = confinedLength(D, D, d.lu), outside = columnOutsideSpacing(frame, { minDim: D, d: depth, thinnest: a.corner, hoop: a.tieDia });
  let middle = hoops ? Math.max(a.tieSpacing, outside.value) : a.tieSpacing;
  while (middle > a.tieSpacing + 1e-9 && strength(middle) < ve - 1e-6) middle = Math.max(a.tieSpacing, middle - 0.005);
  const need = Math.max(0.12, 0.45 * (Ag / discArea(coreDiameter(D, c.cover)) - 1)) * t.fc / fytOf(t), own = spiralRatio(D, a, c.cover);
  const rho = ringArea(a) * 1e-4 / Ag, hoopLeast = leastHoop(a.corner, frame, 'column');
  const checks: CheckLine[] = [
    check('rcSheets.e060.v.concrete', concreteAllowed(c.mat.fc), { clause: '21.3.2', demand: `f'c = ${fmt(c.mat.fc, 0)} MPa`, capacity: `${FC_RANGE.min} … ${FC_RANGE.max} MPa` }),
    ...(special ? [check('rcSheets.v.seisColDim', D >= 0.25 - 1e-9, { clause: '21.6.1.2', demand: `⌀${cm(D)}`, capacity: '≥ 25 cm' })] : []),
    check('rcSheets.v.seisColRho', rho >= 0.01 - 1e-9 && rho <= 0.06 + 1e-9, { clause: rules.column.rho, demand: `${fmt(rho * 100, 2)} %`, capacity: '1 … 6 %' }),
    ...(hoops ? [check('rcSheets.e060.v.hoopDia', a.tieDia >= hoopLeast - 1e-9, { clause: special ? '7.10.5.1' : rules.column.hoops, demand: `Ø${fmt(a.tieDia, 0)}`, capacity: `≥ ${fmt(hoopLeast, 1)} mm` })] : []),
    ...(own21 ? [check('rcSheets.v.seisColSo', a.tieSpacing <= so.value + 1e-6, { clause: rules.column.hoops, demand: cm(a.tieSpacing, 1), capacity: `≤ ${cm(so.value, 1)} (Lo = ${cm(lo)})` })] : []),
    ...(special ? [check('rcSheets.round.v.confinement', own >= need - 1e-9, { clause: '21.6.4.1 (a), 10.9.3', demand: `ρs ≥ ${fmt(need * 100, 2)} %`, capacity: `${fmt(own * 100, 2)} %`, ratio: ratioOf(need, own) })] : []),
    check('rcSheets.v.seisColVe', ratio <= 1 + 1e-6, { clause: rules.column.shear, demand: `${fmt(ve)} kN`, capacity: `${fmt(phi)} kN`, ratio }),
  ];
  const k = special ? '1.25·' : '';
  const steps: Step[] = [
    { label: 'rcSheets.e060.s.columnMoments', formula: 'Mn (Pu,min … Pu,max)', value: `${fmt(moment)} kN·m` },
    { label: 'rcSheets.e060.s.capacityShear', formula: `Vu = ${k}2·Mn/ln (${rules.column.shear})`, value: `${fmt(2 * rules.probable * moment / d.lu)} kN` },
    ...(special ? [] : [{ label: 'rcSheets.e060.s.amplifiedShear', formula: 'Vu (2.5·CS) (21.4.3 (b))', value: amplified === undefined ? '—' : `${fmt(amplified)} kN → ${fmt(ve)} kN` }]),
    ...(own21 ? [{ label: 'rcSheets.s.seisColConf', formula: `Lo = max(D; ln/6; 500 mm); So = min(${so.text})`, value: `${cm(lo)} · ${cm(so.value, 1)}` }] : []),
    ...(hoops ? [{ label: 'rcSheets.e060.s.outside', formula: `s ≤ min(${outside.text}) (${rules.column.outside})`, value: cm(middle, 1) }] : []),
    ...(special ? [{ label: 'rcSheets.round.v.confinement', formula: "ρs ≥ max(0.45·(Ag/Ach − 1); 0.12)·f'c/fyt", value: `${fmt(own * 100, 2)} ≥ ${fmt(need * 100, 2)} %`, ok: own >= need - 1e-9 }] : []),
  ];
  return {
    checks, steps, moment, ok: checks.every((x) => x.ok), title: 'rcSheets.g.seismic21',
    confinement: {
      lo, so: so.value, middle, ...(special ? {} : { lapAtFloor: true as const }),
      clauses: { end: rules.column.hoops, middle: `${rules.column.outside}, ${rules.column.shear}`, lap: rules.column.lap, joint: rules.column.joint },
    },
  };
}

const KEPT = ['rcSheets.e060.v.concrete', 'rcSheets.v.seisColDim', 'rcSheets.v.seisColRho'];

/** The widest spacing the ring's hoops or spiral meet chapter 21 at. */
export function confineRing21(o: Input): ColumnAdopted {
  const first = e060RoundSeismic(o);
  if (!first.confinement) return o.a;
  const so = o.a.spiral && frameOf(o.system) === 'limited' ? Infinity : first.confinement.so;
  return tightenRing(o.c, o.a, so, (a) => e060RoundSeismic({ ...o, a }, a.tieDia === o.a.tieDia ? first.moment : undefined).checks.every((x) => x.ok || KEPT.includes(x.label)));
}
