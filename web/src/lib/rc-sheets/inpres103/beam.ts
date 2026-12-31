import { OVERSTRENGTH_103, bucklingLeg, clauses103, concreteRange, leastOf, limitedMost, stirrupShear, type Settings103 } from '../../codes/inpres103/basis';
import { BEAM_HOOPS_103, RUN_103, beamHoops103, beamRhoLeast, beamRhoMost, beamShearMost, beamSlenderness, beamVc, compressionShare, diagonalFrom, elasticShear, shearToResist, slabReach, swayShear, throughBar, widestWeb } from '../../codes/inpres103/beam';
import { probableMoment } from '../../engine/design/seismic/capacity';
import { barArea, faceLayout, groupsArea, roundDown } from '../bars';
import type { LineSeismic } from '../beam-line';
import type { BeamContext, BeamDemand } from '../beam-row';
import type { Fmt } from '../format';
import { throughColumn } from '../seismic';
import { extentOf } from '../support-end';
import { BEAM_BAR_RANGE, check, inRange, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type Step } from '../types';
import { anchors103 } from './anchor';
import { barsPerLeg, spreadLegs } from './steel';
import type { EndMoments, SlabSteel } from './types';

interface Side { top: BarGroup[]; bottom: BarGroup[] }
type At = (s: 'start' | 'span' | 'end') => Side;
type Beam = BeamDemand;
type Ctx = Pick<BeamContext, 'mat' | 'cover' | 'aggregate' | 'slabSteel'>;

const HELD = 0.02;
const settingsOf = (c: BeamContext): Settings103 => c.seismic!.inpres!;
const live = (g: readonly BarGroup[]) => g.filter((x) => x.count > 0);
const cantilever = (d: Beam) => d.ends?.start.kind === 'free' || d.ends?.end.kind === 'free';
const flanged = (d: Beam) => !!d.slabs?.length;

export function clearSpan(d: Beam): number {
  const off = d.supportHalf ?? d.faces;
  return Math.max(0.1, d.length - (off ? off.start + off.end : 0));
}

function depthsOf(d: Beam, c: Ctx, s: Side, sd: number) {
  const at = (g: BarGroup[]) => faceLayout(g, d.b, c.cover, sd).centroidFromFace;
  return { top: at(s.top), bottom: at(s.bottom) };
}

/** The slab's bars that pull with the web, cm², and how far under the top they lie, m. */
export function slabPull(d: Pick<Beam, 'b' | 'h' | 'length'>, e: Settings103['edition'], bars: readonly SlabSteel[] | undefined): { area: number; depth: number } {
  const list = (bars ?? []).map((s) => ({ area: slabReach(e, { b: d.b, h: d.h, lb: d.length }, s) * s.perMetre, depth: s.depth }));
  const area = list.reduce((t, s) => t + s.area, 0);
  return { area, depth: area > 0 ? list.reduce((t, s) => t + s.area * s.depth, 0) / area : 0 };
}

/** Mn of a section, kN·m, the slab's bars counted in tension where `slab` gives them. */
export function nominal103(d: Beam, c: Ctx, s: Side, sd: number, slab?: { area: number; depth: number }): { neg: number; pos: number } {
  const at = depthsOf(d, c, s, sd), top = groupsArea(s.top), bottom = groupsArea(s.bottom), pull = top + (slab?.area ?? 0);
  const deep = pull > 0 ? (top * at.top + (slab?.area ?? 0) * (slab?.depth ?? 0)) / pull : at.top;
  return {
    neg: probableMoment(d.b, d.h - deep, at.bottom, c.mat.fc, c.mat.fy, 1, pull, bottom),
    pos: probableMoment(d.b, d.h - at.bottom, at.top, c.mat.fc, c.mat.fy, 1, bottom, top),
  };
}

/** The ends of a span the earthquake bends, where alone a hinge can form: a tip, a hinged end or a beam's soft support takes next to none of it. */
export function hingeEnds(d: Pick<Beam, 'inpres' | 'ends'>): Record<'start' | 'end', boolean> {
  if (cantilever(d as Beam)) return { start: false, end: false };
  const most = (k: 'start' | 'end') => Math.max(0, ...(d.inpres?.quake[k] ?? []).map(Math.abs)), start = most('start'), end = most('end');
  if (!d.inpres?.quake.start.length) return { start: true, end: true };
  return { start: start > HELD * Math.max(start, end), end: end > HELD * Math.max(start, end) };
}

/** Mo at the columns' faces, kN·m. */
export function overstrength103(d: Beam, c: Ctx, at: At, sd: number, s: Settings103): EndMoments {
  const slab = slabPull(d, s.edition, c.slabSteel?.[d.key]);
  const end = (k: 'start' | 'end') => { const m = nominal103(d, c, at(k), sd, slab); return { neg: OVERSTRENGTH_103 * m.neg, pos: OVERSTRENGTH_103 * m.pos }; };
  return { start: end('start'), end: end('end') };
}

/** The steel the edition asks of each face, and what each is short of, cm². */
export function faces103(d: Beam, c: BeamContext, sd: number, at: At) {
  const s = settingsOf(c), share = compressionShare(s.ductility), t = flanged(d), over = cantilever(d);
  const list = (['start', 'span', 'end'] as const).map((k) => {
    const side = at(k), depth = depthsOf(d, c, side, sd);
    return { end: k !== 'span', side, top: groupsArea(side.top), bottom: groupsArea(side.bottom), dTop: d.h - depth.top, dBottom: d.h - depth.bottom };
  });
  const least = (face: 'top' | 'bottom', depth: number) => beamRhoLeast(s.edition, c.mat.fc, c.mat.fy, face === 'top' ? { flangeInTension: t, cantilever: over } : {}) * d.b * depth * 1e4;
  const longest = Math.max(...list.filter((x) => x.end).map((x) => x.top));
  const more = { top: 0, bottom: 0 };
  let half = { has: Infinity, need: 0 }, run = { has: Infinity, need: 0 }, rho = { face: 'top' as 'top' | 'bottom', has: Infinity, need: 0 }, thin = false;
  for (const x of list) {
    const asks = {
      bottom: Math.max(x.end ? share * x.top : 0, RUN_103.area),
      top: Math.max(x.end && !t ? share * x.bottom : 0, RUN_103.share * longest, RUN_103.area),
    };
    const minimum = { top: least('top', x.dTop), bottom: least('bottom', x.dBottom) };
    for (const face of ['top', 'bottom'] as const) {
      more[face] = Math.max(more[face], asks[face] - x[face], minimum[face] - x[face]);
      if (x[face] - minimum[face] < rho.has - rho.need) rho = { face, has: x[face], need: minimum[face] };
      if (live(x.side[face]).filter((g) => g.dia >= RUN_103.dia - 1e-9).reduce((n, g) => n + g.count, 0) < RUN_103.bars) { thin = true; more[face] = Math.max(more[face], 0.01); }
    }
    if (x.end) for (const pair of [[x.bottom, share * x.top], ...(t ? [] : [[x.top, share * x.bottom]])] as Array<[number, number]>) if (pair[0] - pair[1] < half.has - half.need) half = { has: pair[0], need: pair[1] };
    if (x.top - RUN_103.share * longest < run.has - run.need) run = { has: x.top, need: RUN_103.share * longest };
  }
  return { more, half, halfOk: half.has >= half.need - 1e-6, run, thin, quarterOk: run.has >= run.need - 1e-6 && !thin, rho, rhoOk: rho.has >= rho.need * (1 - 1e-3) - 1e-6, list };
}

const FLOOR_LEAST = 0.05;

/** A span's context with the bars `bars103` lets it choose, and hoops as close as the thinnest of them asks where the project's own floor is wider. */
export function given103<C extends BeamContext>(given: C, beams: readonly Beam[], floor: number): C {
  const s = settingsOf(given), diameters = bars103(given, beams, floor), asks = ((s.ductility === 'full' ? 6 : 10) * Math.min(...diameters)) / 1000;
  return { ...given, diameters, ...(asks < floor - 1e-9 ? { minTieSpacing: Math.max(FLOOR_LEAST, roundDown(asks + 1e-9, 0.005)) } : {}) };
}

/** The bars a span chooses from: 12 mm at least, and those that run through its columns, or the thinnest where none does. Ones too thin for the project's hoops stay out unless no other hooks in the line's last columns. */
export function bars103(given: BeamContext, beams: readonly Beam[], floor: number): number[] {
  const list = given.diameters, s = settingsOf(given), most = Math.min(...beams.map((b) => throughBar(throughColumn(b)))), db = s.ductility === 'full' ? 6 : 10;
  const own = list.filter((x) => inRange(x, BEAM_BAR_RANGE) && x >= RUN_103.dia - 1e-9), roomy = own.filter((x) => (db * x) / 1000 >= floor - 1e-9);
  const pool = roomy.some((x) => x <= most + 1e-9 && beams.every((b) => anchors103(b, given, x))) ? roomy : own, kept = pool.filter((x) => x <= most + 1e-9);
  return kept.length || !pool.length ? (kept.length ? kept : [...list]) : [Math.min(...pool)];
}

function webLimit(d: Beam): number {
  const widths = (['start', 'end'] as const).flatMap((k) => {
    const end = d.ends?.[k], post = d.posts?.[k];
    if (end?.kind !== 'column' || !post || !(extentOf(end) > 0)) return [];
    const along = extentOf(end), across = Math.abs(post.b - along) <= Math.abs(post.h - along) ? post.h : post.b;
    return [widestWeb(across, along)];
  });
  return widths.length ? Math.min(...widths) : Infinity;
}

const steelRatio = (g: BarGroup[], b: number, depth: number) => (groupsArea(g) * 1e-4) / (b * depth);

/** What the concrete and the hoops of a span carry past its hinges, kN. */
export function middleShear(d: Beam, c: BeamContext, a: Pick<BeamAdopted, 'stirrups'>, at: At): number {
  const s = settingsOf(c), sd = a.stirrups.dia, side = at('span'), depth = depthsOf(d, c, side, sd), dv = d.h - Math.max(depth.top, depth.bottom);
  const rho = Math.min(steelRatio(side.top, d.b, dv), steelRatio(side.bottom, d.b, dv));
  const vc = beamVc(s, { fc: c.mat.fc, rho, aggregate: c.aggregate ?? 10, hinge: false }) * d.b * dv * 1000;
  return Math.min(vc + stirrupShear(a.stirrups.legs * barArea(sd), c.mat.fy, dv, a.stirrups.spacing), beamShearMost(c.mat.fc, d.b, dv));
}

export function beamInpres103(d: Beam, c: BeamContext, a: BeamAdopted, at: At, fmt: Fmt) {
  const s = settingsOf(c), cl = clauses103(s).beam, sd = a.stirrups.dia, { fc, fy } = c.mat, face = faces103(d, c, sd, at);
  const ends = [at('start'), at('end')], ln = clearSpan(d), over = cantilever(d);
  const depths = ends.map((x) => depthsOf(d, c, x, sd)), dv = d.h - Math.max(...depths.flatMap((x) => [x.top, x.bottom]));
  const mo = overstrength103(d, c, at, sd, s), g = d.inpres?.gravity;
  const can = hingeEnds(d), none = { neg: 0, pos: 0 };
  const sway = swayShear(can.start ? mo.start : none, can.end ? mo.end : none, ln), vg = g?.max ?? NaN;
  const ve = Math.max(0, ...(d.inpres?.quake.v ?? []).map(Math.abs)), need = shearToResist(vg, sway, ve > 0 ? elasticShear(ve, s.r) : undefined);
  const rhoEnd = Math.min(...ends.flatMap((x) => [steelRatio(x.top, d.b, dv), steelRatio(x.bottom, d.b, dv)]));
  const vc = beamVc(s, { fc, rho: rhoEnd, aggregate: c.aggregate ?? 10, hinge: true }) * d.b * dv * 1000, most = beamShearMost(fc, d.b, dv);
  const av = a.stirrups.legs * barArea(sd), vn = Math.min(vc + stirrupShear(av, fy, dv, a.stirrups.spacing), most);

  const bars = ends.flatMap((x) => [...live(x.top), ...live(x.bottom)].map((b) => b.dia)), thinnest = Math.min(99, ...bars), thickest = Math.max(0, ...bars);
  const hoops = beamHoops103(s.ductility, dv, thinnest);
  const held = Math.max(...ends.flatMap((x) => [x.top, x.bottom]).map((row) => {
    const n = live(row).reduce((t, b) => Math.max(t, b.count), 0);
    return n ? (groupsArea(row) * barsPerLeg(n, spreadLegs(n, a.stirrups.legs))) / n : 0;
  }));
  const perMetre = bucklingLeg(held, fy, fy, 1, thinnest), byBuckling = perMetre > 0 ? barArea(sd) / perMetre : Infinity;
  const toSteel = need.vn - vc, byShear = toSteel > 1e-9 ? stirrupShear(av, fy, dv, 1) / toSteel : Infinity;
  const sZone = Math.min(hoops.value, byBuckling, Number.isFinite(byShear) || byShear === Infinity ? byShear : 0);
  const apart = a.stirrups.legs > 1 ? (d.b - 2 * c.cover - sd / 1000) / (a.stirrups.legs - 1) : Infinity;

  const slim = beamSlenderness(s.edition, { b: d.b, h: d.h, ln, flanged: flanged(d), cantilever: over }), widest = webLimit(d);
  const dimsOk = slim.length.value <= slim.length.most + 1e-9 && (!slim.area || slim.area.value <= slim.area.most + 1e-9) && d.b >= slim.width.least - 1e-9 && d.b <= widest + 1e-9;
  const rho = Math.max(...ends.flatMap((x, i) => [steelRatio(x.top, d.b, d.h - depths[i]!.top), steelRatio(x.bottom, d.b, d.h - depths[i]!.bottom)])), rhoMost = beamRhoMost(fc, fy);
  const through = throughBar(throughColumn(d));
  const back = g ? (g.min - sway) / Math.max(1e-9, g.min + sway) : 0, diagonal = s.ductility === 'full' && !over ? diagonalFrom(fc, d.b, dv, back) : Infinity;
  const range = concreteRange(s.edition), cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`, known = Number.isFinite(need.vn);
  const checks: CheckLine[] = [
    check('rcSheets.v.seisBeamVe', known && need.vn <= vn + 1e-6, { clause: cl.shear, demand: known ? `Vu = ${fmt(need.vn)} kN` : 'VG —', capacity: `Vn = ${fmt(vn)} kN`, ratio: known ? ratioOf(need.vn, vn) : Infinity }),
    check('rcSheets.inpres.v.shearMost', known && need.vn <= most + 1e-6, { clause: cl.shearMost, demand: known ? `${fmt(need.vn)} kN` : 'VG —', capacity: `≤ ${fmt(most)} kN`, ratio: known ? ratioOf(need.vn, most) : Infinity }),
    ...(Number.isFinite(diagonal) ? [check('rcSheets.inpres.v.diagonal', known && need.vn <= diagonal + 1e-6, { clause: cl.diagonal, demand: `Vu = ${fmt(need.vn)} kN (r = ${fmt(back)})`, capacity: `≤ ${fmt(diagonal)} kN`, ratio: ratioOf(need.vn, diagonal) })] : []),
    check('rcSheets.v.seisBeamHoops', a.stirrups.spacing <= sZone + 1e-6, { clause: `${cl.hoops}, ${cl.buckling}`, demand: cm(a.stirrups.spacing, 1), capacity: `≤ ${cm(sZone, 1)} (2·hb = ${cm(2 * d.h)})` }),
    check('rcSheets.e060.v.hoopDia', sd >= BEAM_HOOPS_103.dia, { clause: cl.buckling, demand: `Ø${fmt(sd, 0)}`, capacity: `≥ ${BEAM_HOOPS_103.dia} mm` }),
    check('rcSheets.e060.v.legs', apart <= BEAM_HOOPS_103.apart + 1e-6, { clause: cl.buckling, demand: cm(apart), capacity: `≤ ${cm(BEAM_HOOPS_103.apart)}` }),
    check('rcSheets.inpres.v.compression', face.halfOk, { clause: cl.compression, demand: `${fmt(face.half.has)} cm²`, capacity: `≥ ${fmt(face.half.need)} cm²`, ratio: ratioOf(face.half.need, face.half.has) }),
    check('rcSheets.inpres.v.run', face.quarterOk, { clause: cl.run, demand: `${fmt(face.run.has)} cm²`, capacity: `≥ ${fmt(face.run.need)} cm²; 2 Ø12`, ratio: ratioOf(face.run.need, face.run.has) }),
    check('rcSheets.e060.v.continuous', face.rhoOk, { clause: cl.rhoMin, demand: `${face.rho.face === 'bottom' ? '↓' : '↑'} ${fmt(face.rho.has)} cm²`, capacity: `≥ ${fmt(face.rho.need)} cm²`, ratio: ratioOf(face.rho.need, face.rho.has) }),
    check('rcSheets.v.seisBeamRho', rho <= rhoMost + 1e-9, { clause: cl.rhoMax, demand: `${fmt(rho * 100, 2)} %`, capacity: `≤ ${fmt(rhoMost * 100, 2)} %`, ratio: ratioOf(rho, rhoMost) }),
    ...(Number.isFinite(through) ? [check('rcSheets.inpres.v.through', thickest <= through + 1e-9, { clause: cl.through, demand: `25·db = ${cm(0.025 * thickest)}`, capacity: cm(0.025 * through), ratio: ratioOf(thickest, through) })] : []),
    check('rcSheets.v.seisBeamDims', dimsOk, {
      clause: `${cl.dims}, ${cl.wide}`, demand: `Ln/bw = ${fmt(slim.length.value, 1)}${slim.area ? ` · Ln·hb/bw² = ${fmt(slim.area.value, 1)}` : ''} · bw = ${cm(d.b)}`,
      capacity: `≤ ${fmt(slim.length.most, 1)}${slim.area ? ` · ≤ ${slim.area.most}` : ''} · ≥ ${cm(slim.width.least)}${Number.isFinite(widest) ? ` · ≤ ${cm(widest)}` : ''}`,
    }),
    check('rcSheets.e060.v.concrete', fc >= range.min - 1e-9 && fc <= range.max + 1e-9 && fy <= 420 + 1e-9, { clause: '1.2', demand: `f'c = ${fmt(fc, 0)} · fy = ${fmt(fy, 0)} MPa`, capacity: `${range.min} … ${range.max} · ≤ 420 MPa` }),
    ...(s.ductility === 'limited' && s.r !== undefined ? [check('rcSheets.inpres.v.reduction', s.r <= limitedMost(s.edition) + 1e-9, { clause: '7.1', demand: `${s.edition === '2021' ? 'R' : 'μ'} = ${fmt(s.r, 1)}`, capacity: `≤ ${fmt(limitedMost(s.edition), 1)}` })] : []),
  ];
  const slab = slabPull(d, s.edition, c.slabSteel?.[d.key]);
  const steps: Step[] = [
    { label: 'rcSheets.inpres.s.beamOverstrength', formula: `Mo = 1.40·Mn⁻ · 1.40·Mn⁺ (${cl.slab})`, value: `${[mo.start, mo.end].map((x) => `${fmt(x.neg)} · ${fmt(x.pos)}`).join(' | ')} kN·m` },
    ...(slab.area > 0 ? [{ label: 'rcSheets.inpres.s.slabSteel', formula: `As (be) (${cl.slab})`, value: `${fmt(slab.area)} cm²` }] : []),
    { label: 'rcSheets.e060.s.capacityShear', formula: `Vu = (Mo,i + Mo,j)/Ln + VG (${cl.shear})`, value: `${fmt(sway)} + ${fmt(vg)} = ${fmt(need.own)} kN`, ...(known ? {} : { ok: false }) },
    ...(need.capped ? [{ label: 'rcSheets.inpres.s.elasticShear', formula: `(VG + VE·${s.edition === '2021' ? 'R' : 'μ'}/1.5)/0.85`, value: `${fmt(need.vn)} kN` }] : []),
    { label: 'rcSheets.v.seisBeamHoops', formula: `s ≤ min(${hoops.text}; Ate; Vu)`, value: `${cm(hoops.value, 1)} · ${cm(byBuckling, 1)} · ${Number.isFinite(byShear) ? cm(byShear, 1) : '—'}` },
  ];
  return {
    checks, steps, sZone, ve: need.vn, vg: Number.isFinite(vg) ? vg : 0, ln, more: face.more, quarterOk: face.quarterOk, halfOk: face.halfOk,
    veCapped: known && (need.vn > most + 1e-9 || need.vn > diagonal + 1e-9),
  };
}

/** What only another section mends, whatever its hoops. */
export const SECTION_103: ReadonlySet<string> = new Set(['rcSheets.inpres.v.diagonal', 'rcSheets.inpres.v.shearMost', 'rcSheets.inpres.v.reduction', 'rcSheets.v.seisBeamDims', 'rcSheets.e060.v.concrete']);

export const LINE_103: LineSeismic = {
  faces: (d, c, sd, start, span, end) => faces103(d, c, sd, (k) => ({ start, span, end })[k]),
  hoops: beamInpres103,
  first: () => BEAM_HOOPS_103.first,
  share: (c) => ({ value: compressionShare(settingsOf(c).ductility), label: 'rcSheets.inpres.v.compression', clause: clauses103(settingsOf(c)).beam.compression }),
  lapHoops: (_c, d) => leastOf([{ name: 'd/4', value: d / 4 }, { name: '100 mm', value: 0.1 }]).value,
  middle: middleShear,
};
