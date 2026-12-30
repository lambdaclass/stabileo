import { aci08Mat, fytOf, type Aci08Set } from '../aci318-08/basis';
import { phiVnOf, shearState } from '../aci318-08/beam-shear';
import { barArea, roundDown } from '../bars';
import { columnBars, confinedOptions, confinedTies, type ColumnContext, type ColumnDemand } from '../column-row';
import { growSymmetric, layoutDias } from '../column-layout';
import type { Fmt } from '../format';
import { columnAxialRange, outerRow } from '../seismic';
import { probableColumnMoments } from '../../engine/design/seismic/capacity';
import { check, ratioOf, tieDiametersOf, tieFloorOf, type CheckLine, type ColumnAdopted, type Step } from '../types';
import { FC_RANGE, FRAME_RULES, LEGS_APART, ashPerMetre, columnHoopSpacing, columnOutsideSpacing, concreteAllowed, confinedLength, frameOf, leastHoop, type E060System } from './rules';

/** The largest nominal moments about each axis over the axial forces of the combinations, kN·m (21.4.3 (a), 21.6.5.1). */
export function largestMoments(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): { x: number; y: number } | null {
  const axial = columnAxialRange(d.cases);
  return axial ? probableColumnMoments({ kind: 'rect', b: d.b, h: d.h }, columnBars(d, a, c), c.mat.fc, c.mat.fy, axial) : null;
}

/** Vu each way, kN: the end moments over the clear height, no less than the analysis; where 21.4.3 (b) is known, the lesser of the two. */
export function columnCapacity(moment: number, probable: number, lu: number, analysis: number, amplified?: number): number {
  const own = 2 * probable * moment / lu;
  return Math.max(amplified === undefined ? own : Math.min(own, amplified), analysis);
}

export function columnChapter21(set: Aci08Set, system: E060System, d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, fmt: Fmt, moments = largestMoments(d, c, a)) {
  const frame = frameOf(system), rules = FRAME_RULES[frame], special = frame === 'special';
  if (!moments) return { checks: [check('seisDes.issue.confinementUnassessed', false)], steps: [] as Step[], ok: false };
  const t = aci08Mat(c.mat, set), minDim = Math.min(d.b, d.h), dias = layoutDias(a), thinnest = Math.min(...dias), thickest = Math.max(...dias);
  const bars = columnBars(d, a, c), ct = confinedTies(d, a, c), legs = { x: 2 + ct.x, y: 2 + ct.y };
  const depth = { x: d.h / 2 + outerRow(bars, 'y'), y: d.b / 2 + outerRow(bars, 'x') };
  const least = Math.min(...d.cases.map((k) => Math.min(k.puMin ?? k.pu, k.axialRange?.min ?? Infinity)));
  const most = (f: (k: ColumnDemand['cases'][number]) => number | undefined) => Math.max(0, ...d.cases.map((k) => Math.abs(f(k) ?? 0)));
  const ve = {
    x: columnCapacity(moments.x, rules.probable, d.lu, most((k) => k.vx), special ? undefined : d.amplifiedShear?.x),
    y: columnCapacity(moments.y, rules.probable, d.lu, most((k) => k.vy), special ? undefined : d.amplifiedShear?.y),
  };
  const strength = (axis: 'x' | 'y', spacing: number) => {
    const bw = axis === 'x' ? d.b : d.h;
    return phiVnOf(t, shearState(t, bw, depth[axis], ve[axis], least, d.b * d.h), { dia: a.tieDia, legs: legs[axis], spacing });
  };
  const phi = { x: strength('x', a.tieSpacing), y: strength('y', a.tieSpacing) };
  const ratio = Math.max(ratioOf(ve.x, phi.x), ratioOf(ve.y, phi.y));
  const so = columnHoopSpacing(frame, minDim, thinnest), lo = confinedLength(d.b, d.h, d.lu);
  const outside = columnOutsideSpacing(frame, { minDim, d: Math.min(depth.x, depth.y), thinnest, hoop: a.tieDia });
  let middle = Math.max(a.tieSpacing, outside.value);
  while (middle > a.tieSpacing + 1e-9 && (strength('x', middle) < ve.x - 1e-6 || strength('y', middle) < ve.y - 1e-6)) middle = Math.max(a.tieSpacing, middle - 0.005);

  const core = (side: number) => side - 2 * c.cover - a.tieDia / 1000, ach = (d.b - 2 * c.cover) * (d.h - 2 * c.cover);
  const asked = (side: number) => ashPerMetre({ core: core(side), ag: d.b * d.h, ach, fc: t.fc, fy: fytOf(t) }) * a.tieSpacing;
  const ash = { x: asked(d.b), y: asked(d.h) }, has = { x: legs.x * barArea(a.tieDia), y: legs.y * barArea(a.tieDia) };
  const area = bars.reduce((s, b) => s + b.area, 0), rho = area / (d.b * d.h), hoopLeast = leastHoop(thickest, frame, 'column');
  const cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`;
  const checks: CheckLine[] = [
    check('rcSheets.e060.v.concrete', concreteAllowed(c.mat.fc), { clause: '21.3.2', demand: `f'c = ${fmt(c.mat.fc, 0)} MPa`, capacity: `${FC_RANGE.min} … ${FC_RANGE.max} MPa` }),
    ...(special ? [check('rcSheets.v.seisColDim', minDim >= 0.25 - 1e-9 && minDim / Math.max(d.b, d.h) >= 0.25 - 1e-9, { clause: '21.6.1.2, 21.6.1.3', demand: `${fmt(d.b * 100, 0)} × ${cm(d.h)}`, capacity: '≥ 25 cm; ≥ 0.25' })] : []),
    check('rcSheets.v.seisColRho', rho >= 0.01 - 1e-9 && rho <= 0.06 + 1e-9, { clause: rules.column.rho, demand: `${fmt(rho * 100, 2)} %`, capacity: '1 … 6 %' }),
    check('rcSheets.e060.v.hoopDia', a.tieDia >= hoopLeast - 1e-9, { clause: special ? '7.10.5.1' : rules.column.hoops, demand: `Ø${fmt(a.tieDia, 0)}`, capacity: `≥ ${fmt(hoopLeast, 1)} mm` }),
    check('rcSheets.v.seisColSo', a.tieSpacing <= so.value + 1e-6, { clause: rules.column.hoops, demand: cm(a.tieSpacing, 1), capacity: `≤ ${cm(so.value, 1)} (Lo = ${cm(lo)})` }),
    ...(special ? [
      check('rcSheets.v.seisColHx', ct.hx <= LEGS_APART.column + 1e-6, { clause: '21.6.4.3', demand: `hx = ${cm(ct.hx, 1)}`, capacity: `≤ ${cm(LEGS_APART.column)}` }),
      check('rcSheets.v.seisColAsh', has.x >= ash.x - 1e-9 && has.y >= ash.y - 1e-9, { clause: '21.6.4.1 (b)', demand: `${fmt(ash.x)} · ${fmt(ash.y)} cm²`, capacity: `${fmt(has.x)} · ${fmt(has.y)} cm²`, ratio: Math.max(ratioOf(ash.x, has.x), ratioOf(ash.y, has.y)) }),
    ] : []),
    check('rcSheets.v.seisColVe', ratio <= 1 + 1e-6, { clause: rules.column.shear, demand: `${fmt(ve.x)} · ${fmt(ve.y)} kN`, capacity: `${fmt(phi.x)} · ${fmt(phi.y)} kN`, ratio }),
  ];
  const k = special ? '1.25·' : '';
  const steps: Step[] = [
    { label: 'rcSheets.e060.s.columnMoments', formula: 'Mn (Pu,min … Pu,max)', value: `${fmt(moments.x)} · ${fmt(moments.y)} kN·m` },
    { label: 'rcSheets.e060.s.capacityShear', formula: `Vu = ${k}2·Mn/ln (${rules.column.shear})`, value: `${fmt(2 * rules.probable * moments.x / d.lu)} · ${fmt(2 * rules.probable * moments.y / d.lu)} kN` },
    ...(special ? [] : [{ label: 'rcSheets.e060.s.amplifiedShear', formula: 'Vu (2.5·CS) (21.4.3 (b))', value: d.amplifiedShear ? `${fmt(d.amplifiedShear.x)} · ${fmt(d.amplifiedShear.y)} kN → ${fmt(ve.x)} · ${fmt(ve.y)} kN` : '—' }]),
    { label: 'rcSheets.s.seisColConf', formula: `Lo = max(b; h; ln/6; 500 mm); So = min(${so.text})`, value: `${cm(lo)} · ${cm(so.value, 1)}` },
    { label: 'rcSheets.e060.s.outside', formula: `s ≤ min(${outside.text}) (${rules.column.outside})`, value: cm(middle, 1) },
    ...(special ? [{ label: 'rcSheets.s.seisColAsh', formula: "Ash ≥ s·bc·f'c/fyh·max(0.3·(Ag/Ach − 1); 0.09)", value: `${fmt(ash.x)} · ${fmt(ash.y)} cm²` }] : []),
  ];
  return {
    checks, steps, ok: checks.every((x) => x.ok), moments,
    confinement: {
      lo, so: so.value, middle, ...(special ? {} : { lapAtFloor: true as const }),
      clauses: { end: rules.column.hoops, middle: `${rules.column.outside}, ${rules.column.shear}`, lap: rules.column.lap, joint: rules.column.joint },
    },
  };
}

/** The hoops of the confined ends as they are searched: the widest spacing first, then a thicker hoop and more crossties, then a bar more a face; the last one reached where none does. */
export function confineColumn21(set: Aci08Set, system: E060System, d: ColumnDemand, c: ColumnContext, start: ColumnAdopted, fmt: Fmt, fits: (a: ColumnAdopted) => boolean): { layout: ColumnAdopted; iterations: number; ok: boolean } {
  const frame = frameOf(system), floor = tieFloorOf(c);
  let bars = start, last = start, iterations = 0;
  for (let more = 0; more <= 2; more++) {
    const thinnest = Math.min(...layoutDias(bars)), hoop = leastHoop(Math.max(...layoutDias(bars)), frame, 'column');
    const ties = tieDiametersOf(c).filter((x) => x >= Math.max(hoop, start.tieDia) - 1e-9);
    const widest = Math.max(floor, roundDown(Math.min(start.tieSpacing || 1, columnHoopSpacing(frame, Math.min(d.b, d.h), thinnest).value) + 1e-9));
    const spacings: number[] = [];
    for (let s = widest; s > floor + 1e-9; s = Math.round((s - 0.025) * 1000) / 1000) spacings.push(s);
    spacings.push(floor);
    const known = new Map<string, { fits: boolean; moments: { x: number; y: number } | null }>();
    for (const tieSpacing of spacings) for (const tieDia of ties) {
      const base = { ...bars, tieDia };
      const plain = confinedTies(d, { ...base, confined: undefined }, c);
      for (const o of confinedOptions(d, base, c)) {
        if (o.x < plain.x || o.y < plain.y) continue;
        const { confined: _was, ...rest } = base;
        const a: ColumnAdopted = { ...rest, tieSpacing, ...(o.x > plain.x || o.y > plain.y ? { confined: o } : {}) };
        const key = `${tieDia}:${o.x}:${o.y}`;
        const state = known.get(key) ?? { fits: fits(a), moments: null };
        if (!known.has(key)) known.set(key, { ...state, moments: state.fits ? largestMoments(d, c, a) : null });
        if (!state.fits) continue;
        iterations++; last = a;
        if (columnChapter21(set, system, d, c, a, fmt, known.get(key)!.moments).checks.every((x) => x.ok || !HOOP_CHECKS.has(x.label))) return { layout: a, iterations, ok: true };
      }
    }
    const next = growSymmetric(d, bars, (side) => side - 2 * (c.cover + bars.tieDia / 1000 + bars.corner / 2000));
    if (!fits(next)) break;
    bars = next;
  }
  return { layout: last, iterations, ok: false };
}

const HOOP_CHECKS = new Set(['rcSheets.v.seisColSo', 'rcSheets.v.seisColAsh', 'rcSheets.v.seisColVe', 'rcSheets.v.seisColHx', 'rcSheets.e060.v.hoopDia']);
