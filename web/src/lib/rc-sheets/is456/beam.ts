import { barArea, faceLayout, groupsArea, groupsLabel, moreStirrup, proposeBeamFace, proposeStirrups, roundDown, stirrupsLabel } from '../bars';
import { axialOnlyChecks, beamBarWhere, shearDepth, zeroMomentRatio, compressionMargin, hangerBar, peakSection, searchFaces } from '../beam-row';
import { SECTION_NAMES, type BeamContext, type BeamDemand, type BeamRow, type SectionName } from '../beam-row';
import { heldByDia, heldChecks, heldNeed, heldTie, type HeldNeed } from '../held-bars';
import { tieDiaFor, tieMaxOf } from './column-design';
import type { Fmt } from '../format';
import { holdsSkin, perimeterBars, settled, skinCheck, webOf, type SkinNeed } from '../side-bars';
import { check, flangeUnknownCheck, missingForceCheck, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type MeshBars, type Step, type StepGroup, type Stirrups, isGenerous } from '../types';
import { is456Mat, xuMaxRatio, type Is456Mat } from './basis';
import { barsAt, beamStrip, equivalent, flexChecks, flexHolds, flexureNeeds, mrOf, sectionOf, torsionMoment, type SectionNeed, type Is456Flexure } from './beam-flexure';
import { shearState, stirrupFy, torsionState, vrOf, type ShearState, type TorsionState } from './beam-shear';
import { materialSteps } from './steps';
import { stripAtAxial } from './section';
import { legsAcross } from '../ts500/beam';
import { withCriterion } from '../criteria';
import { closerFace, faceSpacing, maxClearSpacing, type FaceSpacing } from './bar-spacing';

const MAX_ITERATIONS = 12;

interface Requirement { held: (a: BeamAdopted) => HeldNeed | null; bottom: number; top: number; bySection: BeamRow['req']['bySection']; legs: number }

interface ShearCase { combo: string; sh: ShearState; tor: TorsionState }

/** `section`, what no stirrup raises: the concrete's own limit. */
interface ComboRatio { combo: string; pos: number; neg: number; stir: number; shear: number; section: number; ratio: number }

interface Evaluation {
  held: HeldNeed | null;
  flex: Is456Flexure[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean;
  sh: ShearState; tor: TorsionState; vr: number; legs: number; reqLegs: number;
  shear: ShearCase; spacing: ShearCase; torsion: ShearCase; vdMax: number; vmaxCase: ShearCase;
  perLegProvided: number; perLegRequired: number; /** What one leg needs however many there are, cm²/m: torsion is the outer ones' alone. */ perLegLeast: number; sMax: number; sShear: number;
  rhoTop: number; rhoBottom: number;
  cage: BeamAdopted; side: SkinNeed | null; twisted: boolean; sideProvided: number;
  apart: { max: number; bottom: FaceSpacing | null; top: FaceSpacing | null };
  combos: ComboRatio[];
  ok: { shear: boolean; vmax: boolean; stirrups: boolean; spacing: boolean; combos: boolean; legs: boolean; rhoMax: boolean; side: boolean; apart: boolean };
  all: boolean;
}

/** 100·As/(b·d) of the tension face at the ends, the weaker end: the steel Table 19 reads where the shear is largest. */
function supportPt(d: BeamDemand, c: BeamContext, a: BeamAdopted, hogging: boolean): number {
  const face = (s: SectionName) => (hogging ? barsAt(a, s).top : barsAt(a, s).bottom);
  const pt = (s: SectionName) => {
    const g = face(s);
    const dd = d.h - faceLayout(g, d.b, c.cover, a.stirrups.dia).centroidFromFace;
    return 100 * groupsArea(g) * 1e-4 / (d.b * Math.max(dd, 1e-3));
  };
  return Math.min(pt('start'), pt('end'));
}

function shearCases(d: BeamDemand, c: BeamContext, t: Is456Mat, a: BeamAdopted, hogging: boolean): ShearCase[] {
  const depth = shearDepth(d, c, a, hogging);
  const pt = supportPt(d, c, a, hogging);
  const longDia = Math.max(...[...a.top, ...a.bottom].filter((g) => g.count > 0).map((g) => g.dia), 12);
  const one = (combo: string, v: number, n: number, tq: number): ShearCase => {
    const tDesign = c.torsion === 'compatibility' ? 0 : Math.abs(tq);
    const sh = shearState(t, d.b, d.h, depth, Math.abs(v), n, pt, tDesign);
    return { combo, sh, tor: torsionState(t, c, d.b, d.h, sh, tq, c.torsion, a.stirrups.dia, longDia) };
  };
  return [one(d.vu.source?.combo ?? '', d.vu.value, d.nAtV, d.tu.value), ...d.combos.map((k) => one(k.combo, k.v, k.nV, k.t))];
}

const governing = (cases: ShearCase[], f: (k: ShearCase) => number) => cases.reduce((w, k) => (f(k) > f(w) + 1e-12 ? k : w));

const perLegOf = (k: ShearCase, legs: number): number =>
  k.tor.design ? Math.max(k.tor.asv, k.tor.asvMin, k.sh.swMin) / 2 : Math.max(k.sh.swReq, k.sh.swMin) / legs;

/** The equivalent moment of 41.4.2 the beam's flexure carries: that of the case with the most torsion designed. */
const beamMt = (cases: ShearCase[]): number => Math.max(0, ...cases.map((k) => k.tor.mt));

/** 26.5.1.7(b): a beam designed for torsion past 450 mm takes longitudinal bars on its side faces as 26.5.1.3 asks, 0.1 % of the web at most min(300 mm; bw) apart; the sheets carry them as its longitudinal torsion bars. */
export function sideBarsOf(d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>, torsion: boolean): SkinNeed | null {
  if (!torsion || Math.max(d.b, d.h) <= 0.45 + 1e-9) return null;
  const zone = d.h - 2 * (c.cover + c.stirrupDia / 1000 + 0.02);
  const perFace = Math.max(1, Math.ceil(zone / Math.min(0.3, d.b) - 1e-9) - 1);
  return { perSide: perFace, dia: 10, area: 0.001 * d.b * d.h * 1e4 };
}

function evaluate(d: BeamDemand, c: BeamContext, t: Is456Mat, given: BeamAdopted, req: Requirement): Evaluation {
  const sd = given.stirrups.dia, web = webOf(d, c.cover, sd), a = settled(given, web, null);
  const cases = shearCases(d, c, t, a, req.top > 0);
  const mt = beamMt(cases);
  const flex = flexChecks(c, t, d, a, mt);
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const { sh, tor } = cases[0]!;
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  const perLegRequired = Math.max(...cases.map((k) => perLegOf(k, legs)));
  const limit = (k: ShearCase) => Math.min(k.sh.sMax, k.tor.sMax);
  const spacing = governing(cases, (k) => -limit(k)), held = req.held(a), sShear = limit(spacing), sMax = Math.min(held?.spacing ?? Infinity, sShear);
  const shear = governing(cases, (k) => ratioOf(k.sh.ve, vrOf(t, k.sh, a.stirrups)));
  const vr = vrOf(t, shear.sh, a.stirrups);
  const torsion = governing(cases, (k) => k.tor.tdDesign);
  const vmaxCase = governing(cases, (k) => ratioOf(k.sh.ve, k.sh.vmax));
  const vdMax = Math.max(...cases.map((k) => k.sh.ve));
  const area = (face: 'top' | 'bottom') => Math.max(...SECTION_NAMES.map((s) => groupsArea(barsAt(a, s)[face])));
  const rhoTop = area('top') * 1e-4 / (d.b * d.h), rhoBottom = area('bottom') * 1e-4 / (d.b * d.h);
  const combos = comboRatios(d, c, t, a, req.top > 0);
  const twisted = cases.some((k) => k.tor.design), side = twisted ? sideBarsOf(d, c, true) : webSkin(d, c);
  const sideProvided = a.torsionLong ? a.torsionLong.count * barArea(a.torsionLong.dia) : 0;
  const apart = { max: maxClearSpacing(t.fy), bottom: faceSpacing(d, c, a, 'bottom'), top: faceSpacing(d, c, a, 'top') };
  const ok = {
    apart: Math.max(apart.bottom?.s ?? 0, apart.top?.s ?? 0) <= apart.max + 1e-6,
    shear: shear.sh.ve <= vr + 1e-6, vmax: vmaxCase.sh.ve <= vmaxCase.sh.vmax + 1e-6,
    stirrups: perLegProvided >= perLegRequired - 1e-6, spacing: a.stirrups.spacing <= sMax + 1e-6,
    combos: combos.every((k) => k.ratio <= 1 + 1e-6), legs: a.stirrups.legs >= req.legs,
    rhoMax: rhoTop <= 0.04 + 1e-9 && rhoBottom <= 0.04 + 1e-9,
    side: !side || holdsSkin(a, side),
  };
  const areaOk = (sign: 'pos' | 'neg') => req.bySection.filter((x) => x.sign === sign).every((x) => groupsArea(barsAt(a, x.section)[sign === 'pos' ? 'bottom' : 'top']) >= x.req - 1e-6);
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && Object.values(ok).every(Boolean) && heldByDia(held, a);
  return { cage: a, held, flex, twisted, fitBottom, fitTop, areaBottom, areaTop, sh, tor, shear, spacing, torsion, vdMax, vmaxCase, vr, legs, reqLegs: req.legs, perLegProvided, perLegRequired, perLegLeast: Math.max(...cases.map((k) => perLegOf(k, Infinity))), sMax, sShear, rhoTop, rhoBottom, side, sideProvided, apart, combos, ok, all };
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => x >= 10 && x <= 32);

const bumpFace = (groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number) =>
  proposeBeamFace(groupsArea(groups) + barArea(groups.find((g) => g.count > 0)?.dia ?? 16) * 0.999, d.b, d.h, c.cover, sd, LONG(c));

const sideGroup = (d: BeamDemand, c: BeamContext, need: SkinNeed) => perimeterBars(webOf(d, c.cover, c.stirrupDia), null, need, (f) => beamBarWhere(c, f));

const webSkin = (d: BeamDemand, c: BeamContext): SkinNeed | null => ((s) => (s ? { perSide: s.perSide, dia: s.mesh.dia, area: s.need } : null))(proposeSkin(d, c, false));

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext): BeamAdopted {
  const sd = a.stirrups.dia;
  const next: BeamAdopted = JSON.parse(JSON.stringify(a));
  const pos = e.flex.filter((f) => f.sign === 'pos' && !f.ok), neg = e.flex.filter((f) => f.sign === 'neg' && !f.ok);
  const over = (k: 'pos' | 'neg' | 'stir' | 'shear') => e.combos.some((x) => x[k] > 1 + 1e-6);
  if (pos.some((f) => !f.ductile)) next.top = bumpFace(next.top, d, c, sd);
  else if (pos.length || !e.areaBottom || over('pos')) next.bottom = bumpFace(next.bottom, d, c, sd);
  if (neg.some((f) => !f.ductile)) next.bottom = bumpFace(next.bottom, d, c, sd);
  else if (neg.length || !e.areaTop || over('neg')) next.top = bumpFace(next.top, d, c, sd);
  if (!e.fitBottom) next.bottom = proposeBeamFace(groupsArea(next.bottom), d.b, d.h, c.cover, sd, LONG(c));
  if (!e.fitTop) next.top = proposeBeamFace(groupsArea(next.top), d.b, d.h, c.cover, sd, LONG(c));
  if ((e.apart.bottom?.s ?? 0) > e.apart.max + 1e-6) next.bottom = closerFace(next.bottom, d, c, sd, c.mat.fy);
  if ((e.apart.top?.s ?? 0) > e.apart.max + 1e-6) next.top = closerFace(next.top, d, c, sd, c.mat.fy);
  if (!e.ok.legs) next.stirrups.legs = e.reqLegs;
  if (e.held && !heldByDia(e.held, next)) next.stirrups.dia = heldTie(e.held, next, c);
  if (Math.min(e.shear.sh.ve, e.shear.sh.vmax) > e.vr + 1e-6 || !e.ok.stirrups || !e.ok.spacing || over('stir') || over('shear')) {
    if (!e.ok.spacing && next.stirrups.spacing > e.sMax + 1e-9) next.stirrups.spacing = roundDown(e.sMax);
    else {
      const more = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(e.sMax)));
      if (more) next.stirrups = more;
      else if (e.perLegLeast <= e.perLegProvided + 1e-6) next.stirrups.legs += 2;
    }
  }
  if (!e.ok.side && e.side) {
    next.torsionLong = sideGroup(d, c, e.side);
  }
  return next;
}

/** Side-face bars of 26.5.1.3 over a web deeper than 750 mm, 0.1 % of the web on both faces at most min(300 mm; bw) apart; a beam designed for torsion carries them as `sideBarsOf`. */
export function proposeSkin(d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>, torsion: boolean): { mesh: MeshBars; need: number; area: number; perSide: number } | null {
  if (!(d.h > 0.75 + 1e-9) || torsion) return null;
  const zone = d.h - 2 * (c.cover + c.stirrupDia / 1000 + 0.02);
  const need = 0.001 * d.b * d.h * 1e4;
  const sMax = Math.min(0.3, d.b);
  for (let n = Math.max(1, Math.ceil(zone / sMax) - 1); n <= 20; n++) {
    const dia = [10, 12, 16, 20].find((x) => 2 * n * barArea(x) >= need - 1e-9);
    if (dia) return { mesh: { dia, spacing: zone / (n + 1) }, need, area: 2 * n * barArea(dia), perSide: n };
  }
  return { mesh: { dia: 20, spacing: zone / 21 }, need, area: 40 * barArea(20), perSide: 20 };
}

export function beamRow(d: BeamDemand, c: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
  const t = is456Mat(c.mat);
  const first = flexureNeeds(c, t, d, 0);
  const estimate: BeamAdopted = {
    bottom: proposeBeamFace(Math.max(...first.pos.map((x) => x.r.asReq)), d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    top: proposeBeamFace(Math.max(...first.neg.map((x) => x.r.asReq)), d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    stirrups: { dia: c.stirrupDia, legs: 2, spacing: 0.15 },
  };
  const mt0 = beamMt(shearCases(d, c, t, adopted ?? estimate, d.negAny.value > 1e-6 || first.neg.some((x) => x.env.value > 1e-6)));
  const needs = flexureNeeds(c, t, d, mt0);
  const heavier = (p: SectionNeed, q: SectionNeed) => (q.r.asReq > p.r.asReq + 1e-9 || (Math.abs(q.r.asReq - p.r.asReq) <= 1e-9 && q.env.value > p.env.value) ? q : p);
  const gPos = needs.pos.reduce(heavier);
  const hogging = needs.neg.filter((x) => x.env.value > 1e-6);
  const gNeg = (hogging.length ? hogging : needs.neg).reduce(heavier);
  const bottomReq = gPos.r.asReq, topReq = hogging.length ? gNeg.r.asReq : 0;
  const bySection = [
    ...needs.pos.filter((x) => x.env.value > 1e-6 || x.s === 'span').map((x) => ({ section: x.s, sign: 'pos' as const, req: x.r.asReq })),
    ...hogging.map((x) => ({ section: x.s, sign: 'neg' as const, req: x.r.asReq })),
  ];
  const d0 = gPos.r.d;
  const req: Requirement = {
    bottom: bottomReq, top: topReq, bySection, legs: legsAcross(d.b, c.cover, c.stirrupDia, d0),
    held: (x) => heldNeed(x, { top: compTop > 1e-6, bottom: compBottom > 1e-6 }, Math.min(d.b, d.h), { spacingClause: '26.5.1.2, 26.5.3.2(c)(1)', diaClause: '26.5.1.2, 26.5.3.2(c)(2)', tieDia: tieDiaFor, spacing: (thinnest, _tie, side) => tieMaxOf(thinnest, side) }),
  };
  const cases0 = shearCases(d, c, t, estimate, topReq > 0);
  const legs = req.legs;
  const perLeg = Math.max(...cases0.map((k) => perLegOf(k, legs)));
  const sMax = Math.min(...cases0.map((k) => Math.min(k.sh.sMax, k.tor.sMax)));

  const compression = (list: SectionNeed[]) => compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6).map((x) => x.r.asComp));
  const compTop = compression(needs.pos), compBottom = compression(hogging);
  const initial: BeamAdopted = {
    bottom: proposeBeamFace(Math.max(bottomReq, compBottom), d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    top: topReq > 0 || compTop > 0 ? proposeBeamFace(Math.max(topReq, compTop), d.b, d.h, c.cover, c.stirrupDia, c.diameters) : [{ count: 2, dia: hangerBar(c) }],
    stirrups: proposeStirrups(perLeg, legs, roundDown(sMax), c),
    ...((side) => (side ? { torsionLong: sideGroup(d, c, side) } : {}))(cases0.some((k) => k.tor.design) ? sideBarsOf(d, c, true) : webSkin(d, c)),
  };
  let proposed = initial, iterations = 0;
  let ev = evaluate(d, c, t, proposed, req);
  const loop = () => {
    for (let k = 0; !ev.all && k < MAX_ITERATIONS; k++) {
      iterations++;
      proposed = improve(proposed, ev, d, c);
      ev = evaluate(d, c, t, proposed, req);
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const mt = beamMt(shearCases(d, c, t, proposed, req.top > 0));
    const faces = searchFaces(ev.cage, Math.max(bottomReq, compBottom), Math.max(topReq, compTop), d, c, (x) => flexHolds(c, t, d, x, mt));
    proposed = faces ?? { ...ev.cage, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, t, proposed, req);
    if (faces) loop();
  }
  const e = adopted ? evaluate(d, c, t, adopted, req) : ev, a = e.cage;
  proposed = ev.cage;
  const verifications = checks(d, t, e, a, bottomReq, topReq, fmt);
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
  verifications.unshift(...flangeUnknownCheck(d));
  if (missing) verifications.unshift(missing);
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);
  const mtUsed = beamMt(shearCases(d, c, t, a, req.top > 0));
  const steps: StepGroup[] = [
    dataSteps(d, c, t, fmt),
    flexureSteps('rcSheets.g.flexBottom', t, gPos, a.bottom, e.flex.filter((x) => x.sign === 'pos'), mtUsed, fmt),
    ...(topReq > 0 ? [flexureSteps('rcSheets.g.flexTop', t, gNeg, a.top, e.flex.filter((x) => x.sign === 'neg'), mtUsed, fmt)] : []),
    shearSteps(d, t, e, a.stirrups, fmt),
    torsionSteps(c, e, a, fmt),
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As(d) → Mu,r ≥ Mu; xu ≤ xu,max; s ≤ s,max', value: String(iterations), ok: ev.all }],
    },
  ];
  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: { bottom: bottomReq, top: topReq, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.perLegRequired, legs: e.legs, sMax: e.sMax, al: e.side?.area ?? 0, torsionNeglected: !e.torsion.tor.design, tuDesign: e.torsion.tor.tdDesign, bySection, ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}) },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications,
    wide: (['bottom', 'top'] as const).flatMap((face) => { const x = e.apart[face]; return x && x.s > e.apart.max + 1e-6 ? [{ face, x: x.x, run: true }] : []; }),
    combos: comboTable(d, c, t, a, topReq > 0, fmt),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

function checks(d: BeamDemand, t: Is456Mat, e: Evaluation, a: BeamAdopted, bottomReq: number, topReq: number, fmt: Fmt): CheckLine[] {
  const loaded = e.flex.filter((x) => x.mu > 1e-6);
  const worstDuctile = loaded.reduce<Is456Flexure | undefined>((w, x) => (!w || x.epsT < w.epsT ? x : w), undefined);
  const sh = e.shear.sh, tor = e.torsion.tor;
  const rho = Math.max(e.rhoTop, e.rhoBottom);
  return [
    ...loaded.map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.phiMn >= x.mu - 1e-6, {
      clause: tor.design ? '38.1, 41.4.2' : '38.1', demand: `${fmt(x.mu)} kN·m`, capacity: `${fmt(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn),
    })),
    ...axialOnlyChecks(e.flex, '38.1', fmt),
    ...(worstDuctile ? [check('rcSheets.is456.v.ductility', worstDuctile.epsT >= t.epsLimit - 1e-9, { clause: '38.1(f)', demand: `εs = ${fmt(worstDuctile.epsT * 1000, 2)} ‰`, capacity: `≥ 0.87·fy/Es + 0.002 = ${fmt(t.epsLimit * 1000, 2)} ‰`, ratio: ratioOf(t.epsLimit, worstDuctile.epsT) })] : []),
    check('rcSheets.is456.v.rhoMax', e.ok.rhoMax, { clause: '26.5.1.1(b), 26.5.1.2', demand: `${fmt(rho * 100, 2)} %`, capacity: '≤ 0.04·b·D', ratio: rho / 0.04 }),
    check('rcSheets.v.minBottom', e.areaBottom, { clause: '26.5.1.1(a)', demand: `${fmt(bottomReq)} cm²`, capacity: `${fmt(groupsArea(a.bottom))} cm²`, ratio: ratioOf(bottomReq, groupsArea(a.bottom)) }),
    ...(topReq > 0 ? [check('rcSheets.v.minTop', e.areaTop, { clause: '26.5.1.1(a)', demand: `${fmt(topReq)} cm²`, capacity: `${fmt(groupsArea(a.top))} cm²`, ratio: ratioOf(topReq, groupsArea(a.top)) })] : []),
    check('rcSheets.v.fitBottom', e.fitBottom, { clause: '26.3.2', capacity: '≥ max(Ø; 25 mm)' }),
    check('rcSheets.v.fitTop', e.fitTop, { clause: '26.3.2', capacity: '≥ max(Ø; 25 mm)' }),
    ...(e.apart.bottom || e.apart.top ? [((s) => check('rcSheets.v.crack', e.ok.apart, { clause: '26.3.3(a), 43.1', demand: `${fmt(s * 1000, 0)} mm`, capacity: `≤ ${fmt(e.apart.max * 1000, 0)} mm`, ratio: ratioOf(s, e.apart.max) }))(Math.max(e.apart.bottom?.s ?? 0, e.apart.top?.s ?? 0))] : []),
    check('rcSheets.is456.v.shearMax', e.ok.vmax, { clause: tor.design ? '40.2.3, 41.3.1' : '40.2.3', demand: `τv = ${fmt(e.vmaxCase.sh.tauV, 2)} MPa`, capacity: `τc,max = ${fmt(e.vmaxCase.sh.tauCMax, 2)} MPa`, ratio: ratioOf(e.vmaxCase.sh.ve, e.vmaxCase.sh.vmax) }),
    check('rcSheets.v.shear', e.ok.shear, { clause: tor.design ? '40.4, 41.4.3' : '40.4', demand: `${fmt(sh.ve)} kN`, capacity: `${fmt(e.vr)} kN`, ratio: ratioOf(sh.ve, e.vr) }),
    check('rcSheets.v.stirrupsVT', e.ok.stirrups, { clause: tor.design ? '41.4.3, 26.5.1.6' : '40.4, 26.5.1.6', demand: `${fmt(e.perLegRequired)} cm²/m`, capacity: `${fmt(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
    check('rcSheets.v.stirrupSpacing', a.stirrups.spacing <= e.sShear + 1e-6, { clause: tor.design ? '26.5.1.5, 26.5.1.7' : '26.5.1.5', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sShear * 100, 1)} cm` }),
    ...heldChecks(e.held, a, fmt),
    ...(e.reqLegs > 2 ? [check('rcSheets.v.stirrupLegs', e.ok.legs, { clause: withCriterion('ACI 318-19 §9.7.6.2.2'), demand: String(a.stirrups.legs), capacity: `≥ ${e.reqLegs}` })] : []),
    ...(d.tu.value > 1e-6 && !tor.design ? [check('rcSheets.is456.v.torsionMinOnly', true, { clause: tor.compatibility ? '41.1' : '41.3.2', demand: tor.compatibility ? '—' : `τve = ${fmt(e.torsion.sh.tauV, 2)} MPa`, capacity: tor.compatibility ? '—' : `≤ τc = ${fmt(e.torsion.sh.tauC, 2)} MPa` })] : []),
    ...(e.side ? [e.twisted ? skinCheck('rcSheets.is456.v.sideBars', '26.5.1.7(b), 26.5.1.3', a, e.side, fmt) : skinCheck('rcSheets.is456.v.skin', '26.5.1.3', a, e.side, fmt)] : []),
    ...((w) => (w ? [check('rcSheets.v.everyCombo', e.ok.combos, { clause: '38.1, 40.4', demand: w.combo, ratio: w.ratio })] : []))(e.combos.reduce<ComboRatio | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined)),
  ];
}

function comboTable(d: BeamDemand, c: BeamContext, t: Is456Mat, a: BeamAdopted, hogging: boolean, fmt: Fmt): ComboTable {
  const ratios = comboRatios(d, c, t, a, hogging);
  return {
    headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'],
    rows: d.combos.map((k, i) => ({ combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(k.v, 1), fmt(k.t, 1), fmt(k.nSpan, 1)], ratio: ratios[i]!.ratio, ok: ratios[i]!.ratio <= 1 + 1e-6 })),
  };
}

function comboRatios(d: BeamDemand, c: BeamContext, t: Is456Mat, a: BeamAdopted, hogging: boolean): ComboRatio[] {
  const sd = a.stirrups.dia;
  const S = barsAt(a, 'start'), M = barsAt(a, 'span'), E = barsAt(a, 'end');
  const cases = shearCases(d, c, t, a, hogging).slice(1);
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  return d.combos.map((k, i) => {
    const { sh, tor } = cases[i]!;
    const mt = tor.design ? torsionMoment(tor.tdDesign, d.b, d.h) : 0;
    const mr = (bars: { top: BarGroup[]; bottom: BarGroup[] }, sag: boolean, n: number) => (sag ? mrOf(d, c, t, bars.bottom, bars.top, sd, true, n) : mrOf(d, c, t, bars.top, bars.bottom, sd, false, n));
    const at = (m: number, bars: { top: BarGroup[]; bottom: BarGroup[] }, n: number, sag: boolean) => {
      const own = sag ? Math.max(0, m) : Math.max(0, -m), other = sag ? Math.max(0, -m) : Math.max(0, m);
      const me = equivalent(own, other, mt);
      return me > 1e-9 ? ratioOf(me, mr(bars, sag, n)) : 0;
    };
    const bars = { start: [S, k.nStart], span: [M, k.nSpan], end: [E, k.nEnd] } as const;
    const peak = (sec: SectionName, sag: boolean) => mr(bars[sec][0], sag, bars[sec][1]);
    const sp = peakSection(d, k.xPos) ?? 'span', sn = peakSection(d, k.xNeg);
    const carries = (b: { top: BarGroup[]; bottom: BarGroup[] }, n: number) => !!stripAtAxial(beamStrip(d, c, b.bottom, b.top, sd, true).strip, t, n);
    const moment = { start: k.mStart, span: k.mSpan, end: k.mEnd };
    const axial = Math.max(...SECTION_NAMES.map((s) => zeroMomentRatio(moment[s], bars[s][1], () => carries(bars[s][0], bars[s][1]))));
    const pos = Math.max(axial, at(k.mStart, S, k.nStart, true), at(k.mSpan, M, k.nSpan, true), at(k.mEnd, E, k.nEnd, true), ratioOf(k.mPos + mt, peak(sp, true)));
    const neg = Math.max(at(k.mStart, S, k.nStart, false), at(k.mSpan, M, k.nSpan, false), at(k.mEnd, E, k.nEnd, false),
      k.mNeg > 1e-9 ? ratioOf(k.mNeg + mt, sn ? peak(sn, false) : Math.min(mr(S, false, k.nStart), mr(E, false, k.nEnd), mr(M, false, k.nSpan))) : 0);
    const spacing = ratioOf(a.stirrups.spacing, Math.min(sh.sMax, tor.sMax));
    const stir = Math.max(ratioOf(perLegOf(cases[i]!, legs), perLegProvided), spacing > 1 + 1e-9 ? spacing : 0);
    const vr = vrOf(t, sh, a.stirrups), shear = ratioOf(Math.min(sh.ve, sh.vmax), vr), section = ratioOf(sh.ve, sh.vmax);
    return { combo: k.combo, pos, neg, stir, shear, section, ratio: Math.max(pos, neg, stir, ratioOf(sh.ve, vr), section) };
  });
}

function dataSteps(d: BeamDemand, c: BeamContext, t: Is456Mat, f: Fmt): StepGroup {
  const src = (s: { source?: { combo: string } }) => (s.source ? ` (${s.source.combo})` : '');
  const sec = (name: SectionName): Step => {
    const e = sectionOf(d, name);
    return { label: `rcSheets.sec.${name}`, formula: `x = ${f(e.x)} m`, value: `M⁺ = ${f(e.pos.value)}${src(e.pos)} · M⁻ = ${f(e.neg.value)}${src(e.neg)} kN·m` };
  };
  return {
    title: 'rcSheets.g.data',
    steps: [
      { label: 'rcSheets.s.section', formula: 'b × D · L', value: `${f(d.b * 100, 0)} × ${f(d.h * 100, 0)} cm · ${f(d.length)} m` },
      ...materialSteps(t, f),
      { label: 'rcSheets.s.cover', formula: 'c', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'Mu(x = c) · Vu, Tu(x = c + d)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; d = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.s.flangeWidth', formula: 'bf · Df (23.1.2)', value: `bf = ${f(d.flange.bf * 100, 0)} cm; Df = ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start'), sec('span'), sec('end'),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6
        ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'Vu', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'Tu', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
      { label: 'rcSheets.is456.s.crackOut', value: '' },
    ],
  };
}

function flexureSteps(title: string, t: Is456Mat, need: SectionNeed, bars: BarGroup[], fl: Is456Flexure[], mt: number, f: Fmt): StepGroup {
  const r = need.r;
  const steps: Step[] = [
    { label: `rcSheets.sec.${need.s}`, formula: `Mu = ${f(need.env.value)} kN·m; Pu = ${f(need.n)} kN`, value: need.env.source?.combo ?? '' },
    ...(mt > 1e-9 ? [{ label: 'rcSheets.is456.s.torsionMoment', formula: 'Me = Mu + Mt; Mt = Tu·(1 + D/b)/1.7 (41.4.2)', value: `Mt = ${f(mt)} kN·m` }] : []),
    { label: 'rcSheets.s.d', formula: 'd = D − c − Øw − Ø/2', value: `${f(r.d * 100, 1)} cm` },
    { label: 'rcSheets.is456.s.block', formula: 'εcu = 3.5 ‰; C = 0.36·fck·b·xu, z = d − 0.42·xu (38.1); σs (Fig. 23)', value: `xu,max/d = ${f(xuMaxRatio(t), 3)}` },
  ];
  if (need.env.value <= 1e-6) steps.push({ label: 'rcSheets.s.noMoment', value: '' });
  else {
    steps.push(
      { label: 'rcSheets.s.c', formula: 'ΣF = Pu → xu', value: `${f(r.c * 100, 2)} cm` },
      { label: 'rcSheets.is456.s.asLim', formula: 'As,lim: xu = xu,max (G-1.1)', value: `${f(r.asLim)} cm²` },
      ...(r.asComp > 1e-6 ? [{ label: 'rcSheets.s.compression', formula: 'Asc = ΔM/((d − d′)·(fsc − 0.36/0.84·fck))', value: `${f(r.asComp)} cm²` }] : []),
      { label: 'rcSheets.s.asStrength', formula: 'Mu,r(As) = Mu', value: `${f(r.as)} cm²`, ok: !r.impossible },
    );
  }
  steps.push(
    { label: 'rcSheets.s.asMin', formula: 'As/(b·d) ≥ 0.85/fy (26.5.1.1(a))', value: `${f(r.asMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${f(r.asReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.asReq - 1e-6 },
  );
  for (const k of fl.filter((x) => x.mu > 1e-6)) {
    steps.push({ label: `rcSheets.sec.${k.section}`, formula: `d = ${f(k.d * 100, 1)} cm; εs = ${f(k.epsT * 1000, 2)} ‰ (≥ ${f(k.epsTMin * 1000, 2)} ‰)`, value: `Mu,r = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  }
  return { title, steps };
}

function shearSteps(d: BeamDemand, t: Is456Mat, e: Evaluation, st: Stirrups, f: Fmt): StepGroup {
  const s = e.shear.sh;
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: `Vu; Pu = ${f(s.nu)} kN`, value: `${f(d.vu.value)} kN${d.vu.source ? ` (${d.vu.source.combo})` : ''}` },
      ...(s.tu > 1e-9 ? [{ label: 'rcSheets.is456.s.ve', formula: 'Ve = Vu + 1.6·Tu/b (41.3.1)', value: `${f(s.ve)} kN` }] : []),
      { label: 'rcSheets.is456.s.tauV', formula: 'τv = V/(b·d) (40.1)', value: `${f(s.tauV, 2)} MPa` },
      { label: 'rcSheets.is456.s.tauC', formula: `τc (T. 19; 100·As/(b·d) = ${f(s.pt, 2)}) × δ; δ = 1 + 3·Pu/(Ag·fck) ≤ 1.5 (40.2.2)`, value: `${f(s.tauC / s.delta, 3)} × ${f(s.delta, 2)} = ${f(s.tauC, 3)} MPa` },
      { label: 'rcSheets.is456.v.shearMax', formula: 'τv ≤ τc,max (T. 20)', value: `${f(s.tauCMax, 2)} MPa`, ok: e.ok.vmax },
      { label: 'rcSheets.s.avMin', formula: `Asv/(b·sv) ≥ 0.4/(0.87·fy), fy ≤ 415 = ${f(stirrupFy(t), 0)} MPa (26.5.1.6)`, value: `${f(s.swMin)} cm²/m` },
      { label: 'rcSheets.s.avReq', formula: s.ve > s.vc ? 'Asv/sv = (Vu − τc·b·d)/(0.87·fy·d) (40.4(a))' : 'τv ≤ τc → Asv,min (40.3)', value: `${f(s.swReq)} cm²/m` },
      { label: 'rcSheets.is456.s.spacing', formula: 'sv ≤ min(0.75·d; 300 mm) (26.5.1.5)', value: `${f(e.sShear * 100, 1)} cm` },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(st), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'Vu,r = τc·b·d + 0.87·fy·Asv·d/sv ≤ τc,max·b·d', value: `${f(e.vr)} ≥ ${f(s.ve)} kN`, ok: e.ok.shear },
    ],
  };
}

function torsionSteps(_c: BeamContext, e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const r = e.torsion.tor, sh = e.torsion.sh;
  const steps: Step[] = [];
  if (r.compatibility && r.td > 1e-9) steps.push({ label: 'rcSheets.is456.s.compatibility', formula: '41.1', value: `Tu = ${f(r.td)} kN·m` });
  else {
    steps.push({ label: 'rcSheets.is456.s.torsionNeed', formula: 'τve ≤ τc → Asv,min (41.3.2); τve > τc → 41.4', value: `${f(sh.tauV, 2)} · ${f(sh.tauC, 2)} MPa` });
    if (r.design) {
      steps.push(
        { label: 'rcSheets.is456.s.torsionHoops', formula: 'Asv/sv = Tu/(b1·d1·0.87·fy) + Vu/(2.5·d1·0.87·fy) ≥ (τve − τc)·b/(0.87·fy) (41.4.3)', value: `b1 = ${f(r.b1 * 100, 1)} · d1 = ${f(r.d1 * 100, 1)} cm → ${f(Math.max(r.asv, r.asvMin))} cm²/m` },
        { label: 'rcSheets.s.legReq', formula: 'Asv/(2·sv)', value: `${f(e.perLegRequired)} cm²/m` },
        { label: 'rcSheets.s.legProv', formula: `${stirrupsLabel(a.stirrups)}: Ab/s`, value: `${f(e.perLegProvided)} cm²/m`, ok: e.ok.stirrups },
        { label: 'rcSheets.is456.s.torsionSpacing', formula: 'sv ≤ min(x1; (x1 + y1)/4; 300 mm) (26.5.1.7)', value: `${f(r.sMax * 100, 1)} cm` },
        { label: 'rcSheets.is456.s.torsionMoment', formula: 'Mt = Tu·(1 + D/b)/1.7 (41.4.2)', value: `${f(r.mt)} kN·m` },
      );
    }
  }
  return { title: 'rcSheets.g.torsion', steps };
}
