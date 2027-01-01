import { beamCapacityShear, columnCapacityShear, detailedColumnConfinement, hoopSpacingFor, probableColumnMoments } from '../engine/design/seismic/capacity';
import { evaluateBeamSections } from '../engine/codes/argentina/cirsoc201-beam-kernel';
import { extentOf, holds } from './support-end';
import { sectionQuery } from './beam-section-query';
import { faceLayout, groupsArea } from './bars';
import { minFlexuralSteelCm2, shearSqrtFc } from '../engine/codes/argentina/cirsoc201-basis';
import type { Fmt } from './format';
import { layoutDias } from './column-layout';
import { BEAM_BAR_RANGE, check, inRange, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ColumnAdopted, type Step } from './types';

/** Chapter 18 as the project sets it: λo, the probable over nominal strength of the bars. */
export interface Seismic {
  overstrength: number;
  /** A member declared outside the seismic-force-resisting system (§18.14): it keeps its confinement but not the special frame's lap rule. */
  gravity?: true;
  /** Under E.060 chapter 21 in place of chapter 18: the building's lateral system. */
  e060?: import('./e060-seismic/rules').E060System;
  /** Under INPRES-CIRSOC 103 Parte II in place of chapter 18, as the project sets it. */
  inpres?: import('../codes/inpres103/basis').Settings103;
}

/**
 * The bars a special moment frame's beams choose from: those whose 6·db (§18.6.4.4) leaves room for
 * hoops at the closest spacing proposed, `floor` m; the whole list when none does.
 */
export function seismicBeamDiameters(list: readonly number[], floor: number): number[] {
  const own = list.filter((d) => inRange(d, BEAM_BAR_RANGE) && 6 * d / 1000 >= floor - 1e-9);
  return own.length ? [...list.filter((d) => !inRange(d, BEAM_BAR_RANGE)), ...own].sort((p, q) => p - q) : [...list];
}

interface JointBeam { h: number; ends?: { start: SeismicEnd; end: SeismicEnd }; line?: { index: number; spans: number } }

/** The least side along the beam of the columns it continues past, m; Infinity where it passes none. */
export function throughColumn(d: Pick<JointBeam, 'ends' | 'line'>): number {
  const at = d.line, past = { start: !!at && at.index > 0, end: !!at && at.index < at.spans - 1 };
  return Math.min(Infinity, ...(['start', 'end'] as const).flatMap((k) => { const e = d.ends?.[k]; return past[k] && e?.kind === 'column' && !e.wall && extentOf(e) > 0 ? [extentOf(e)] : []; }));
}

/** §18.8.2.3(a), (b): the joint's depth in diameters of the bars through it, 20 for Grade 420 and 26 above it. */
export const jointDiameters = (fy: number): number => (fy > 420 + 1e-9 ? 26 : 20);

/** The bars that fit through the columns their beams continue past, or the thinnest beam bar where none does. */
export function jointBars(list: readonly number[], beams: ReadonlyArray<Pick<JointBeam, 'ends' | 'line'>>, fy: number): number[] {
  const most = Math.min(Infinity, ...beams.map(throughColumn)) * 1000 / jointDiameters(fy), beam = list.filter((x) => inRange(x, BEAM_BAR_RANGE));
  if (beam.every((x) => x <= most + 1e-9)) return [...list];
  const least = Math.min(...beam);
  return list.filter((x) => x <= Math.max(most, least) + 1e-9);
}

/** §18.8.2.3: the column's side along the beam against the bars through it and half the beam's depth; the end nearest to it or furthest under, m. */
export function jointDepth(d: JointBeam, thickest: number, fy: number): { has: number; need: number; text: string } | null {
  const through = throughColumn(d), times = jointDiameters(fy);
  const sides = (['start', 'end'] as const).flatMap((k) => { const e = d.ends?.[k]; return e?.kind === 'column' && !e.wall && extentOf(e) > 0 ? [extentOf(e)] : []; });
  const list = [
    ...(Number.isFinite(through) ? [{ has: through, need: times * thickest / 1000, text: `${times}·db` }] : []),
    ...(sides.length ? [{ has: Math.min(...sides), need: d.h / 2, text: 'h/2' }] : []),
  ];
  return list.length ? list.reduce((w, x) => (x.need / x.has > w.need / w.has ? x : w)) : null;
}

interface BeamSide { top: BarGroup[]; bottom: BarGroup[] }

/** §18.6.3.1: the steel of §9.6.1.2 in both faces all along the beam, §9.6.1.3 aside; the section and face nearest to it or furthest under, cm². */
function continuousSteel(d: SeismicSection, c: SeismicMaterial, stirrupDia: number, sections: BeamSide[]) {
  return sections.flatMap((s) => (['bottom', 'top'] as const).map((face) => {
    const depth = d.h - faceLayout(s[face], d.b, c.cover, stirrupDia).centroidFromFace;
    return { face, has: groupsArea(s[face]), need: minFlexuralSteelCm2(c.mat.fc, c.mat.fy, d.b, depth) };
  })).reduce((w, x) => (x.has - x.need < w.has - w.need ? x : w));
}

type SeismicSection = { b: number; h: number; flange?: { bf: number; hf: number } };
type SeismicMaterial = { mat: { fc: number; fy: number }; cover: number };

export function faceRule(d: SeismicSection, c: SeismicMaterial, stirrupDia: number, S: BeamSide, M: BeamSide, E: BeamSide) {
  const sections = [S, M, E];
  const queries = sections.flatMap(s => [
    sectionQuery(c, d, s.bottom, s.top, stirrupDia, 0, undefined, true),
    sectionQuery(c, d, s.top, s.bottom, stirrupDia),
  ]);
  const answers = evaluateBeamSections(queries);
  const moments = queries.map((_, i) => {
    const r = answers?.[i];
    return r?.flexureValid && r.phi > 0 ? r.phiMn / (1000 * r.phi) : NaN;
  });
  const maxEnd = Math.max(moments[0]!, moments[1]!, moments[4]!, moments[5]!);
  const minAny = Math.min(...moments);
  const halfOk = moments[0]! >= 0.5 * moments[1]! && moments[4]! >= 0.5 * moments[5]!;
  const more = { top: 0, bottom: 0 };
  for (const [i, section] of sections.entries()) {
    for (const face of ['bottom', 'top'] as const) {
      const available = moments[2 * i + (face === 'bottom' ? 0 : 1)]!;
      const target = Math.max(0.25 * maxEnd, face === 'bottom' && i !== 1 ? 0.5 * moments[2 * i + 1]! : 0);
      if (available > 0 && target > available) more[face] = Math.max(more[face], groupsArea(section[face]) * (target / available - 1));
    }
  }
  const least = continuousSteel(d, c, stirrupDia, sections);
  more[least.face] = Math.max(more[least.face], least.need - least.has);
  return { least, maxEnd, minAny, quarterOk: minAny >= 0.25 * maxEnd && maxEnd > 0, halfOk, more };
}

/** Gravity shear at the ends: the largest of the combinations with no earthquake case; NaN, failing the Ve check, when every combination has one. */
function gravityShear(combos: Array<{ seismic?: boolean; v: number }>): number {
  const g = combos.filter((k) => !k.seismic);
  return g.length ? Math.max(...g.map((k) => k.v)) : NaN;
}

type SeismicEnd = { kind: string; half: number; outer?: number; wall?: true };
type SeismicPost = { b: number; h: number };

/**
 * ACI 318-19 and CIRSOC 201-2025 §18.6.2.1: a special frame's beam spans at least 4d clear, is no
 * narrower than min(0.3h; 250 mm), and stands out past a column it frames into by no more than
 * min(c2; 0.75·c1) each side, c1 the column along the beam and c2 across it. A flat beam is where
 * the last two bind.
 */
export function beamDimensionLimits(d: { b: number; h: number; ends?: { start: SeismicEnd; end: SeismicEnd }; posts?: { start?: SeismicPost; end?: SeismicPost } }, ln: number, dEff: number) {
  const widest = (['start', 'end'] as const).flatMap((k) => {
    const end = d.ends?.[k], post = d.posts?.[k];
    if (end?.kind !== 'column' || !post || !holds(end)) return [];
    const c1 = extentOf(end), c2 = Math.abs(post.b - c1) <= Math.abs(post.h - c1) ? post.h : post.b;
    return [c2 + 2 * Math.min(c2, 0.75 * c1)];
  });
  const bMin = Math.min(0.3 * d.h, 0.25), bMax = widest.length ? Math.min(...widest) : Infinity;
  return { ok: ln >= 4 * dEff - 1e-9 && d.b >= bMin - 1e-9 && d.b <= bMax + 1e-9, ln, dEff, bMin, bMax };
}

export function beamSeismic(
  d: SeismicSection & Pick<JointBeam, 'line'> & { length: number; faces?: { start: number; end: number }; combos: Array<{ seismic?: boolean; v: number }>; vu: { value: number }; gravityShear?: number; ends?: { start: SeismicEnd; end: SeismicEnd }; posts?: { start?: SeismicPost; end?: SeismicPost }; coupling?: true },
  c: { mat: { fc: number; fy: number }; cover: number; overstrength: number },
  a: BeamAdopted, at: (s: 'start' | 'span' | 'end') => BeamSide, fmt: Fmt,
): { checks: CheckLine[]; steps: Step[]; sZone: number; ve: number; vg: number; ln: number; veCapped: boolean; more: { top: number; bottom: number } } {
  const sd = a.stirrups.dia;
  const S = at('start'), E = at('end'), M = at('span');
  const area = (g: BarGroup[]) => groupsArea(g);
  const endSteel = (x: BeamSide) => ({
    top: area(x.top), bottom: area(x.bottom),
    depth: { top: faceLayout(x.top, d.b, c.cover, sd).centroidFromFace, bottom: faceLayout(x.bottom, d.b, c.cover, sd).centroidFromFace },
  });
  const dEff = d.h - faceLayout(S.bottom, d.b, c.cover, sd).centroidFromFace;
  const dPrime = faceLayout(S.top, d.b, c.cover, sd).centroidFromFace;
  const ln = Math.max(0, d.length - (d.faces ? d.faces.start + d.faces.end : 0));
  const dbMin = Math.min(...[...S.top, ...S.bottom, ...E.top, ...E.bottom].filter((g) => g.count > 0).map((g) => g.dia), 99);
  const vg = d.gravityShear ?? gravityShear(d.combos);
  const cap = beamCapacityShear({
    b: d.b, h: d.h, d: dEff, dPrime, fc: c.mat.fc, fy: c.mat.fy, fyt: c.mat.fy,
    ends: [endSteel(S), endSteel(E)],
    ln, vg: [vg, vg], hoops: { diameter: sd, legs: a.stirrups.legs, spacing: a.stirrups.spacing, length: 2 * d.h }, longMinDiaMm: dbMin, overstrength: c.overstrength,
  });
  const sVe = Number.isNaN(cap.ve) ? undefined : hoopSpacingFor(cap.ve, cap.vcZero, d.b, dEff, c.mat.fc, c.mat.fy, sd, a.stirrups.legs);
  const veCapped = cap.ve / 0.75 - (cap.vcZero ? 0 : 0.17 * shearSqrtFc(c.mat.fc) * d.b * dEff * 1000) > 0.66 * Math.sqrt(c.mat.fc) * d.b * dEff * 1000;
  const sZone = Math.min(cap.hoops.spacing, sVe ?? cap.hoops.spacing);
  const { least, maxEnd, minAny, quarterOk, halfOk, more } = faceRule(d, c, sd, S, M, E);
  const rho = Math.max(...[S, M, E].flatMap((x) => [area(x.top), area(x.bottom)])) * 1e-4 / (d.b * dEff);
  const rhoMax = c.mat.fy > 420 + 1e-9 ? 0.02 : 0.025;
  const joint = jointDepth(d, Math.max(0, ...[S, E].flatMap((x) => [...x.top, ...x.bottom]).filter((g) => g.count > 0).map((g) => g.dia)), c.mat.fy);
  const dims = beamDimensionLimits(d, ln, dEff);
  const cm = (v: number) => `${fmt(v * 100, 0)} cm`;
  return {
    more,
    sZone, ve: cap.ve, vg, ln, veCapped,
    checks: [
      check('rcSheets.v.seisBeamVe', cap.utilization <= 1 + 1e-6, { clause: '§18.6.5', demand: `Ve = ${fmt(cap.ve)} kN`, capacity: `${fmt(cap.phiVn)} kN`, ratio: cap.utilization }),
      check('rcSheets.v.seisBeamHoops', a.stirrups.spacing <= sZone + 1e-6, { clause: '§18.6.4.4', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(sZone * 100, 1)} cm (2h = ${fmt(2 * d.h * 100, 0)} cm)` }),
      check('rcSheets.v.seisBeamHalf', halfOk, { clause: '§18.6.3.2' }),
      check('rcSheets.v.seisBeamQuarter', quarterOk, { clause: '§18.6.3.2', demand: `${fmt(minAny)} kN·m`, capacity: `≥ ${fmt(0.25 * maxEnd)} kN·m` }),
      check('rcSheets.e060.v.continuous', least.has >= least.need * (1 - 1e-3) - 1e-6, { clause: '§18.6.3.1', demand: `${least.face === 'bottom' ? '↓' : '↑'} ${fmt(least.has)} cm²`, capacity: `≥ ${fmt(least.need)} cm² (§9.6.1.2)`, ratio: ratioOf(least.need, least.has) }),
      check('rcSheets.v.seisBeamRho', rho <= rhoMax + 1e-9, { clause: '§18.6.3.1', demand: `${fmt(rho * 100, 2)} %`, capacity: `≤ ${fmt(rhoMax * 100, 1)} %` }),
      ...(joint ? [check('rcSheets.v.seisJointDepth', joint.has >= joint.need - 1e-9, { clause: '§18.8.2.3', demand: `${joint.text} = ${cm(joint.need)}`, capacity: cm(joint.has), ratio: ratioOf(joint.need, joint.has) })] : []),
      ...(d.coupling ? [] : [check('rcSheets.v.seisBeamDims', dims.ok, { clause: '§18.6.2.1', demand: `ln = ${fmt(ln)} m · bw = ${cm(d.b)}`, capacity: `ln ≥ 4d = ${fmt(4 * dEff)} m · ${cm(dims.bMin)} ≤ bw${Number.isFinite(dims.bMax) ? ` ≤ c2 + 2·min(c2; 0,75c1) = ${cm(dims.bMax)}` : ''}` })]),
    ],
    steps: [
      { label: 'rcSheets.s.seisMpr', formula: `Mpr = Mn(${fmt(c.overstrength)}·fy), φ = 1`, value: `${fmt(cap.mprNeg[0])} · ${fmt(cap.mprPos[1])} kN·m` },
      { label: 'rcSheets.s.seisVe', formula: 'Ve = (Mpr,i + Mpr,j)/ln + Vg', value: `(${fmt(Math.max(cap.mprNeg[0] + cap.mprPos[1], cap.mprPos[0] + cap.mprNeg[1]))})/${fmt(ln)} + ${fmt(vg)} = ${fmt(cap.ve)} kN${cap.vcZero ? ' (Vc = 0)' : ''}` },
      { label: 'rcSheets.s.seisZone', formula: 's ≤ min(d/4; 6·db; 150 mm) @ 2h', value: `${fmt(sZone * 100, 1)} cm` },
    ],
  };
}

/** The hoop's legs across each side in the confinement zones: the crossties `x` across h (for the bars along b) and `y` across b, the largest spacing hx between held bars, m, and the perimeter bars held. */
interface ColumnAxialCase {
  pu: number;
  puMin?: number;
  axialRange?: { min: number; max: number };
}

export function columnAxialRange(cases: readonly ColumnAxialCase[]): { min: number; max: number } | undefined {
  let min = Infinity, max = -Infinity;
  for (const c of cases) {
    const lowerEnd = c.puMin ?? c.pu;
    const range = c.axialRange ?? { min: lowerEnd, max: c.pu };
    if (![lowerEnd, c.pu, range.min, range.max].every(Number.isFinite) || lowerEnd > c.pu || range.min > range.max) return;
    min = Math.min(min, lowerEnd, range.min);
    max = Math.max(max, c.pu, range.max);
  }
  return min <= max ? { min, max } : undefined;
}

export interface ConfinedTies { x: number; y: number; hx: number; held: number; perimeter: number }

/** §18.7.5 as the adopted hoops meet it: lo, so and Ash at the spacing in lo, with Table 18.7.5.4 (c) above 0.3·Ag·f'c. */
export function columnConfinementOf(
  d: { b: number; h: number; lu: number; cases: ColumnAxialCase[] }, c: { mat: { fc: number; fy: number }; cover: number },
  a: ColumnAdopted, ct: ConfinedTies,
) {
  const longMin = Math.min(...layoutDias(a));
  const pu = columnAxialRange(d.cases)?.max ?? NaN;
  return detailedColumnConfinement({ b: d.b, h: d.h, cover: c.cover, lu: d.lu, fc: c.mat.fc, fyt: c.mat.fy, longMinDiaMm: longMin, tieDiaMm: a.tieDia, legsB: 2 + ct.x, legsH: 2 + ct.y, hx: ct.hx, provided: { length: Math.max(d.b, d.h, d.lu / 6, 0.45), spacing: a.tieSpacing }, pu, nl: ct.held });
}

/** Of the two faces across `axis`, the lesser distance from the centroid to the area centroid of the face's outer row: the bars within one diameter of the outermost. */
export function outerRow(bars: ReadonlyArray<{ x: number; y: number; area: number }>, axis: 'x' | 'y'): number {
  const face = (sign: 1 | -1) => {
    const at = bars.map((q) => ({ c: sign * q[axis], a: q.area, dia: Math.sqrt((4 * q.area) / Math.PI) }));
    const reach = Math.max(...at.map((q) => q.c)), row = at.filter((q) => q.c >= reach - q.dia - 1e-9);
    return row.reduce((t, q) => t + q.a * q.c, 0) / row.reduce((t, q) => t + q.a, 0);
  };
  return Math.min(face(1), face(-1));
}

export function columnSeismic(
  d: { b: number; h: number; lu: number; cases: Array<ColumnAxialCase & { vx?: number; vy?: number }> },
  c: { mat: { fc: number; fy: number }; cover: number; overstrength: number },
  a: ColumnAdopted, bars: Array<{ x: number; y: number; area: number }>, ct: ConfinedTies, fmt: Fmt, probable?: { x: number; y: number },
): { checks: CheckLine[]; steps: Step[] } & ({ so: number; lo: number; mpr: { x: number; y: number } } | { mpr?: undefined }) {
  const minDim = Math.min(d.b, d.h), Ag = d.b * d.h;
  const area = bars.reduce((s, b) => s + b.area, 0);
  const rho = area / Ag;
  const axial = columnAxialRange(d.cases);
  if (!axial) return { checks: [check('seisDes.issue.confinementUnassessed', false)], steps: [] };
  const conf = columnConfinementOf(d, c, a, ct);
  const puMax = Math.max(0, axial.max);
  const outline = { kind: 'rect' as const, b: d.b, h: d.h };
  const { x: mprX, y: mprY } = probable ?? probableColumnMoments(outline, bars, c.mat.fc, c.overstrength * c.mat.fy, axial);
  const ties = (legs: number) => ({ diameter: a.tieDia, legs, spacing: a.tieSpacing });
  const vx = Math.max(0, ...d.cases.map((k) => k.vx ?? 0)), vy = Math.max(0, ...d.cases.map((k) => k.vy ?? 0));
  const shX = columnCapacityShear({ b: d.b, h: d.h, d: d.h / 2 + outerRow(bars, 'y'), fc: c.mat.fc, fyt: c.mat.fy, mpr: [mprX, mprX], lu: d.lu, vu: vx, pu: puMax, ties: ties(2 + ct.x) });
  const shY = columnCapacityShear({ b: d.h, h: d.b, d: d.b / 2 + outerRow(bars, 'x'), fc: c.mat.fc, fyt: c.mat.fy, mpr: [mprY, mprY], lu: d.lu, vu: vy, pu: puMax, ties: ties(2 + ct.y) });
  const allHeld = !conf.high || ct.held >= ct.perimeter;
  return {
    so: conf.so, lo: conf.lo, mpr: { x: mprX, y: mprY },
    checks: [
      check('rcSheets.v.seisColDim', minDim >= 0.3 - 1e-9 && minDim / Math.max(d.b, d.h) >= 0.4 - 1e-9, { clause: '§18.7.2.1', demand: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm`, capacity: '≥ 30 cm; ≥ 0.4' }),
      check('rcSheets.v.seisColRho', rho >= 0.01 - 1e-9 && rho <= 0.06 + 1e-9, { clause: '§18.7.4.1', demand: `${fmt(rho * 100, 2)} %`, capacity: '1 … 6 %' }),
      check('rcSheets.v.seisColHx', ct.hx <= conf.hxMax + 1e-6 && allHeld, { clause: '§18.7.5.2', demand: `hx = ${fmt(ct.hx * 100, 1)} cm${conf.high ? ` · ${ct.held}/${ct.perimeter}` : ''}`, capacity: `≤ ${fmt(conf.hxMax * 100, 0)} cm${conf.high ? ` · ${ct.perimeter}/${ct.perimeter}` : ''}`, ratio: ct.hx / conf.hxMax }),
      check('rcSheets.v.seisColSo', a.tieSpacing <= conf.so + 1e-6, { clause: '§18.7.5.3', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `≤ ${fmt(conf.so * 100, 1)} cm (lo = ${fmt(conf.lo * 100, 0)} cm)` }),
      check('rcSheets.v.seisColAsh', conf.ashOk, { clause: '§18.7.5.4', demand: `${fmt(conf.ashRequired.acrossB)} · ${fmt(conf.ashRequired.acrossH)} cm²`, capacity: `${2 + ct.x} · ${2 + ct.y} Ø${a.tieDia} c/${fmt(a.tieSpacing * 100, 1)} = ${fmt(conf.ashProvided.acrossB)} · ${fmt(conf.ashProvided.acrossH)} cm²`, ratio: Math.max(ratioOf(conf.ashRequired.acrossB, conf.ashProvided.acrossB), ratioOf(conf.ashRequired.acrossH, conf.ashProvided.acrossH)) }),
      check('rcSheets.v.seisColVe', shX.utilization <= 1 + 1e-6 && shY.utilization <= 1 + 1e-6, { clause: '§18.7.6', demand: `${fmt(shX.ve)} · ${fmt(shY.ve)} kN`, capacity: `${fmt(shX.phiVn)} · ${fmt(shY.phiVn)} kN`, ratio: Math.max(shX.utilization, shY.utilization) }),
    ],
    steps: [
      { label: 'rcSheets.s.seisColMpr', formula: `Mpr = Mn(${fmt(c.overstrength)}·fy; Pu,max)`, value: `${fmt(mprX)} · ${fmt(mprY)} kN·m` },
      { label: 'rcSheets.s.seisColConf', formula: 'lo = max(b; h; lu/6; 450 mm); so; Ash', value: `${fmt(conf.lo * 100, 0)} cm · ${fmt(conf.so * 100, 1)} cm` },
      { label: 'rcSheets.s.seisColAsh', formula: `Ash/(s·bc) ≥ max(0.3·(Ag/Ach − 1)·f'c/fyt; 0.09·f'c/fyt${conf.high ? '; 0.2·kf·kn·Pu/(fyt·Ach)' : ''})`, value: `${2 + ct.x} · ${2 + ct.y} Ø${a.tieDia} c/${fmt(a.tieSpacing * 100, 1)} cm` },
    ],
  };
}
