import { barArea, beamFaceWithBars, faceBars, faceLayout, groupsArea, groupsLabel, moreStirrup, proposeBeamFace, proposeStirrups, roundDown, stirrupsLabel } from '../bars';
import { axialOnlyChecks, beamBarWhere, beamContext, compressionMargin, hangerBar, improveSeismic, peakSection, searchFaces, shearDepth, zeroMomentRatio } from '../beam-row';
import { SECTION_NAMES, type BeamContext, type BeamDemand, type BeamRow, type SectionName } from '../beam-row';
import { beamChapter21, jointDiameters } from '../e060-seismic/beam';
import { leastHoop, frameOf } from '../e060-seismic/rules';
import { aciHeldSpacing, heldByDia, heldChecks, heldNeed, heldTie, type HeldNeed } from '../held-bars';
import type { Fmt } from '../format';
import { faceHolds, facesAtLeast, firstAreas, flexuralCage, holdsSkin, perimeterBars, settled, sideBarsPlaced, sidesLabel, skinCheck, torsionOnFace, torsionSteelHeld, webOf, withTorsionShare, type FaceNeed, type SkinNeed, type TorsionNeed } from '../side-bars';
import { allowedTie, check, flangeUnknownCheck, isGenerous, missingForceCheck, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type Step, type StepGroup, type Stirrups } from '../types';
import { Z_MAX, aci08Mat, crackSpacing, materialLimit, serviceStress, skinSpacing, type Aci08Mat, type Aci08Set } from './basis';
import { barsAt, beamStrip, flexChecks, flexureNeeds, phiMnOf, sectionOf, type Aci08Flexure, type SectionNeed } from './beam-flexure';
import { phiVnOf, shearState, TORSION_GAP, torsionBarDia, torsionState, type ShearState, type TorsionState } from './beam-shear';
import { stripAtAxial } from './section';
import { materialSteps } from './steps';

const MAX_ITERATIONS = 14;

interface Requirement { held: (a: BeamAdopted) => HeldNeed | null; /** 10.5.3 does not apply. */ always?: boolean; bottom: number; top: number; bySection: FaceNeed[] }
interface ShearCase { combo: string; sh: ShearState; tor: TorsionState }
/** `section`, what no stirrup raises: the concrete's own limit; `al`, the longitudinal steel of torsion. */
interface ComboRatio { combo: string; pos: number; neg: number; stir: number; shear: number; section: number; al: number; ratio: number }
/** `s` is the widest gap between the outer bars, m, or Z, kN/mm; `count` the bars that would meet the limit. */
interface Crack { s: number; ok: boolean; count: number }

interface Evaluation {
  held: HeldNeed | null;
  flex: Aci08Flexure[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean;
  shear: ShearCase; torsion: ShearCase; section: ShearCase; crush: ShearCase; phiVn: number;
  perLegProvided: number; perLegRequired: number; /** What one leg needs however many there are, cm²/m: torsion is the outer ones' alone. */ perLegLeast: number; sMax: number; sShear: number; legs: number; legsMin: number;
  alProvided: number; alGap: number; skin: SkinNeed | null;
  /** The bars given, with what torsion asks of the faces. */
  cage: BeamAdopted; twist: TorsionNeed | null;
  crack: { max: number; bottom: Crack; top: Crack };
  combos: ComboRatio[];
  ok: { shear: boolean; ceiling: boolean; stirrups: boolean; spacing: boolean; al: boolean; alSpacing: boolean; skin: boolean; section: boolean; combos: boolean; crack: boolean };
  all: boolean;
}

function shearCases(d: BeamDemand, c: BeamContext, t: Aci08Mat, a: BeamAdopted, hogging: boolean): ShearCase[] {
  const depth = shearDepth(d, c, a, hogging);
  const one = (combo: string, v: number, n: number, tq: number): ShearCase => {
    const sh = shearState(t, d.b, depth, Math.abs(v), n, d.b * d.h);
    return { combo, sh, tor: torsionState(t, c, d.b, d.h, sh, tq, c.torsion, a.stirrups.dia) };
  };
  return [one(d.vu.source?.combo ?? '', d.vu.value, d.nAtV, d.tu.value), ...d.combos.map((k) => one(k.combo, k.v, k.nV, k.t))];
}

const most = (cases: ShearCase[], f: (k: ShearCase) => number) => cases.reduce((w, k) => (f(k) > f(w) + 1e-12 ? k : w));
const perLegOf = (k: ShearCase, legs: number) => Math.max(k.sh.avReq / legs + k.tor.atS, k.sh.avMin / legs);
const spacingOf = (k: ShearCase) => Math.min(k.sh.sMax, k.tor.sMax);
/** The legs that keep those of a stirrup within d across the web, d/2 where they stand at d/4 along it (NTC table 6.3.7.6.2.2). */
const legsOf = (k: ShearCase, d: BeamDemand, c: BeamContext, t: Aci08Mat, sd: number): number =>
  (t.set.ntc ? Math.ceil((d.b - 2 * c.cover - sd / 1000) / (k.sh.close ? k.sh.d / 2 : k.sh.d) - 1e-9) + 1 : 1);

/** The bars 10.6.7 asks on each side face of a beam deeper than 900 mm. */
export function skinBars(d: Pick<BeamDemand, 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>, t: Aci08Mat): SkinNeed | null {
  if (d.h <= 0.9 + 1e-9) return null;
  const edge = c.cover + c.stirrupDia / 1000;
  return { perSide: Math.max(1, Math.ceil((d.h - 2 * (edge + 0.02)) / skinSpacing(t, edge) - 1e-9) - 1), dia: 10, area: 0 };
}

const outerSpacing = (groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number): number => {
  const outer = faceBars(groups, d.b, c.cover, sd).filter((x) => x.row === 0);
  return outer.length < 2 ? d.b - 2 * (c.cover + sd / 1000) : Math.max(...outer.slice(1).map((p, i) => p.x - outer[i]!.x));
};

/** Z = fs·∛(dc·Act) of a face at fs = 0.60·fy, and the bars that bring it to its limit: Act = 2·ȳ·b over the bars, counted as so many of the thickest (E.060 9.9.3). */
export function crackZ(groups: BarGroup[], d: Pick<BeamDemand, 'b'>, c: Pick<BeamContext, 'cover'>, fy: number, sd: number): { z: number; count: number } {
  const dia = Math.max(0, ...groups.filter((g) => g.count > 0).map((g) => g.dia)), area = groupsArea(groups);
  if (!(area > 0)) return { z: 0, count: 0 };
  const dc = c.cover * 1000 + sd + dia / 2, zone = 2 * faceLayout(groups, d.b, c.cover, sd).centroidFromFace * 1000 * d.b * 1000, fs = serviceStress(fy);
  return { z: fs * Math.cbrt(dc * zone / (area / barArea(dia))) / 1000, count: Math.ceil(zone * dc / (Z_MAX * 1000 / fs) ** 3 - 1e-9) };
}

/** 11.5.3.7 and 11.5.6.2: Al round the hoop, its bars at most 300 mm apart and no thinner than 0.042 times the stirrup spacing. */
const twistOf = (tor: TorsionState, spacing: number): TorsionNeed | null => (tor.design ? { al: tor.al, gap: TORSION_GAP, dia: torsionBarDia(spacing) } : null);

function evaluate(d: BeamDemand, c: BeamContext, t: Aci08Mat, given: BeamAdopted, req: Requirement): Evaluation {
  const sd = given.stirrups.dia, hogging = req.top > 0, legs = Math.max(1, given.stirrups.legs);
  const cases = shearCases(d, c, t, given, hogging), torsion = most(cases, (k) => k.tor.al);
  const twist = twistOf(torsion.tor, given.stirrups.spacing), web = webOf(d, c.cover, sd), a = settled(given, web, twist), al = torsionSteelHeld(a, d.b, c.cover, web, twist);
  const own = flexuralCage(a), flex = flexChecks(c, t, d, own);
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  const perLegRequired = Math.max(...cases.map((k) => perLegOf(k, legs)));
  const held = req.held(a), sShear = Math.min(...cases.map(spacingOf)), sMax = Math.min(held?.spacing ?? Infinity, sShear), legsMin = Math.max(...cases.map((k) => legsOf(k, d, c, t, sd)));
  const shear = most(cases, (k) => ratioOf(k.sh.vu, phiVnOf(t, k.sh, a.stirrups)));
  const section = most(cases, (k) => (k.tor.design ? k.tor.stress / k.tor.stressMax : 0)), crush = most(cases, (k) => k.sh.vu / Math.max(k.sh.ceiling, 1e-9));
  const phiVn = phiVnOf(t, shear.sh, a.stirrups);
  const skin = skinBars(d, c, t);
  const byZ = t.set.crack === 'z', max = byZ ? Z_MAX : crackSpacing(c.mat.fy, c.cover + sd / 1000);
  const crackAt = (face: 'top' | 'bottom', used: boolean): Crack => {
    if (!used) return { s: 0, ok: true, count: 0 };
    const found = byZ ? SECTION_NAMES.map((n) => crackZ(barsAt(a, n)[face], d, c, c.mat.fy, sd)) : [];
    const s = byZ ? Math.max(...found.map((x) => x.z)) : Math.max(...SECTION_NAMES.map((n) => outerSpacing(barsAt(a, n)[face], d, c, sd)));
    return { s, ok: s <= max + 1e-6, count: byZ ? Math.max(...found.map((x) => x.count)) : Math.ceil((d.b - 2 * (c.cover + sd / 1000)) / max - 1e-9) + 1 };
  };
  const crack = { max, bottom: crackAt('bottom', true), top: crackAt('top', hogging) };
  const combos = comboRatios(d, c, t, a, hogging);
  const ok = {
    shear: shear.sh.vu <= phiVn + 1e-6, ceiling: crush.sh.vu <= crush.sh.ceiling + 1e-6,
    stirrups: perLegProvided >= perLegRequired - 1e-6, spacing: a.stirrups.spacing <= sMax + 1e-6 && legs >= legsMin,
    al: al.area && al.dia, alSpacing: al.spacing,
    skin: !skin || holdsSkin(a, skin),
    section: cases.every((k) => k.tor.sectionOk), combos: combos.every((k) => k.ratio <= 1 + 1e-6), crack: crack.bottom.ok && crack.top.ok,
  };
  const areaOk = (sign: 'pos' | 'neg') => faceHolds(a, req.bySection, sign);
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && Object.values(ok).every(Boolean) && heldByDia(held, a);
  return { held, flex, fitBottom, fitTop, areaBottom, areaTop, shear, torsion, section, crush, phiVn, perLegProvided, perLegRequired, perLegLeast: Math.max(...cases.map((k) => perLegOf(k, Infinity))), sMax, sShear, legs, legsMin, alProvided: al.provided, alGap: al.gap, cage: a, twist, skin, crack, combos, ok, all };
}

const long = (c: BeamContext) => c.diameters.filter((x) => x >= 10 && x <= 25);

const bumpFace = (groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number) =>
  proposeBeamFace(groupsArea(groups) + barArea(groups.find((g) => g.count > 0)?.dia ?? 16) * 0.999, d.b, d.h, c.cover, sd, long(c));

function closerBars(groups: BarGroup[], count: number, d: BeamDemand, c: BeamContext, sd: number): BarGroup[] {
  return beamFaceWithBars(groupsArea(groups), count, d.b, c.cover, sd, long(c)) ?? groups;
}

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext): BeamAdopted {
  const sd = a.stirrups.dia, next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const pos = e.flex.filter((f) => f.sign === 'pos' && !f.ok), neg = e.flex.filter((f) => f.sign === 'neg' && !f.ok);
  const over = (k: 'pos' | 'neg' | 'stir' | 'shear') => e.combos.some((x) => x[k] > 1 + 1e-6);
  if (pos.some((f) => !f.ductile)) next.top = bumpFace(next.top, d, c, sd);
  else if (pos.length || !e.areaBottom || over('pos')) next.bottom = bumpFace(next.bottom, d, c, sd);
  if (neg.some((f) => !f.ductile)) next.bottom = bumpFace(next.bottom, d, c, sd);
  else if (neg.length || !e.areaTop || over('neg')) next.top = bumpFace(next.top, d, c, sd);
  if (!e.fitBottom) next.bottom = proposeBeamFace(groupsArea(next.bottom), d.b, d.h, c.cover, sd, long(c));
  if (!e.fitTop) next.top = proposeBeamFace(groupsArea(next.top), d.b, d.h, c.cover, sd, long(c));
  if (!e.crack.bottom.ok) next.bottom = closerBars(next.bottom, e.crack.bottom.count, d, c, sd);
  if (!e.crack.top.ok) next.top = closerBars(next.top, e.crack.top.count, d, c, sd);
  if (e.held && !heldByDia(e.held, next)) next.stirrups.dia = heldTie(e.held, next, c);
  if (e.legs < e.legsMin) next.stirrups.legs = 2 * Math.ceil(e.legsMin / 2);
  else if (!e.ok.spacing) next.stirrups.spacing = roundDown(e.sMax);
  else if (Math.min(e.shear.sh.vu, e.shear.sh.ceiling) > e.phiVn + 1e-6 || !e.ok.stirrups || over('stir') || over('shear')) {
    const more = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(e.sMax)));
    if (more) next.stirrups = more;
    else if (e.perLegLeast <= e.perLegProvided + 1e-6) next.stirrups.legs += 2;
  }
  if (!e.ok.al || !e.ok.alSpacing || !e.ok.skin) next.torsionLong = perimeterBars(webOf(d, c.cover, sd), e.twist && { ...e.twist, dia: torsionBarDia(next.stirrups.spacing) }, e.skin, (f) => beamBarWhere(c, f));
  Object.assign(next, facesAtLeast(next, (g, n) => beamFaceWithBars(groupsArea(g), n, d.b, c.cover, sd, long(c)) ?? g));
  return next;
}

/** The bars a beam may take: from the least diameter the code gives, where the list has one. */
export function allowedBars(c: BeamContext, set: Aci08Set): BeamContext {
  const least = set.ntc?.barMin ?? 0, diameters = c.diameters.filter((x) => x >= least - 0.05);
  return least > 0 && diameters.length ? { ...c, diameters } : c;
}

export const beamRowFor = (set: Aci08Set) => (d: BeamDemand, given: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow => {
  const system = set.id === 'e060' ? given.seismic?.e060 : undefined, c = beamContext(system ? { ...given, diameters: jointDiameters(given.diameters, system, [d]) } : allowedBars(given, set));
  const t = aci08Mat(c.mat, set), needs = flexureNeeds(c, t, d, !!system);
  const heavier = (p: SectionNeed, q: SectionNeed) => (q.r.asReq > p.r.asReq + 1e-9 || (Math.abs(q.r.asReq - p.r.asReq) <= 1e-9 && q.env.value > p.env.value) ? q : p);
  const gPos = needs.pos.reduce(heavier), hogging = needs.neg.filter((x) => x.env.value > 1e-6);
  const gNeg = (hogging.length ? hogging : needs.neg).reduce(heavier);
  const bottomReq = gPos.r.asReq, topReq = hogging.length || system ? gNeg.r.asReq : 0;
  const byMoment = (x: SectionNeed) => (x.r.waived ? {} : { strength: x.r.as });
  const req: Requirement = {
    bottom: bottomReq, top: topReq, always: !!system,
    held: (x) => heldNeed(x, { top: compTop > 1e-6, bottom: compBottom > 1e-6 }, Math.min(d.b, d.h), { spacingClause: set.ref('7.11.1, 7.10.5.2'), diaClause: set.ref('7.11.1, 7.10.5.1'), tieDia: set.tieDia, spacing: aciHeldSpacing }),
    bySection: [
      ...needs.pos.filter((x) => system || x.env.value > 1e-6 || x.s === 'span').map((x) => ({ section: x.s, sign: 'pos' as const, req: x.r.asReq, ...byMoment(x) })),
      ...(system ? needs.neg : hogging).map((x) => ({ section: x.s, sign: 'neg' as const, req: x.r.asReq, ...byMoment(x) })),
    ],
  };
  const sh0 = shearState(t, d.b, gPos.r.d, d.vu.value, d.nAtV, d.b * d.h), whole: ShearCase = { combo: '', sh: sh0, tor: torsionState(t, c, d.b, d.h, sh0, d.tu.value, c.torsion) };
  const compression = (list: SectionNeed[]) => compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6).map((x) => x.r.asComp));
  const compTop = compression(needs.pos), compBottom = compression(hogging);
  const stirrups = proposeStirrups(perLegOf(whole, 2), 2, roundDown(spacingOf(whole)), c), twist = twistOf(whole.tor, stirrups.spacing), skin = skinBars(d, c, t);
  const sides: Pick<BeamAdopted, 'torsionLong'> = twist || skin ? { torsionLong: perimeterBars(webOf(d, c.cover, stirrups.dia), twist, skin, (f) => beamBarWhere(c, f)) } : {};
  const hangers = [{ count: 2, dia: hangerBar(c) }], first = firstAreas(req, { top: compTop, bottom: compBottom }, sides, groupsArea(hangers));
  const initial: BeamAdopted = {
    bottom: proposeBeamFace(first.bottom, d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    top: first.top > 0 ? proposeBeamFace(first.top, d.b, d.h, c.cover, c.stirrupDia, c.diameters) : hangers,
    stirrups, ...sides,
  };
  const seisOf = (x: BeamAdopted) => (system ? beamChapter21(set, system, d, c, x, (s) => barsAt(x, s), fmt) : null);
  if (system) {
    const hoop = allowedTie(c, leastHoop(Math.max(...[...initial.bottom, ...initial.top].map((g) => g.dia)), frameOf(system), 'beam'));
    if (hoop !== null && hoop > initial.stirrups.dia) initial.stirrups.dia = hoop;
  }
  let proposed = initial, iterations = 0, ev = evaluate(d, c, t, proposed, req), seis = seisOf(proposed);
  const loop = () => {
    for (let k = 0; !(ev.all && (!seis || seis.checks.every((x) => x.ok))) && k < MAX_ITERATIONS * (seis ? 2 : 1); k++) {
      iterations++;
      const before = JSON.stringify(proposed);
      if (!ev.all) proposed = improve(proposed, ev, d, c);
      if (seis) proposed = improveSeismic(proposed, seis, d, c);
      if (JSON.stringify(proposed) === before) break;
      ev = evaluate(d, c, t, proposed, req);
      seis = seisOf(proposed);
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const faces = searchFaces(ev.cage, first.bottom, first.top, d, c, (x) => flexChecks(c, t, d, flexuralCage(x)).every((f) => f.ok));
    proposed = faces ?? { ...ev.cage, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, t, proposed, req);
    seis = seisOf(proposed);
    if (faces) loop();
  }
  const e = adopted ? evaluate(d, c, t, adopted, req) : ev, a = e.cage;
  proposed = ev.cage;
  const quake = adopted ? seisOf(a) : seis;
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
  const asked = { ...withTorsionShare(req, a), always: req.always };
  const verifications = [...(missing ? [missing] : []), ...flangeUnknownCheck(d), ...checks(d, t, e, a, asked, fmt), ...(quake?.checks ?? [])];
  const generous = isGenerous(verifications);
  const steps: StepGroup[] = [
    dataSteps(d, c, t, fmt),
    flexureSteps('rcSheets.g.flexBottom', t, gPos, a.bottom, e.flex.filter((x) => x.sign === 'pos'), fmt),
    ...(topReq > 0 ? [flexureSteps('rcSheets.g.flexTop', t, gNeg, a.top, e.flex.filter((x) => x.sign === 'neg'), fmt)] : []),
    shearSteps(t, e, a.stirrups, fmt),
    torsionSteps(t, c, e, a, fmt),
    ...(quake ? [{ title: 'rcSheets.g.seismic21', steps: quake.steps }] : []),
    { title: 'rcSheets.g.proposal', steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: `As(d) → φMn ≥ Mu; εt ≥ ${set.ntc ? 'εy + 0.003' : '0.005'}; s ≤ s,max`, value: String(iterations), ok: ev.all }] },
  ];
  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: {
      bottom: asked.bottom, top: asked.top, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.perLegRequired, legs: 2, sMax: e.sMax, al: e.torsion.tor.al,
      torsionNeglected: !e.torsion.tor.design, tuDesign: e.torsion.tor.tuDesign, twist: { none: e.torsion.tor.threshold }, bySection: asked.bySection,
      ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}),
    },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications, combos: comboTable(d, e.combos, fmt),
    status: verifications.every((v) => v.ok) ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
};

function checks(d: BeamDemand, t: Aci08Mat, e: Evaluation, a: BeamAdopted, req: Pick<Requirement, 'bottom' | 'top' | 'always'>, fmt: Fmt): CheckLine[] {
  const { ref } = t.set, loaded = e.flex.filter((x) => x.mu > 1e-6);
  const least = loaded.filter((x) => x.epsTMin > 0).reduce<Aci08Flexure | undefined>((w, x) => (!w || x.epsT < w.epsT ? x : w), undefined);
  const { sh } = e.shear, { tor } = e.torsion, sec = e.section.tor;
  const area = (label: string, ok: boolean, need: number, bars: BarGroup[]) => check(label, ok, { clause: ref(req.always ? '10.5.1' : '10.5.1, 10.5.3'), demand: `${fmt(need)} cm²`, capacity: `${fmt(groupsArea(bars))} cm²`, ratio: ratioOf(need, groupsArea(bars)) });
  const worst = e.combos.reduce<ComboRatio | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined);
  const heaviest = loaded.filter((x) => x.asMax !== undefined).reduce<Aci08Flexure | undefined>((w, x) => (!w || x.as / x.asMax! > w.as / w.asMax! ? x : w), undefined);
  return [
    ...materialLimit(t, fmt),
    ...sizeChecks(d, t, a, loaded, fmt),
    ...loaded.map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.phiMn >= x.mu - 1e-6, { clause: ref('10.2, 9.3.2'), demand: `${fmt(x.mu)} kN·m`, capacity: `${fmt(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn) })),
    ...axialOnlyChecks(e.flex, ref('10.3'), fmt),
    ...(least ? [check('rcSheets.v.ductility', least.epsT >= least.epsTMin - 1e-9, { clause: ref('10.3.5'), demand: `εt = ${fmt(least.epsT * 1000)} ‰`, capacity: `≥ ${fmt(least.epsTMin * 1000, t.set.ntc ? 1 : 0)} ‰` })] : []),
    ...(heaviest ? [check('rcSheets.aci08.v.mostSteel', heaviest.as <= heaviest.asMax! + 1e-6, { clause: '6.3.5.2.1', demand: `${fmt(heaviest.as)} cm²`, capacity: `≤ 0.90·As,b = ${fmt(heaviest.asMax!)} cm²` })] : []),
    area('rcSheets.v.minBottom', e.areaBottom, req.bottom, a.bottom),
    ...(req.top > 0 ? [area('rcSheets.v.minTop', e.areaTop, req.top, a.top)] : []),
    check('rcSheets.v.fitBottom', e.fitBottom, { clause: ref('7.6.1, 7.6.2') }),
    check('rcSheets.v.fitTop', e.fitTop, { clause: ref('7.6.1, 7.6.2') }),
    check('rcSheets.v.crack', e.ok.crack, { clause: ref('10.6.4'), ...(t.set.crack === 'z'
      ? { demand: `Z = ${fmt(Math.max(e.crack.bottom.s, e.crack.top.s), 1)} kN/mm (fs = 0.60·fy)`, capacity: `≤ ${Z_MAX} kN/mm` }
      : { demand: `${fmt(Math.max(e.crack.bottom.s, e.crack.top.s) * 100, 1)} cm`, capacity: `≤ ${fmt(e.crack.max * 100, 1)} cm` }) }),
    check('rcSheets.v.shear', e.ok.shear, { clause: ref('11.1, 11.2, 11.4.7'), demand: `${fmt(sh.vu)} kN`, capacity: `${fmt(e.phiVn)} kN`, ratio: ratioOf(sh.vu, e.phiVn) }),
    check('rcSheets.aci08.v.ceiling', e.ok.ceiling, { clause: ref('11.4.7.9'), demand: `${fmt(e.crush.sh.vu)} kN`, capacity: `${fmt(e.crush.sh.ceiling)} kN`, ratio: ratioOf(e.crush.sh.vu, e.crush.sh.ceiling) }),
    check('rcSheets.v.stirrupsVT', e.ok.stirrups, { clause: ref(tor.design ? '11.4.6.3, 11.4.7.2, 11.5.3.6, 11.5.5.2' : '11.4.6.3, 11.4.7.2'), demand: `${fmt(e.perLegRequired)} cm²/m`, capacity: `${fmt(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
    check('rcSheets.v.stirrupSpacing', a.stirrups.spacing <= e.sShear + 1e-6 && e.legs >= e.legsMin, { clause: ref(tor.design ? '11.4.5, 11.5.6.1' : '11.4.5'), demand: `${fmt(a.stirrups.spacing * 100, 1)} cm${e.legsMin > 2 ? ` · ${e.legs}` : ''}`, capacity: `≤ ${fmt(e.sShear * 100, 1)} cm${e.legsMin > 2 ? ` · ≥ ${e.legsMin}` : ''}` }),
    ...heldChecks(e.held, a, fmt),
    ...(tor.design ? [
      check('rcSheets.v.al', e.ok.al, { clause: ref('11.5.3.7, 11.5.5.3, 11.5.6.2'), demand: `${fmt(tor.al)} cm² · ≥ Ø${fmt(e.twist?.dia ?? 0, 0)}`, capacity: `${sidesLabel(a.torsionLong, fmt)} · ${fmt(e.alProvided)} cm²`, ratio: ratioOf(tor.al, e.alProvided) }),
      check('rcSheets.v.alSpacing', e.ok.alSpacing, { clause: ref('11.5.6.2'), demand: `${fmt(e.alGap * 100, 1)} cm`, capacity: '≤ 30 cm' }),
      check('rcSheets.v.torsionSection', e.ok.section, { clause: ref('11.5.3.1'), demand: `${fmt(sec.stress)} MPa`, capacity: `${fmt(sec.stressMax)} MPa`, ratio: ratioOf(sec.stress, sec.stressMax) }),
    ] : d.tu.value > 1e-6 ? [check('rcSheets.v.torsionNeglect', true, { clause: ref('11.5.1'), demand: `Tu = ${fmt(d.tu.value)} kN·m`, capacity: `≤ ${fmt(e.torsion.tor.threshold)} kN·m` })] : []),
    ...(e.skin ? [skinCheck('rcSheets.v.skin', ref('10.6.7'), a, e.skin, fmt)] : []),
    ...(worst ? [check('rcSheets.v.everyCombo', e.ok.combos, { clause: ref('9.1.1'), demand: worst.combo, ratio: worst.ratio })] : []),
  ];
}

/** The proportions and the least bars of a beam under the NTC (6.3.2.2, 6.3.3.1.1, 6.3.5.1.1). */
function sizeChecks(d: BeamDemand, t: Aci08Mat, a: BeamAdopted, loaded: Aci08Flexure[], fmt: Fmt): CheckLine[] {
  const n = t.set.ntc;
  if (!n) return [];
  const pair = (x: Aci08Flexure) => { const g = barsAt(a, x.section); return (x.sign === 'pos' ? g.bottom : g.top).flatMap((q) => Array<number>(q.count).fill(q.dia)).sort((p, q) => q - p)[1] ?? 0; };
  const thinnest = Math.min(...loaded.map(pair));
  return [
    check('rcSheets.aci08.v.size', d.h >= n.beam.depthMin - 1e-9 && d.h / d.b <= n.beam.slenderness + 1e-9, { clause: '6.3.2.2, 6.3.3.1.1', demand: `h = ${fmt(d.h * 100, 0)} cm; h/bw = ${fmt(d.h / d.b, 1)}`, capacity: `h ≥ ${fmt(n.beam.depthMin * 100, 0)} cm; h/bw ≤ ${n.beam.slenderness}` }),
    ...(loaded.length ? [check('rcSheets.aci08.v.leastBar', thinnest >= n.barMin - 0.05, { clause: '6.3.5.1.1', demand: `2 Ø${thinnest}`, capacity: '≥ 2 No. 4 (Ø12)' })] : []),
  ];
}

const comboTable = (d: BeamDemand, ratios: ComboRatio[], fmt: Fmt): ComboTable => ({
  headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'],
  rows: d.combos.map((k, i) => ({ combo: k.combo, values: [k.mStart, k.mSpan, k.mEnd, k.v, k.t, k.nSpan].map((x) => fmt(x, 1)), ratio: ratios[i]!.ratio, ok: ratios[i]!.ratio <= 1 + 1e-6 })),
});

function comboRatios(d: BeamDemand, c: BeamContext, t: Aci08Mat, a: BeamAdopted, hogging: boolean): ComboRatio[] {
  const sd = a.stirrups.dia, own = flexuralCage(a), S = barsAt(own, 'start'), M = barsAt(own, 'span'), E = barsAt(own, 'end');
  const cases = shearCases(d, c, t, a, hogging).slice(1), legs = Math.max(1, a.stirrups.legs);
  const alProvided = sideBarsPlaced(a).area + 2 * torsionOnFace(a.torsionLong);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  type Faces = { top: BarGroup[]; bottom: BarGroup[] };
  const strength = (bars: Faces, sag: boolean, n: number) => (sag ? phiMnOf(d, c, t, bars.bottom, bars.top, sd, true, n) : phiMnOf(d, c, t, bars.top, bars.bottom, sd, false, n));
  return d.combos.map((k, i) => {
    const at = (m: number, bars: Faces, n: number, sag: boolean) => (sag === m >= 0 ? ratioOf(Math.abs(m), strength(bars, sag, n)) : 0);
    const bars = { start: [S, k.nStart], span: [M, k.nSpan], end: [E, k.nEnd] } as const;
    const peak = (sec: SectionName, sag: boolean) => strength(bars[sec][0], sag, bars[sec][1]);
    const sp = peakSection(d, k.xPos) ?? 'span', sn = peakSection(d, k.xNeg), moment = { start: k.mStart, span: k.mSpan, end: k.mEnd };
    const carries = (b: Faces, n: number) => !!stripAtAxial(beamStrip(d, c, b.bottom, b.top, sd, true).strip, t, n);
    const axial = Math.max(...SECTION_NAMES.map((s) => zeroMomentRatio(moment[s], bars[s][1], () => carries(bars[s][0], bars[s][1]))));
    const pos = Math.max(axial, at(k.mStart, S, k.nStart, true), at(k.mSpan, M, k.nSpan, true), at(k.mEnd, E, k.nEnd, true), ratioOf(k.mPos, peak(sp, true)));
    const neg = Math.max(at(k.mStart, S, k.nStart, false), at(k.mSpan, M, k.nSpan, false), at(k.mEnd, E, k.nEnd, false),
      ratioOf(k.mNeg, sn ? peak(sn, false) : Math.min(strength(S, false, k.nStart), strength(E, false, k.nEnd), strength(M, false, k.nSpan))));
    const { sh, tor } = cases[i]!, spacing = Math.max(ratioOf(a.stirrups.spacing, spacingOf(cases[i]!)), legs >= legsOf(cases[i]!, d, c, t, sd) ? 0 : 2);
    const stir = Math.max(ratioOf(perLegOf(cases[i]!, legs), perLegProvided), spacing > 1 + 1e-9 ? spacing : 0), al = tor.design ? ratioOf(tor.al, alProvided) : 0;
    const vr = phiVnOf(t, sh, a.stirrups), shear = ratioOf(Math.min(sh.vu, sh.ceiling), vr), section = Math.max(ratioOf(sh.vu, sh.ceiling), tor.design ? tor.stress / tor.stressMax : 0);
    return { combo: k.combo, pos, neg, stir, shear, section, al, ratio: Math.max(pos, neg, stir, ratioOf(sh.vu, vr), section, al) };
  });
}

function dataSteps(d: BeamDemand, c: BeamContext, t: Aci08Mat, f: Fmt): StepGroup {
  const src = (s: { source?: { combo: string } }) => (s.source ? ` (${s.source.combo})` : '');
  const sec = (name: SectionName): Step => {
    const e = sectionOf(d, name);
    return { label: `rcSheets.sec.${name}`, formula: `x = ${f(e.x)} m`, value: `M⁺ = ${f(e.pos.value)}${src(e.pos)} · M⁻ = ${f(e.neg.value)}${src(e.neg)} kN·m` };
  };
  return {
    title: 'rcSheets.g.data',
    steps: [
      { label: 'rcSheets.s.section', formula: 'bw × h · ℓ', value: `${f(d.b * 100, 0)} × ${f(d.h * 100, 0)} cm · ${f(d.length)} m` },
      ...materialSteps(t, f),
      { label: 'rcSheets.s.cover', formula: 'cc', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'Mu(x = c) · Vu, Tu(x = c + d)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; d = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.s.flange', formula: `bf · hf (${t.set.ref('8.12')})`, value: `bf = ${f(d.flange.bf * 100, 0)} cm; hf = ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start'), sec('span'), sec('end'),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6 ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'Vu', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'Tu', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
    ],
  };
}

function flexureSteps(title: string, t: Aci08Mat, need: SectionNeed, bars: BarGroup[], fl: Aci08Flexure[], f: Fmt): StepGroup {
  const r = need.r, { ref } = t.set;
  const steps: Step[] = [
    { label: `rcSheets.sec.${need.s}`, formula: `Mu = ${f(need.env.value)} kN·m; Pu = ${f(need.n)} kN`, value: need.env.source?.combo ?? '' },
    { label: 'rcSheets.s.d', formula: 'd = h − cc − Øe − Ø/2', value: `${f(r.d * 100, 1)} cm` },
    ...(need.env.value <= 1e-6 ? [{ label: 'rcSheets.s.noMoment', value: '' }] : [
      { label: 'rcSheets.s.c', formula: `C = 0.85·f'c·b·β1·c; φ·ΣF = Pu (${ref('10.2')})`, value: `${f(r.c * 100, 2)} cm` },
      ...(r.asComp > 1e-6 ? [{ label: 'rcSheets.s.compression', formula: `As,lim (εt = ${f(t.epsTension * 1000, 1)} ‰) = ${f(r.asLim)} cm²; A's = ΔMn/((d − d')·f's)`, value: `${f(r.asComp)} cm²` }] : []),
      { label: 'rcSheets.s.asStrength', formula: 'φMn(As) = Mu', value: `${f(r.as)} cm²`, ok: !r.impossible },
    ]),
    { label: 'rcSheets.s.asMin', formula: `${t.set.minSteel.cracking ? "max(0.22·√f'c·bw·d/fy; As(φMn = 1.2·Mcr))" : "max(0.25·√f'c; 1.4)·bw·d/fy"}${need.r.always ? ` (${ref('10.5.1')})` : ` ≤ 4/3·As (${ref('10.5.1, 10.5.3')})`}`, value: `${f(r.asMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${f(r.asReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.asReq - 1e-6 },
  ];
  for (const k of fl.filter((x) => x.mu > 1e-6)) steps.push({ label: `rcSheets.sec.${k.section}`, formula: `d = ${f(k.d * 100, 1)} cm; εt = ${f(k.epsT * 1000, 1)} ‰; φ = ${f(k.phi, 3)}`, value: `φMn = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  return { title, steps };
}

function shearSteps(t: Aci08Mat, e: Evaluation, st: Stirrups, f: Fmt): StepGroup {
  const s = e.shear.sh, { ref } = t.set;
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: `Vu; Pu = ${f(s.nu)} kN`, value: `${f(s.vu)} kN${e.shear.combo ? ` (${e.shear.combo})` : ''}` },
      { label: 'rcSheets.s.vc', formula: t.set.ntc ? `Vc = (0.17·√f'c + Nu/(6·Ag))·bw·d; 0.08·√f'c ≤ Vc/(bw·d) ≤ 0.42·√f'c (${ref('11.2.1')})` : s.nu < -1e-9 ? `Vc = 0.17·(1 + 0.29·Nu/Ag)·√f'c·bw·d (${ref('11.2.2.3')})` : `Vc = 0.17·(1 + Nu/(14·Ag))·√f'c·bw·d (${ref('11.2.1')})`, value: `${f(s.vc)} kN` },
      { label: 'rcSheets.s.vs', formula: `Vs = Vu/φ − Vc ≤ 0.66·√f'c·bw·d; φ = ${f(t.set.phiShear)}`, value: `${f(Math.max(0, s.vu / t.set.phiShear - s.vc))} ≤ ${f(s.vsMax)} kN`, ok: e.ok.ceiling },
      { label: 'rcSheets.s.avReq', formula: 'Av/s = Vs/(fyt·d)', value: `${f(s.avReq)} cm²/m` },
      { label: 'rcSheets.s.avMin', formula: `max(0.062·√f'c; 0.35)·bw/fyt (${ref('11.4.6.3')})`, value: `${f(s.avMin)} cm²/m` },
      { label: 'rcSheets.s.sMax', formula: "min(d/2; 600 mm); Vs > 0.33·√f'c·bw·d → min(d/4; 300 mm)", value: `${f(e.sShear * 100, 1)} cm` },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(st), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'φ·(Vc + Av·fyt·d/s) ≥ Vu', value: `${f(e.phiVn)} ≥ ${f(s.vu)} kN`, ok: e.ok.shear },
    ],
  };
}

function torsionSteps(t: Aci08Mat, c: BeamContext, e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const r = e.torsion.tor, s = e.section.tor, { ref } = t.set;
  const limit: Step = { label: 'rcSheets.s.tth', formula: `φ·0.083·√f'c·Acp²/pcp (${ref('11.5.1')})`, value: `${f(r.threshold)} kN·m` };
  if (!r.design) return { title: 'rcSheets.g.torsion', steps: [limit, { label: 'rcSheets.s.torsionNeglected', formula: 'Tu ≤ Tth', value: `${f(r.tu)} kN·m`, ok: true }] };
  return {
    title: 'rcSheets.g.torsion',
    steps: [
      limit,
      ...(c.torsion === 'compatibility' ? [{ label: 'rcSheets.s.compatibility', formula: `Tu ≤ φ·0.33·√f'c·Acp²/pcp = ${f(r.cracking)} kN·m (${ref('11.5.2.2')})`, value: `${f(r.tuDesign)} kN·m` }] : []),
      { label: 'rcSheets.s.torsionSection', formula: `√((Vu/bw·d)² + (Tu·ph/1.7·Aoh²)²) ≤ φ·(Vc/bw·d + 0.66·√f'c) (${ref('11.5.3.1')})`, value: `${f(s.stress)} ≤ ${f(s.stressMax)} MPa`, ok: s.sectionOk },
      { label: 'rcSheets.s.atReq', formula: 'At/s = Tu/(φ·2·0.85·Aoh·fyt)', value: `${f(r.atS)} cm²/m` },
      { label: 'rcSheets.s.legReq', formula: 'max(Av/(n·s) + At/s; Av,min/(n·s))', value: `${f(e.perLegRequired)} cm²/m` },
      { label: 'rcSheets.s.legProv', formula: `${stirrupsLabel(a.stirrups)}: Ab/s`, value: `${f(e.perLegProvided)} cm²/m`, ok: e.ok.stirrups },
      { label: 'rcSheets.s.alMin', formula: `0.42·√f'c·Acp/fy − (At/s)·ph·fyt/fy (${ref('11.5.5.3')})`, value: `${f(r.alMin)} cm²` },
      { label: 'rcSheets.s.alReq', formula: 'max((At/s)·ph·fyt/fy; Aℓ,min)', value: `${f(r.al)} cm²` },
      { label: 'rcSheets.s.alProv', formula: sidesLabel(a.torsionLong, f), value: `${f(e.alProvided)} cm²`, ok: e.ok.al && e.ok.alSpacing },
    ],
  };
}
