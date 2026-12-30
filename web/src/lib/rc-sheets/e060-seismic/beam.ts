import { aci08Mat, type Aci08Set } from '../aci318-08/basis';
import { beamStrip, minArea } from '../aci318-08/beam-flexure';
import { phiVnOf, shearState } from '../aci318-08/beam-shear';
import { stripAtAxial } from '../aci318-08/section';
import { barArea, faceLayout, groupsArea } from '../bars';
import type { Fmt } from '../format';
import { COLUMN_BAR } from '../beam-line';
import { extentOf } from '../support-end';
import type { BeamContext, BeamDemand } from '../beam-row';
import { check, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type Step } from '../types';
import { FC_RANGE, FRAME_RULES, LEGS_APART, beamHoopSpacing, concreteAllowed, frameOf, leastHoop, type E060System } from './rules';

export interface Side { top: BarGroup[]; bottom: BarGroup[] }
type Sections = Record<'start' | 'span' | 'end', Side>;

/** Mn of a face with no axial force, kN·m. */
export function nominalMoment(d: BeamDemand, c: BeamContext, set: Aci08Set, side: Side, sagging: boolean, sd: number): number {
  const s = beamStrip(d, c, sagging ? side.bottom : side.top, sagging ? side.top : side.bottom, sd, sagging);
  return Math.max(0, stripAtAxial(s.strip, aci08Mat(c.mat, set), 0)?.m ?? 0);
}

/** 21.5.2.1 and 21.4.4.1: the steel of 10.5 in both faces all along the beam, 10.5.3 aside; the section and face nearest to it or furthest under, cm². */
export function continuousSteel(d: BeamDemand, c: BeamContext, set: Aci08Set, sections: Sections, sd: number) {
  const t = aci08Mat(c.mat, set);
  return Object.values(sections).flatMap((s) => (['bottom', 'top'] as const).map((face) => {
    const has = groupsArea(s[face]), need = minArea(t, d, d.h - faceLayout(s[face], d.b, c.cover, sd).centroidFromFace, face === 'bottom' ? 'pos' : 'neg');
    return { face, has, need };
  })).reduce((worst, x) => (x.has - x.need < worst.has - worst.need ? x : worst));
}

/** 21.5.2.2 and 21.4.4.3: sagging over hogging at each face, and a quarter of the faces' largest everywhere; `more` is the steel short of it, cm². */
export function faceStrengths(d: BeamDemand, c: BeamContext, set: Aci08Set, sections: Sections, sd: number, share: number) {
  const list = [sections.start, sections.span, sections.end].map((s) => ({ s, pos: nominalMoment(d, c, set, s, true, sd), neg: nominalMoment(d, c, set, s, false, sd) }));
  const ends = [list[0]!, list[2]!];
  const maxEnd = Math.max(...ends.flatMap((x) => [x.pos, x.neg])), minAny = Math.min(...list.flatMap((x) => [x.pos, x.neg]));
  const more = { top: 0, bottom: 0 };
  for (const x of list) {
    const asks = { bottom: Math.max(0.25 * maxEnd, ends.includes(x) ? share * x.neg : 0), top: 0.25 * maxEnd };
    for (const face of ['bottom', 'top'] as const) {
      const has = face === 'bottom' ? x.pos : x.neg;
      if (has > 0 && asks[face] > has) more[face] = Math.max(more[face], groupsArea(x.s[face]) * (asks[face] / has - 1));
    }
  }
  const least = continuousSteel(d, c, set, sections, sd);
  more[least.face] = Math.max(more[least.face], least.need - least.has);
  return { ends, maxEnd, minAny, least, quarterOk: maxEnd > 0 && minAny >= 0.25 * maxEnd - 1e-9, halfOk: ends.every((x) => x.pos >= share * x.neg - 1e-9), more };
}

/** 21.5.4.1 and 21.4.3: the end moments of either direction over the clear span, with the gravity shear; where 21.4.3 (b) is known, the lesser of the two. */
export function capacityShear(ends: ReadonlyArray<{ pos: number; neg: number }>, probable: number, ln: number, vg: number, amplified?: number) {
  const [i, j] = ends as [{ pos: number; neg: number }, { pos: number; neg: number }];
  const sway = probable * Math.max(i.neg + j.pos, i.pos + j.neg) / ln, own = sway + vg;
  const byLoads = amplified !== undefined && amplified < own;
  return { sway, own, ve: byLoads ? amplified : own, byLoads };
}

const endBars = (s: Side) => [...s.top, ...s.bottom].filter((g) => g.count > 0).map((g) => g.dia);

export function beamChapter21(set: Aci08Set, system: E060System, d: BeamDemand, c: BeamContext, a: BeamAdopted, at: (s: 'start' | 'span' | 'end') => Side, fmt: Fmt) {
  const frame = frameOf(system), rules = FRAME_RULES[frame], special = frame === 'special';
  const t = aci08Mat(c.mat, set), sd = a.stirrups.dia;
  const sections: Sections = { start: at('start'), span: at('span'), end: at('end') };
  const faces = faceStrengths(d, c, set, sections, sd, rules.faceShare);
  const depthOf = (g: BarGroup[]) => d.h - faceLayout(g, d.b, c.cover, sd).centroidFromFace;
  const depth = Math.min(...[sections.start, sections.end].flatMap((s) => [depthOf(s.top), depthOf(s.bottom)]));
  const ln = Math.max(1e-6, d.length - (d.faces ? d.faces.start + d.faces.end : (d.supportHalf?.start ?? 0) + (d.supportHalf?.end ?? 0)));
  const vg = d.gravityShear ?? NaN;
  const amplified = special ? undefined : d.amplifiedShear;
  const v = capacityShear(faces.ends, rules.probable, ln, vg, amplified);
  const sh = shearState(t, d.b, depth, v.ve, 0, d.b * d.h), phiVn = phiVnOf(t, sh, a.stirrups);
  const bars = [...endBars(sections.start), ...endBars(sections.end)], thinnest = Math.min(99, ...bars), thickest = Math.max(0, ...bars);
  const hoops = beamHoopSpacing(frame, depth, thinnest, sd);
  const byShear = sh.avReq > 1e-9 ? a.stirrups.legs * barArea(sd) / sh.avReq : Infinity;
  const sZone = Math.min(hoops.value, byShear), hoopLeast = leastHoop(thickest, frame, 'beam');
  const apart = a.stirrups.legs > 1 ? (d.b - 2 * c.cover - sd / 1000) / (a.stirrups.legs - 1) : Infinity;
  const rho = Math.max(...Object.values(sections).flatMap((s) => [groupsArea(s.top) / depthOf(s.top), groupsArea(s.bottom) / depthOf(s.bottom)])) * 1e-4 / d.b;
  const widest = widthLimit(d), through = throughJoint(d);
  const cm = (x: number) => `${fmt(x * 100, 0)} cm`;
  const checks: CheckLine[] = [
    check('rcSheets.v.seisBeamVe', Number.isFinite(v.ve) && v.ve <= phiVn + 1e-6, { clause: rules.beam.shear, demand: Number.isFinite(v.ve) ? `Vu = ${fmt(v.ve)} kN` : 'Vg —', capacity: `${fmt(phiVn)} kN`, ratio: Number.isFinite(v.ve) ? ratioOf(v.ve, phiVn) : Infinity }),
    check('rcSheets.v.seisBeamHoops', a.stirrups.spacing <= sZone + 1e-6, { clause: rules.beam.hoops, demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(sZone * 100, 1)} cm (2h = ${cm(2 * d.h)})` }),
    check('rcSheets.e060.v.hoopDia', sd >= hoopLeast - 1e-9, { clause: rules.beam.hoops, demand: `Ø${fmt(sd, 0)}`, capacity: `≥ ${fmt(hoopLeast, 1)} mm` }),
    check(special ? 'rcSheets.v.seisBeamHalf' : 'rcSheets.e060.v.beamThird', faces.halfOk, { clause: rules.beam.faces }),
    check('rcSheets.v.seisBeamQuarter', faces.quarterOk, { clause: rules.beam.faces, demand: `${fmt(faces.minAny)} kN·m`, capacity: `≥ ${fmt(0.25 * faces.maxEnd)} kN·m` }),
    check('rcSheets.e060.v.continuous', faces.least.has >= faces.least.need * (1 - 1e-3) - 1e-6, { clause: rules.beam.least, demand: `${faces.least.face === 'bottom' ? '↓' : '↑'} ${fmt(faces.least.has)} cm²`, capacity: `≥ ${fmt(faces.least.need)} cm² (10.5)`, ratio: ratioOf(faces.least.need, faces.least.has) }),
    check('rcSheets.e060.v.concrete', concreteAllowed(c.mat.fc), { clause: '21.3.2', demand: `f'c = ${fmt(c.mat.fc, 0)} MPa`, capacity: `${FC_RANGE.min} … ${FC_RANGE.max} MPa` }),
    ...(special ? [
      ...(Number.isFinite(through) ? [check('rcSheets.e060.v.jointDepth', thickest <= through + 1e-9, { clause: '21.7.2.4', demand: `20·db = ${cm(0.02 * thickest)}`, capacity: cm(through * 0.02), ratio: ratioOf(thickest, through) })] : []),
      check('rcSheets.v.seisBeamRho', rho <= 0.025 + 1e-9, { clause: '21.5.2.1', demand: `${fmt(rho * 100, 2)} %`, capacity: '≤ 2.5 %' }),
      check('rcSheets.e060.v.legs', apart <= LEGS_APART.beam + 1e-6, { clause: '21.5.3.3', demand: cm(apart), capacity: `≤ ${cm(LEGS_APART.beam)}` }),
      check('rcSheets.v.seisBeamDims', ln >= 4 * d.h - 1e-9 && d.b >= Math.max(0.25 * d.h, 0.25) - 1e-9 && d.b <= widest + 1e-9, {
        clause: '21.5.1.2, 21.5.1.3, 21.5.1.4', demand: `ln = ${fmt(ln)} m · bw = ${cm(d.b)}`,
        capacity: `ln ≥ 4h = ${fmt(4 * d.h)} m · ${cm(Math.max(0.25 * d.h, 0.25))} ≤ bw${Number.isFinite(widest) ? ` ≤ ${cm(widest)}` : ''}`,
      }),
    ] : []),
  ];
  const k = special ? '1.25·' : '';
  const steps: Step[] = [
    { label: 'rcSheets.e060.s.endMoments', formula: `Mn⁻ · Mn⁺ (${rules.beam.faces})`, value: faces.ends.map((x) => `${fmt(x.neg)} · ${fmt(x.pos)}`).join(' | ') + ' kN·m' },
    { label: 'rcSheets.e060.s.capacityShear', formula: `Vu = ${k}(Mn,i + Mn,j)/ln + Vg (${rules.beam.shear})`, value: `${fmt(v.sway)} + ${fmt(vg)} = ${fmt(v.own)} kN`, ...(Number.isFinite(v.own) ? {} : { ok: false }) },
    ...(special ? [] : [{ label: 'rcSheets.e060.s.amplifiedShear', formula: 'Vu (2.5·CS) (21.4.3 (b))', value: amplified === undefined ? '—' : `${fmt(amplified)} kN → ${fmt(v.ve)} kN` }]),
    { label: 'rcSheets.v.seisBeamHoops', formula: `s ≤ min(${hoops.text})`, value: `${fmt(hoops.value * 100, 1)} cm` },
  ];
  return {
    checks, steps, sZone, ve: v.ve, vg, ln, veCapped: sh.vu / set.phiShear - sh.vc > sh.vsMax + 1e-9, more: faces.more,
    quarterOk: faces.quarterOk, halfOk: faces.halfOk,
  };
}

/** 21.7.2.4: the thickest bar that runs through the columns the beam continues past, mm: a twentieth of their side along it. */
export function throughJoint(d: Pick<BeamDemand, 'ends' | 'line'>): number {
  const at = d.line, past = { start: !!at && at.index > 0, end: !!at && at.index < at.spans - 1 };
  const sides = (['start', 'end'] as const).flatMap((k) => { const e = d.ends?.[k]; return past[k] && e?.kind === 'column' && !e.wall && extentOf(e) > 0 ? [extentOf(e)] : []; });
  return sides.length ? Math.min(...sides) * 1000 / 20 : Infinity;
}

/** The bars a special frame's beams choose from: those of 21.7.2.4, or the thinnest where none is. */
export function jointDiameters(diameters: readonly number[], system: E060System | undefined, beams: ReadonlyArray<Pick<BeamDemand, 'ends' | 'line'>>): number[] {
  if (!system || frameOf(system) !== 'special') return [...diameters];
  const most = Math.min(...beams.map(throughJoint)), kept = diameters.filter((x) => x <= most + 1e-9);
  return kept.length || !diameters.length ? kept : [Math.min(...diameters)];
}

/** The room for the hooks at the columns the line ends in, m (12.5): the bars of a face that hinges there develop fy. */
export function endRoom(beams: ReadonlyArray<Pick<BeamDemand, 'ends' | 'line'>>, cover: number, hoop: number): number {
  const at = (d: Pick<BeamDemand, 'ends' | 'line'> | undefined, k: 'start' | 'end') => { const e = d?.ends?.[k]; return e?.kind === 'column' && extentOf(e) > 0 ? extentOf(e) - cover - hoop / 1000 - COLUMN_BAR : Infinity; };
  const order = [...beams].sort((p, q) => (p.line?.index ?? 0) - (q.line?.index ?? 0));
  return Math.min(at(order[0], 'start'), at(order[order.length - 1], 'end'));
}

/** 21.5.1.4: past each side of its column a beam stands out ¾ of its own depth at most, m. */
export function widthLimit(d: Pick<BeamDemand, 'h' | 'ends' | 'posts'>): number {
  const widths = (['start', 'end'] as const).flatMap((k) => {
    const end = d.ends?.[k], post = d.posts?.[k];
    if (end?.kind !== 'column' || !post || !(extentOf(end) > 0)) return [];
    const along = extentOf(end), across = Math.abs(post.b - along) <= Math.abs(post.h - along) ? post.h : post.b;
    return [across + 1.5 * d.h];
  });
  return widths.length ? Math.min(...widths) : Infinity;
}
