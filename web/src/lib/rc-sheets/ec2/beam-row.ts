import { ec2Shear } from '../../engine/design/eurocode/ec2-beam';
import { barArea, beamFaceWithBars, faceLayout, groupsArea, moreStirrup, proposeBeamFace, oneBarMore, proposeStirrups, roundDown } from '../bars';
import { beamBarWhere, hangerBar, peakSection, searchFaces, shearDepth } from '../beam-row';
import { SECTION_NAMES, type BeamContext, type BeamDemand, type BeamRow, type FlexureCheck, type SectionName } from '../beam-row';
import type { Fmt } from '../format';
import { faceHolds, facesAtLeast, firstAreas, flexuralCage, holdsSkin, perimeterBars, settled, torsionSteelHeld, webOf, withTorsionShare, type FaceNeed, type SkinNeed, type TorsionNeed } from '../side-bars';
import { type BarGroup, type BeamAdopted, type Signed, check, flangeUnknownCheck, missingForceCheck, isGenerous } from '../types';
import { GAMMA_G, flexuralSteel, grossModulus, matOf, minSteel, shearCapacity, type Ec2Set, type FlexReq, type Mat } from './basis';
import { linkSpacing } from './rules';
import { barsAt, beamCapacity, geomOf, tensionWidth } from './beam-section';
import { creepOf } from './shrinkage-deflection';
import { crackFace, interactionStrut, sustainedAt, sustainedServiceMoment, skinBars, strutMax, torsionGeom, torsionMax, torsionSteel, type CrackRead, type Skin, type TorsionGeom } from './beam-checks';
import { thickestOfLeast } from './crack-width';
import { beamCombos, beamSteps, beamVerifications } from './beam-report';
import { flangeWidthChecks } from './flange';
import type { DeflectionSettings, Serviceable } from '../deflection';

const MAX_ITERATIONS = 12;
const GUESS_DIA = 16;
const KPA = 1000;

export interface Item { section: SectionName; sign: 'pos' | 'neg'; mu: number; n: number; src: Signed }

export interface BeamReq {
  items: Array<Item & { r: FlexReq; asMin: number; req: number }>;
  bottom: number; top: number; asMax: number;
  /** The compression steel the doubly reinforced sections ask of each face, cm². */
  compTop: number; compBottom: number;
  bySection: FaceNeed[];
  shear: ReturnType<typeof ec2Shear>; vEd: number; sigmaCp: number; dShear: number;
  tg: TorsionGeom; screen: number; neglect: boolean; compat: boolean; torSection: boolean;
  cot: number; aswS: number; tPerLeg: number; alReq: number; interaction: number;
  legs: number; stMax: number; sMax: number; perLeg: number;
  skin: Skin | null;
}

export interface BeamEval {
  /** The requirement this evaluation checked against: shear, links and torsion at the adopted bars. */
  req: BeamReq;
  flex: FlexureCheck[]; xd: number[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean; maxOk: boolean;
  crackBottom: CrackRead & { x: number }; crackTop: CrackRead & { x: number };
  vrd: number; vrdMax: number; shearOk: boolean;
  perLegProvided: number; rhoW: number; ok: { stirrups: boolean; linkMin: boolean; spacing: boolean; legs: boolean; al: boolean; alSpacing: boolean; torsionSection: boolean; skin: boolean };
  alProvided: number; alSpacing: number;
  /** The bars given, with what torsion asks of the faces. */
  cage: BeamAdopted;
  all: boolean;
}

const sectionOf = (d: BeamDemand, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

export function itemsOf(d: BeamDemand): Item[] {
  const items: Item[] = [];
  for (const s of SECTION_NAMES) {
    const e = sectionOf(d, s);
    items.push({ section: s, sign: 'pos', mu: e.pos.value, n: e.nPos, src: e.pos }, { section: s, sign: 'neg', mu: e.neg.value, n: e.nNeg, src: e.neg });
  }
  if (d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6) items.push({ section: peakSection(d, d.negAny.source?.x) ?? 'span', sign: 'neg', mu: d.negAny.value, n: d.nNegAny, src: d.negAny });
  return items;
}

interface LinkGeom { dd: number; edge: number; stirrupDia: number }

const guessedGeom = (d: BeamDemand, c: BeamContext): LinkGeom => ({ dd: d.h - c.cover - c.stirrupDia / 1000 - GUESS_DIA / 2000, edge: c.cover + c.stirrupDia / 1000 + GUESS_DIA / 2000, stirrupDia: c.stirrupDia });

function requirement(set: Ec2Set, d: BeamDemand, c: BeamContext, m: Mat, geom = guessedGeom(d, c)): BeamReq {
  const p = set.p, g = geomOf(d);
  const dd = geom.dd, d2 = c.cover + c.stirrupDia / 1000 + GUESS_DIA / 2000;
  const items = itemsOf(d).map((it) => {
    const shape = it.sign === 'pos' && d.flange ? { b: d.b, h: d.h, bf: d.flange.bf, hf: d.flange.hf } : { b: d.b, h: d.h };
    const r = flexuralSteel(Math.max(0, it.mu), it.n, shape, dd, d2, m, p);
    const asMin = minSteel(m, p, tensionWidth(g, it.sign === 'neg'), dd, d.h, grossModulus({ b: d.b, h: d.h, ...d.flange }, it.sign === 'pos')) * 1e4;
    return { ...it, r, asMin, req: Math.max(r.as * 1e4, asMin) };
  });
  const pos = items.filter((x) => x.sign === 'pos'), neg = items.filter((x) => x.sign === 'neg');
  const hogging = neg.filter((x) => x.mu > 1e-6);
  const comp = (xs: typeof items) => Math.max(0, ...xs.map((x) => x.r.as2 * 1e4));
  const bottom = Math.max(...pos.map((x) => x.req), comp(hogging));
  const top = Math.max(hogging.length ? Math.max(...hogging.map((x) => x.req)) : 0, comp(pos));
  const bySection = [
    ...pos.filter((x) => x.mu > 1e-6 || x.section === 'span').map((x) => ({ section: x.section, sign: 'pos' as const, req: x.req, strength: x.r.as * 1e4 })),
    ...hogging.map((x) => ({ section: x.section, sign: 'neg' as const, req: x.req, strength: x.r.as * 1e4 })),
    ...items.filter((x) => x.r.as2 > 0).map((x) => ({ section: x.section, sign: (x.sign === 'pos' ? 'neg' : 'pos') as 'pos' | 'neg', req: x.r.as2 * 1e4 })),
  ];

  const vEd = d.vu.value, sigmaCp = d.nAtV / (d.b * d.h * KPA);
  const asl = Math.min(bottom, top > 0 ? top : bottom) * 1e-4;
  const shear = ec2Shear({ bw: d.b, d: dd, fck: m.fck, fyk: m.fyk, asl, VEd: vEd, sigmaCp }, p);
  const tg = torsionGeom(d.b, d.h, geom.edge, m, p);
  const tEd = d.tu.value, compat = c.torsion === 'compatibility';
  const screen = tEd / tg.trdc + vEd / Math.max(shear.vrdc, 1e-9);
  const neglect = compat || tEd <= 1e-6 || screen <= 1;
  const vMax = strutMax(d.b, shear, m);
  let cot = shear.cotTheta, torSection = true, aswS = shear.aswS, tPerLeg = 0, alReq = 0, interaction = 0;
  if (!neglect) {
    const strut = interactionStrut(tEd, vEd, tg, vMax, m, p, shear.cotTheta);
    torSection = strut !== null;
    cot = strut ?? p.cotThetaMin;
    aswS = vEd > shear.vrdc ? Math.max(vEd / (shear.z * m.fyd * KPA * cot), shear.aswMin) : shear.aswMin;
    const ts = torsionSteel(tEd, tg, m, cot);
    tPerLeg = ts.perLeg * 1e4; alReq = ts.asl * 1e4;
    interaction = tEd / torsionMax(tg, m, cot) + vEd / vMax(cot);
  }
  const stMax = Math.min(0.75 * dd, 0.6);
  const width = d.b - 2 * c.cover - geom.stirrupDia / 1000;
  const legs = Math.max(2, Math.ceil(width / stMax - 1e-9) + 1);
  const sMax = Math.min(linkSpacing(set, dd), neglect ? Infinity : Math.min(tg.uk / 8, Math.min(d.b, d.h)));
  const perLeg = (aswS * 1e4) / legs + tPerLeg;
  return {
    items, bottom, top, compTop: comp(pos), compBottom: comp(hogging), asMax: p.beamMaxRatio * d.b * d.h * 1e4, bySection, shear, vEd, sigmaCp, dShear: dd,
    tg, screen, neglect, compat, torSection, cot, aswS: aswS * 1e4, tPerLeg, alReq, interaction, legs, stMax, sMax, perLeg,
    skin: skinBars(d.b, d.h, m.fyd / GAMMA_G, m, c.diameters),
  };
}

export function flexChecks(set: Ec2Set, d: BeamDemand, c: BeamContext, cage: BeamAdopted, m: Mat): FlexureCheck[] {
  const a = flexuralCage(cage), g = geomOf(d), sd = a.stirrups.dia;
  return itemsOf(d).map((it) => {
    const bars = barsAt(a, it.section);
    const [t, k] = it.sign === 'pos' ? [bars.bottom, bars.top] : [bars.top, bars.bottom];
    const r = beamCapacity(g, c.cover, sd, t, k, it.sign === 'pos', it.n, m, set.p);
    const ductile = !(it.mu > 1e-6) || r.ductile;
    const active = it.mu > 1e-6 || Math.abs(it.n) > 1e-6;
    return { section: it.section, sign: it.sign, phiMn: r.mrd, mu: it.mu, nc: it.n, epsT: r.epsS, epsTMin: r.epsMin, d: r.d, ductile, ok: !active || (r.feasible && r.mrd >= it.mu - 1e-6 && ductile) };
  });
}

/** The longitudinal steel VRd,c reads, m²: the least the adopted bars give at any section on the faces that can be in tension. */
export function shearSteel(a: BeamAdopted, hogging: boolean): number {
  return Math.min(...SECTION_NAMES.flatMap((s) => {
    const g = barsAt(a, s);
    return [groupsArea(g.bottom), ...(hogging ? [groupsArea(g.top)] : [])];
  })) * 1e-4;
}

function serviceMoments(d: BeamDemand, c: BeamContext): { moment: Record<'top' | 'bottom', number | null>; creep: number } {
  const given = (c as BeamContext & { deflection?: DeflectionSettings }).deflection, creep = creepOf(given, c.mat.fc, 'beam', d);
  const { ms, hog } = sustainedServiceMoment(d as BeamDemand & Serviceable, given);
  const cantilever = d.ends?.start.kind === 'free' || d.ends?.end.kind === 'free';
  return { moment: cantilever ? { top: ms, bottom: null } : { top: hog, bottom: ms }, creep };
}

/** The crack at each section of a face. Where bars are cut off, with those that reach the section under the moment there; elsewhere under the face's largest. */
function faceCracks(d: BeamDemand, c: BeamContext, a: BeamAdopted, req: BeamReq, m: Mat) {
  const sv = serviceMoments(d, c), known = sustainedAt(d as BeamDemand & Serviceable, (c as BeamContext & { deflection?: DeflectionSettings }).deflection), at = a.at ? known : null;
  const faceMost = (face: 'top' | 'bottom') => (known ? Math.max(...known.xs.map((x) => known(x)[face].most)) : undefined);
  return (face: 'top' | 'bottom', used: boolean): Array<CrackRead & { x: number }> => {
    const sign = face === 'bottom' ? 'pos' : 'neg';
    const read = (groups: BarGroup[], x: number, ms: number | null, tension: boolean, most?: number) => ({
      ...crackFace(groups, d.b, d.h, d.h - faceLayout(groups, d.b, c.cover, a.stirrups.dia).centroidFromFace, c.cover, a.stirrups.dia, tension, ms, sv.creep, m, used, most), x,
    });
    const named = SECTION_NAMES.map((s) => {
      const x = sectionOf(d, s).x, whole = sv.moment[face];
      const here = !at || whole === null || (s === 'span' && face === 'bottom') ? null : at(x)[face];
      return read(barsAt(a, s)[face], x, here ? here.ms : whole, req.items.some((i) => i.section === s && i.sign === sign && i.mu > 1e-6), here ? here.most : faceMost(face));
    });
    const cut = at && sv.moment[face] !== null ? (a.stations ?? []).map((s) => { const { ms, most } = at(s.x)[face]; return read(s[face], s.x, ms, ms > 1e-6, most); }) : [];
    return [...named, ...cut];
  };
}

/** The shear, link and torsion requirement at the adopted bars' depth, link and outer bar; the flexural part as designed. */
function atBars(set: Ec2Set, d: BeamDemand, c: BeamContext, a: BeamAdopted, designed: BeamReq, m: Mat): BeamReq {
  const sd = a.stirrups.dia;
  const dia = Math.max(0, ...SECTION_NAMES.flatMap((s) => { const g = barsAt(a, s); return [...g.bottom, ...g.top].filter((x) => x.count > 0).map((x) => x.dia); })) || GUESS_DIA;
  const r = requirement(set, d, c, m, { dd: shearDepth(d, c, a, designed.top > 0), edge: c.cover + sd / 1000 + dia / 2000, stirrupDia: sd });
  const { shear, dShear, tg, screen, neglect, torSection, cot, aswS, tPerLeg, alReq, interaction, legs, stMax, sMax, perLeg } = r;
  return { ...designed, shear, dShear, tg, screen, neglect, torSection, cot, aswS, tPerLeg, alReq, interaction, legs, stMax, sMax, perLeg };
}

/** 9.2.3(4): torsion's longitudinal bars at most 350 mm apart round the link. */
const twistOf = (req: Pick<BeamReq, 'neglect' | 'alReq'>): TorsionNeed | null => (req.neglect ? null : { al: req.alReq, gap: 0.35, dia: 10 });

function evaluate(set: Ec2Set, d: BeamDemand, c: BeamContext, given: BeamAdopted, designed: BeamReq, m: Mat): BeamEval {
  const sd = given.stirrups.dia, p = set.p, req = atBars(set, d, c, given, designed, m);
  const web = webOf(d, c.cover, sd), a = settled(given, web, twistOf(req)), held = torsionSteelHeld(a, d.b, c.cover, web, twistOf(req));
  const flex = flexChecks(set, d, c, a, m);
  const xd = flex.map((f) => m.ecu3 / (f.epsT + m.ecu3));
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const areaOk = (sign: 'pos' | 'neg') => faceHolds(a, req.bySection, sign);
  const maxOk = SECTION_NAMES.every((s) => groupsArea(barsAt(a, s).bottom) <= req.asMax + 1e-6 && groupsArea(barsAt(a, s).top) <= req.asMax + 1e-6);
  const cracks = faceCracks(d, c, a, req, m);
  const worstCrack = (face: 'top' | 'bottom', used: boolean) => cracks(face, used)
    .reduce((w, x) => (x.noService && !w.noService ? x : w.noService || (x.read?.wk ?? 0) <= (w.read?.wk ?? 0) ? w : x));
  const crackBottom = worstCrack('bottom', true), crackTop = worstCrack('top', req.top > 0);
  const ab = barArea(sd), legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? ab / a.stirrups.spacing : 0;
  const forShear = Math.max(0, legs * (perLegProvided - req.tPerLeg)) * 1e-4;
  const asl = shearSteel(a, req.top > 0);
  const cap = shearCapacity(d.b, shearDepth(d, c, a, req.top > 0), asl, forShear, m, p, req.sigmaCp, req.neglect ? p.cotThetaMax : req.cot);
  const rhoW = a.stirrups.spacing > 0 ? (legs * ab * 1e-4) / (a.stirrups.spacing * d.b) : 0;
  const ok = {
    stirrups: perLegProvided >= req.perLeg - 1e-6,
    linkMin: rhoW >= req.shear.rhoWMin - 1e-9,
    spacing: a.stirrups.spacing <= linkSpacingLimit(req, a) + 1e-6,
    legs: a.stirrups.legs >= req.legs,
    al: held.area && held.dia, alSpacing: held.spacing,
    torsionSection: req.torSection,
    skin: !req.skin || holdsSkin(a, webSkin(req.skin, d, c)),
  };
  const shearOk = req.vEd <= cap.vrd + 1e-6;
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && maxOk && (crackBottom.ok || crackBottom.noService) && (crackTop.ok || crackTop.noService) && shearOk && Object.values(ok).every(Boolean);
  return { req, flex, xd, fitBottom, fitTop, areaBottom, areaTop, maxOk, crackBottom, crackTop, vrd: cap.vrd, vrdMax: cap.vrdMax, shearOk, perLegProvided, rhoW, ok, alProvided: held.provided, alSpacing: held.gap, cage: a, all };
}

/** The largest link spacing: `sMax`, and 15 times the thinnest bar the links hold in compression where the design counts on one (9.2.1.2(3)). */
export function linkSpacingLimit(req: BeamReq, a: BeamAdopted): number {
  const held = [...(req.compTop > 1e-9 ? a.top : []), ...(req.compBottom > 1e-9 ? a.bottom : [])].filter((g) => g.count > 0).map((g) => g.dia);
  return held.length ? Math.min(req.sMax, (15 * Math.min(...held)) / 1000) : req.sMax;
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => x >= 10 && x <= 25);

function bumpFace(groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number): BarGroup[] {
  const cur = groups.find((g) => g.count > 0)?.dia ?? GUESS_DIA;
  return proposeBeamFace(groupsArea(groups) + barArea(cur) * 0.999, d.b, d.h, c.cover, sd, LONG(c));
}

function finerFace(groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number): BarGroup[] {
  const cur = groups.find((g) => g.count > 0)?.dia ?? GUESS_DIA;
  const pool = LONG(c).filter((x) => x < cur);
  return pool.length ? proposeBeamFace(groupsArea(groups), d.b, d.h, c.cover, sd, pool) : oneBarMore(groups);
}

/** The thickest bars near the least steel whose cracks stay within the limit; finer bars where none does. */
function crackedFace(groups: BarGroup[], face: 'top' | 'bottom', d: BeamDemand, c: BeamContext, sd: number, m: Mat): BarGroup[] {
  const sv = serviceMoments(d, c), area = groupsArea(groups);
  for (const more of [1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5]) {
    const usual = proposeBeamFace(area * more, d.b, d.h, c.cover, sd, LONG(c));
    const fit = [usual, ...LONG(c).map((dia) => proposeBeamFace(area * more, d.b, d.h, c.cover, sd, [dia]))].filter((next) => {
      const lay = faceLayout(next, d.b, c.cover, sd);
      return lay.fits && crackFace(next, d.b, d.h, d.h - lay.centroidFromFace, c.cover, sd, true, sv.moment[face], sv.creep, m, true).ok;
    });
    if (fit[0] === usual) return usual;
    if (fit.length) return thickestOfLeast(fit, groupsArea, (x) => x[0]!.dia);
  }
  return finerFace(groups, d, c, sd);
}

/** 7.3.3(3)'s skin on the side faces, from the bottom bars to the top ones: the beam may be in tension on either face. */
export function webSkin(s: Skin, d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>): SkinNeed {
  const { h } = webOf(d, c.cover, c.stirrupDia);
  return { perSide: Math.max(1, Math.ceil(h / s.mesh.spacing - 1e-9) - 1), dia: s.mesh.dia, area: s.perFace * h };
}

const sidesOf = (d: BeamDemand, c: BeamContext, sd: number, req: BeamReq) => perimeterBars(webOf(d, c.cover, sd), twistOf(req), req.skin ? webSkin(req.skin, d, c) : null, (f) => beamBarWhere(c, f));

function improve(a: BeamAdopted, e: BeamEval, d: BeamDemand, c: BeamContext, m: Mat): BeamAdopted {
  const sd = a.stirrups.dia, req = e.req;
  const next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const pos = e.flex.filter((f) => f.sign === 'pos' && !f.ok), neg = e.flex.filter((f) => f.sign === 'neg' && !f.ok);
  if (pos.some((f) => !f.ductile)) next.top = bumpFace(next.top, d, c, sd);
  else if (pos.length || !e.areaBottom) next.bottom = bumpFace(next.bottom, d, c, sd);
  if (neg.some((f) => !f.ductile)) next.bottom = bumpFace(next.bottom, d, c, sd);
  else if (neg.length || !e.areaTop) next.top = bumpFace(next.top, d, c, sd);
  if (!e.crackBottom.ok && !e.crackBottom.noService) next.bottom = crackedFace(next.bottom, 'bottom', d, c, sd, m);
  else if (!e.fitBottom) next.bottom = proposeBeamFace(groupsArea(next.bottom), d.b, d.h, c.cover, sd, LONG(c));
  if (!e.crackTop.ok && !e.crackTop.noService) next.top = crackedFace(next.top, 'top', d, c, sd, m);
  else if (!e.fitTop) next.top = proposeBeamFace(groupsArea(next.top), d.b, d.h, c.cover, sd, LONG(c));
  if (!e.ok.legs) next.stirrups.legs = req.legs;
  if (!e.ok.spacing) next.stirrups.spacing = roundDown(linkSpacingLimit(req, a));
  if (!e.shearOk || !e.ok.stirrups || !e.ok.linkMin) {
    const more = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(req.sMax)));
    if (more) next.stirrups = more;
    else next.stirrups.legs += 2;
  }
  if (!e.ok.al || !e.ok.alSpacing || !e.ok.skin) next.torsionLong = sidesOf(d, c, sd, req);
  Object.assign(next, facesAtLeast(next, (g, n) => beamFaceWithBars(groupsArea(g), n, d.b, c.cover, sd, LONG(c)) ?? g));
  return next;
}


export function makeBeamRow(set: Ec2Set) {
  return function beamRow(d: BeamDemand, c: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
    const m = matOf(c.mat.fc, c.mat.fy, set.p);
    const req = requirement(set, d, c, m);
    const sides: Pick<BeamAdopted, 'torsionLong'> = req.neglect && !req.skin ? {} : { torsionLong: sidesOf(d, c, c.stirrupDia, req) };
    const hangers = [{ count: 2, dia: hangerBar(c) }], first = firstAreas(req, { top: 0, bottom: 0 }, sides, groupsArea(hangers));
    const initial: BeamAdopted = {
      bottom: proposeBeamFace(first.bottom, d.b, d.h, c.cover, c.stirrupDia, c.diameters),
      top: first.top > 0 ? proposeBeamFace(first.top, d.b, d.h, c.cover, c.stirrupDia, c.diameters) : hangers,
      stirrups: proposeStirrups(req.perLeg, req.legs, roundDown(req.sMax), c),
      ...sides,
    };
    let proposed = initial, iterations = 0;
    let ev = evaluate(set, d, c, proposed, req, m);
    const loop = () => {
      for (let k = 0; !ev.all && k < MAX_ITERATIONS; k++) {
        iterations++;
        proposed = improve(proposed, ev, d, c, m);
        ev = evaluate(set, d, c, proposed, req, m);
      }
    };
    loop();
    if (!adopted && !ev.flex.every((f) => f.ok)) {
      const faces = searchFaces(ev.cage, first.bottom, first.top, d, c, (x) => flexChecks(set, d, c, x, m).every((f) => f.ok));
      proposed = faces ?? { ...ev.cage, bottom: initial.bottom, top: initial.top };
      ev = evaluate(set, d, c, proposed, req, m);
      if (faces) loop();
    }
    for (let k = 0; !adopted && ev.all && k < MAX_ITERATIONS; k++) {
      const bad = beamCombos(set, d, c, ev.cage, ev.req, m, fmt).rows.filter((r) => !r.ok);
      if (!bad.length) break;
      const next: BeamAdopted = JSON.parse(JSON.stringify(ev.cage));
      const sd = next.stirrups.dia;
      if (bad.some((r) => r.short.bottom)) next.bottom = bumpFace(next.bottom, d, c, sd);
      if (bad.some((r) => r.short.top)) next.top = bumpFace(next.top, d, c, sd);
      if (bad.some((r) => r.short.stirrups)) next.stirrups = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(ev.req.sMax))) ?? { ...next.stirrups, legs: next.stirrups.legs + 2 };
      if (JSON.stringify(next) === JSON.stringify(ev.cage)) break;
      iterations++;
      proposed = next;
      ev = evaluate(set, d, c, proposed, req, m);
      loop();
    }
    const e = adopted ? evaluate(set, d, c, adopted, req, m) : ev, a = e.cage;
    proposed = ev.cage;
    const checked = e.req, asked = withTorsionShare(req, a);
    const combos = beamCombos(set, d, c, a, checked, m, fmt);
    const worst = combos.rows.reduce<(typeof combos.rows)[number] | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined);
    const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
    const verifications = [
      ...(missing ? [missing] : []),
      ...flangeUnknownCheck(d),
      ...flangeWidthChecks(d, fmt),
      ...beamVerifications(set, d, { ...checked, bottom: asked.bottom, top: asked.top }, e, a, c, m, fmt),
      ...(worst ? [check('rcSheets.v.everyCombo', worst.ok, { clause: '6.1, 6.2, 6.3', demand: worst.combo, ratio: worst.ratio })] : []),
    ];
    const allOk = verifications.every((v) => v.ok);
    const generous = isGenerous(verifications);
    const gPos = req.items.filter((x) => x.sign === 'pos').reduce((w, x) => (x.req > w.req + 1e-9 || (Math.abs(x.req - w.req) <= 1e-9 && x.mu > w.mu) ? x : w));
    const hog = req.items.filter((x) => x.sign === 'neg' && x.mu > 1e-6);
    const gNeg = hog.length ? hog.reduce((w, x) => (x.req > w.req + 1e-9 ? x : w)) : req.items.find((x) => x.sign === 'neg')!;
    return {
      family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
      req: {
        bottom: asked.bottom, top: asked.top, bottomAt: gPos.section, topAt: gNeg.section, stirrupPerLeg: checked.perLeg, legs: checked.legs, sMax: checked.sMax,
        al: checked.alReq, torsionNeglected: checked.neglect, tuDesign: req.compat ? 0 : d.tu.value, twist: { none: checked.tg.trdc, v: checked.shear.vrdc, full: d.tu.value }, bySection: asked.bySection,
        serviceSteel: req.items.map(i => ({ section: i.section, sign: i.sign, req: i.req, comp: i.r.as2 * 1e4 })),
        ...(req.compTop > 0 || req.compBottom > 0 ? { compression: { top: req.compTop, bottom: req.compBottom } } : {}),
      },
      proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications,
      wide: (['bottom', 'top'] as const).flatMap((face) => { const x = face === 'bottom' ? e.crackBottom : e.crackTop; return x.read && !x.ok ? [{ face, x: x.x }] : []; }),
      combos: { headers: combos.headers, rows: combos.rows.map(({ short: _, ...r }) => r) },
      status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous,
      steps: beamSteps(set, d, c, checked, e, a, m, fmt, { gPos, gNeg, adopted: !!adopted, iterations, verified: ev.all }),
    };
  };
}
