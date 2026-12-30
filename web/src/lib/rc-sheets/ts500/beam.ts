import { barArea, beamFaceWithBars, faceLayout, groupsArea, groupsLabel, moreStirrup, proposeBeamFace, proposeStirrups, roundDown, stirrupsLabel } from '../bars';
import { axialOnlyChecks, beamBarWhere, shearDepth, zeroMomentRatio, compressionMargin, peakSection, searchFaces } from '../beam-row';
import { SECTION_NAMES, type BeamContext, type BeamDemand, type BeamRow, type SectionName } from '../beam-row';
import type { Fmt } from '../format';
import { faceHoldsTorsion, facesAtLeast, flexuralCage, holdsSkin, perimeterBars, settled, sideBarsPlaced, sidesLabel, skinCheck, torsionOnFace, torsionSteelHeld, webOf, withTorsionShare, type SkinNeed, type TorsionNeed } from '../side-bars';
import { check, flangeUnknownCheck, missingForceCheck, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type MeshBars, type Step, type StepGroup, type Stirrups, isGenerous } from '../types';
import { ts500Mat, type Ts500Mat } from './basis';
import { barsAt, beamStrip, flexChecks, flexHolds, flexureNeeds, mrOf, sectionOf, type SectionNeed, type Ts500Flexure } from './beam-flexure';
import { legNeed, shearState, torsionState, vrOf, type ShearState, type TorsionState } from './beam-shear';
import { beamSizeCheck, endHoopsOf, END_ZONE_DEPTHS, hangerBarOf, SIDE_GAP, TORSION_CORNER, withBeamBars } from './beam-detail';
import { materialSteps } from './steps';
import { stripAtAxial } from './section';
import { withCriterion } from '../criteria';

const MAX_ITERATIONS = 12;

interface Requirement { bottom: number; top: number; bySection: BeamRow['req']['bySection']; legs: number; skin: SkinNeed | null }

/** The legs a stirrup needs across a web `b` wide so none stands farther than min(d; 600 mm) from the next: TS 500 gives no such rule, and the sheets keep ACI 318-19 §9.7.6.2.2's. */
export const legsAcross = (b: number, cover: number, sdMm: number, d: number): number => Math.max(2, Math.ceil((b - 2 * cover - sdMm / 1000) / Math.min(d, 0.6) - 1e-9) + 1);

interface Evaluation {
  flex: Ts500Flexure[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean;
  sh: ShearState; tor: TorsionState; vr: number; legs: number; reqLegs: number;
  /** The governing case of each limit over the peak forces and every combination. */
  shear: ShearCase; spacing: ShearCase; torsion: ShearCase; section: ShearCase; vdMax: number;
  perLegProvided: number; perLegRequired: number; /** What one leg needs however many there are, cm²/m: torsion is the outer ones' alone. */ perLegLeast: number; sMax: number;
  /** The closest stirrups of the ends of a frame beam (8.1.6), m; Infinity at a beam that frames into no column. */
  sEnd: number; barMin: number;
  alProvided: number; alGap: number;
  /** The bars given, with what torsion asks of the faces. */
  cage: BeamAdopted; twist: TorsionNeed | null;
  /** Each combination with the adopted bars, as the combinations' table reads it. */
  combos: ComboRatio[];
  ok: { shear: boolean; vmax: boolean; stirrups: boolean; spacing: boolean; ends: boolean; bars: boolean; al: boolean; alSpacing: boolean; skin: boolean; torsionSection: boolean; combos: boolean; legs: boolean };
  all: boolean;
}

interface ShearCase { combo: string; sh: ShearState; tor: TorsionState }

function shearCases(d: BeamDemand, c: BeamContext, t: Ts500Mat, a: BeamAdopted, hogging: boolean): ShearCase[] {
  const depth = shearDepth(d, c, a, hogging);
  const one = (combo: string, v: number, n: number, tq: number): ShearCase => {
    const sh = shearState(t, d.b, d.h, depth, v, n);
    return { combo, sh, tor: torsionState(t, c, d.b, d.h, sh, tq, c.torsion, { stirrup: a.stirrups.dia, corner: Math.max(TORSION_CORNER, a.torsionLong?.dia ?? 0) }, d.flange) };
  };
  return [one(d.vu.source?.combo ?? '', d.vu.value, d.nAtV, d.tu.value), ...d.combos.map((k) => one(k.combo, k.v, k.nV, k.t))];
}

const governing = (cases: ShearCase[], f: (k: ShearCase) => number) => cases.reduce((w, k) => (f(k) > f(w) + 1e-12 ? k : w));

/** `section`, what no stirrup raises: the concrete's own limit; `al`, the longitudinal steel of torsion. */
interface ComboRatio { combo: string; pos: number; neg: number; stir: number; shear: number; section: number; al: number; ratio: number }

/** 8.2.6: longitudinal bars of 12 mm at the corners and at most 300 mm apart round the stirrup. */
const twistOf = (tor: TorsionState): TorsionNeed | null => (tor.design ? { al: tor.asl, gap: SIDE_GAP, dia: TORSION_CORNER } : null);

function evaluate(d: BeamDemand, c: BeamContext, t: Ts500Mat, given: BeamAdopted, req: Requirement): Evaluation {
  const sd = given.stirrups.dia, cases = shearCases(d, c, t, given, req.top > 0);
  const torsion = cases.some((k) => k.tor.design) ? governing(cases, (k) => k.tor.asl) : governing(cases, (k) => k.tor.interaction);
  const twist = twistOf(torsion.tor), web = webOf(d, c.cover, sd), a = settled(given, web, twist), held = torsionSteelHeld(a, d.b, c.cover, web, twist);
  const flex = flexChecks(c, t, d, flexuralCage(a));
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const { sh, tor } = cases[0]!;
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  const perLegRequired = Math.max(...cases.map((k) => legNeed(k.sh, k.tor, legs)));
  const limit = (k: ShearCase) => Math.min(k.sh.sMax, k.tor.sMax);
  const spacing = governing(cases, (k) => -limit(k)), sMax = limit(spacing);
  const { sEnd, barMin } = endHoopsOf(d, a, sh.d);
  const shear = governing(cases, (k) => ratioOf(k.sh.vd, vrOf(t, k.sh, a.stirrups)));
  const vr = vrOf(t, shear.sh, a.stirrups);
  const section = governing(cases, (k) => (k.tor.design ? k.tor.vt / k.tor.vtMax : 0));
  const vdMax = Math.max(...cases.map((k) => k.sh.vd));
  const combos = comboRatios(d, c, t, a, req.top > 0);
  const ok = {
    shear: shear.sh.vd <= vr + 1e-6, vmax: vdMax <= sh.vmax + 1e-6,
    stirrups: perLegProvided >= perLegRequired - 1e-6, spacing: a.stirrups.spacing <= sMax + 1e-6, ends: a.stirrups.spacing <= sEnd + 1e-6, bars: barMin >= TORSION_CORNER - 1e-9,
    al: held.area && held.dia, alSpacing: held.spacing, skin: !req.skin || holdsSkin(a, req.skin), torsionSection: cases.every((k) => k.tor.sectionOk),
    combos: combos.every((k) => k.ratio <= 1 + 1e-6), legs: a.stirrups.legs >= req.legs,
  };
  const own = flexuralCage(a);
  const areaOk = (sign: 'pos' | 'neg') => faceHoldsTorsion(a, sign === 'pos' ? 'bottom' : 'top') && req.bySection.filter((x) => x.sign === sign).every((x) => groupsArea(barsAt(own, x.section)[sign === 'pos' ? 'bottom' : 'top']) >= x.req - 1e-6);
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && Object.values(ok).every(Boolean);
  return { flex, fitBottom, fitTop, areaBottom, areaTop, sh, tor, shear, spacing, torsion, section, vdMax, vr, legs, reqLegs: req.legs, perLegProvided, perLegRequired, perLegLeast: Math.max(...cases.map((k) => legNeed(k.sh, k.tor, Infinity))), sMax, sEnd, barMin, alProvided: held.provided, alGap: held.gap, cage: a, twist, combos, ok, all };
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => x >= TORSION_CORNER && x <= 25);

const bumpFace = (groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number) =>
  proposeBeamFace(groupsArea(groups) + barArea(groups.find((g) => g.count > 0)?.dia ?? 16) * 0.999, d.b, d.h, c.cover, sd, LONG(c));

const skinNeed = (c: BeamContext, s: ReturnType<typeof proposeSkin>): SkinNeed | null => (s ? { perSide: s.perSide, dia: beamBarWhere(c, (x) => x >= s.mesh.dia), area: s.need } : null);

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext, skin: SkinNeed | null): BeamAdopted {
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
  if (!e.ok.legs) next.stirrups.legs = e.reqLegs;
  const sLimit = Math.min(e.sMax, e.sEnd);
  if (Math.min(e.shear.sh.vd, e.shear.sh.vmax) > e.vr + 1e-6 || !e.ok.stirrups || !e.ok.spacing || !e.ok.ends || over('stir') || over('shear')) {
    if ((!e.ok.spacing || !e.ok.ends) && next.stirrups.spacing > sLimit + 1e-9) next.stirrups.spacing = roundDown(sLimit);
    else {
      const more = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(sLimit)));
      if (more) next.stirrups = more;
      else if (e.perLegLeast <= e.perLegProvided + 1e-6) next.stirrups.legs += 2;
    }
  }
  if (!e.ok.al || !e.ok.alSpacing || !e.ok.skin) next.torsionLong = perimeterBars(webOf(d, c.cover, sd), e.twist, skin, (f) => beamBarWhere(c, f));
  Object.assign(next, facesAtLeast(next, (g, n) => beamFaceWithBars(groupsArea(g), n, d.b, c.cover, sd, LONG(c)) ?? g));
  return next;
}


/** Skin bars over a web deeper than 600 mm, both faces: 0.1 % of bw·d, at most 300 mm apart; more of them where Ø16 at that spacing is short of it. */
export function proposeSkin(d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>, dEff: number): { mesh: MeshBars; need: number; area: number; perSide: number } | null {
  if (d.h <= 0.6 + 1e-9) return null;
  const zone = d.h - 2 * (c.cover + c.stirrupDia / 1000 + 0.02);
  const need = 0.001 * d.b * dEff * 1e4;
  for (let n = Math.max(1, Math.ceil(zone / 0.3) - 1); n <= 20; n++) {
    const dia = [10, 12, 14, 16].find((x) => 2 * n * barArea(x) >= need - 1e-9);
    if (dia) return { mesh: { dia, spacing: zone / (n + 1) }, need, area: 2 * n * barArea(dia), perSide: n };
  }
  return { mesh: { dia: 16, spacing: zone / 21 }, need, area: 40 * barArea(16), perSide: 20 };
}

export function beamRow(d: BeamDemand, given: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
  const c = withBeamBars(given, d);
  const t = ts500Mat(c.mat);
  const needs = flexureNeeds(c, t, d);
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
  const req: Requirement = { bottom: bottomReq, top: topReq, bySection, legs: legsAcross(d.b, c.cover, c.stirrupDia, d0), skin: skinNeed(c, proposeSkin(d, c, d0)) };
  const sh0 = shearState(t, d.b, d.h, d0, d.vu.value, d.nAtV);
  const tor0 = torsionState(t, c, d.b, d.h, sh0, d.tu.value, c.torsion, undefined, d.flange);
  const legs = req.legs;
  const perLeg = legNeed(sh0, tor0, legs);

  const compression = (list: SectionNeed[]) => compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6).map((x) => x.r.asComp));
  const compTop = compression(needs.pos), compBottom = compression(hogging);
  const faces0 = {
    bottom: proposeBeamFace(Math.max(bottomReq, compBottom), d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    top: topReq > 0 || compTop > 0 ? proposeBeamFace(Math.max(topReq, compTop), d.b, d.h, c.cover, c.stirrupDia, c.diameters) : [{ count: 2, dia: hangerBarOf(c) }],
    ...(tor0.design || req.skin ? { torsionLong: perimeterBars(webOf(d, c.cover, c.stirrupDia), twistOf(tor0), req.skin, (f) => beamBarWhere(c, f)) } : {}),
  };
  const sMax = Math.min(sh0.sMax, tor0.sMax, endHoopsOf(d, faces0, d0).sEnd);
  const initial: BeamAdopted = { ...faces0, stirrups: proposeStirrups(perLeg, legs, roundDown(sMax), c) };
  let proposed = initial, iterations = 0;
  let ev = evaluate(d, c, t, proposed, req);
  const loop = () => {
    for (let k = 0; !ev.all && k < MAX_ITERATIONS; k++) {
      iterations++;
      proposed = improve(proposed, ev, d, c, req.skin);
      ev = evaluate(d, c, t, proposed, req);
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const faces = searchFaces(ev.cage, Math.max(bottomReq, compBottom), Math.max(topReq, compTop), d, c, (x) => flexHolds(c, t, d, flexuralCage(x)));
    proposed = faces ?? { ...ev.cage, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, t, proposed, req);
    if (faces) loop();
  }
  const e = adopted ? evaluate(d, c, t, adopted, req) : ev, a = e.cage;
  proposed = ev.cage;
  const asked = withTorsionShare({ bottom: bottomReq, top: topReq, bySection }, a);
  const verifications = checks(d, e, a, asked, req.skin, fmt);
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
  verifications.unshift(...flangeUnknownCheck(d));
  if (missing) verifications.unshift(missing);
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);
  const steps: StepGroup[] = [
    dataSteps(d, c, t, fmt),
    flexureSteps('rcSheets.g.flexBottom', t, gPos, a.bottom, e.flex.filter((x) => x.sign === 'pos'), fmt),
    ...(topReq > 0 ? [flexureSteps('rcSheets.g.flexTop', t, gNeg, a.top, e.flex.filter((x) => x.sign === 'neg'), fmt)] : []),
    shearSteps(d, e, a.stirrups, fmt),
    torsionSteps(c, e, a, fmt),
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As(d) → Mr ≥ Md; ρ − ρ′ ≤ 0.85·ρb; s ≤ s,max', value: String(iterations), ok: ev.all }],
    },
  ];
  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: { bottom: asked.bottom, top: asked.top, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.perLegRequired, legs: e.legs, sMax: e.sMax, al: e.torsion.tor.asl, torsionNeglected: !e.torsion.tor.design, tuDesign: e.torsion.tor.tdDesign, bySection: asked.bySection, ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}) },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications, combos: comboTable(d, c, t, a, topReq > 0, fmt),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

function checks(d: BeamDemand, e: Evaluation, a: BeamAdopted, asked: { bottom: number; top: number }, skin: SkinNeed | null, fmt: Fmt): CheckLine[] {
  const loaded = e.flex.filter((x) => x.mu > 1e-6);
  const worst = (f: (x: Ts500Flexure) => number) => loaded.reduce<Ts500Flexure | undefined>((w, x) => (!w || f(x) > f(w) ? x : w), undefined);
  const wRho = worst((x) => x.rho), wNet = worst((x) => x.rhoNet / Math.max(x.rhoLimit, 1e-12));
  const sh = e.shear.sh, tor = e.torsion.tor, sec = e.section.tor;
  return [
    ...loaded.map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.phiMn >= x.mu - 1e-6, {
      clause: '7.1', demand: `${fmt(x.mu)} kN·m`, capacity: `${fmt(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn),
    })),
    ...axialOnlyChecks(e.flex, '7.1', fmt),
    ...(wRho ? [check('rcSheets.ts500.v.rhoMax', wRho.rho <= 0.02 + 1e-9, { clause: '7.3', demand: `ρ = ${fmt(wRho.rho * 100, 3)} %`, capacity: '≤ 2 %', ratio: wRho.rho / 0.02 })] : []),
    ...(wNet ? [check('rcSheets.ts500.v.rhoBal', wNet.rhoNet <= wNet.rhoLimit + 1e-9, { clause: '7.3', demand: `ρ − ρ′ = ${fmt(wNet.rhoNet * 100, 3)} %`, capacity: `≤ 0.85·ρb = ${fmt(wNet.rhoLimit * 100, 3)} %`, ratio: ratioOf(wNet.rhoNet, wNet.rhoLimit) })] : []),
    check('rcSheets.v.minBottom', e.areaBottom, { clause: '7.3', demand: `${fmt(asked.bottom)} cm²`, capacity: `${fmt(groupsArea(a.bottom))} cm²`, ratio: ratioOf(asked.bottom, groupsArea(a.bottom)) }),
    ...(asked.top > 0 ? [check('rcSheets.v.minTop', e.areaTop, { clause: '7.3', demand: `${fmt(asked.top)} cm²`, capacity: `${fmt(groupsArea(a.top))} cm²`, ratio: ratioOf(asked.top, groupsArea(a.top)) })] : []),
    check('rcSheets.v.colMinBar', e.ok.bars, { clause: '7.3', demand: `Ø${e.barMin}`, capacity: `≥ Ø${TORSION_CORNER}` }),
    ...beamSizeCheck(d, fmt),
    check('rcSheets.v.fitBottom', e.fitBottom, { clause: '7.3, 9.5.2', capacity: '≥ max(Ø; 25 mm; 4/3·dagg)' }),
    check('rcSheets.v.fitTop', e.fitTop, { clause: '7.3, 9.5.2', capacity: '≥ max(Ø; 25 mm; 4/3·dagg)' }),
    check('rcSheets.ts500.v.shearMax', e.ok.vmax, { clause: '8.1.5b', demand: `${fmt(e.vdMax)} kN`, capacity: `${fmt(e.sh.vmax)} kN`, ratio: ratioOf(e.vdMax, e.sh.vmax) }),
    check('rcSheets.v.shear', e.ok.shear, { clause: '8.1.4', demand: `${fmt(sh.vd)} kN`, capacity: `${fmt(e.vr)} kN`, ratio: ratioOf(sh.vd, e.vr) }),
    check('rcSheets.v.stirrupsVT', e.ok.stirrups, { clause: tor.design ? '8.1.4, 8.2.4, 8.2.5a' : '8.1.4, 8.1.5a', demand: `${fmt(e.perLegRequired)} cm²/m`, capacity: `${fmt(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
    check('rcSheets.v.stirrupSpacing', e.ok.spacing, { clause: tor.design ? '8.1.6, 8.2.6' : '8.1.6', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sMax * 100, 1)} cm` }),
    ...(Number.isFinite(e.sEnd) ? [check('rcSheets.v.seisBeamHoops', e.ok.ends, { clause: '8.1.6', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sEnd * 100, 1)} cm (${END_ZONE_DEPTHS}h = ${fmt(END_ZONE_DEPTHS * d.h * 100, 0)} cm)` })] : []),
    ...(e.reqLegs > 2 ? [check('rcSheets.v.stirrupLegs', e.ok.legs, { clause: withCriterion('ACI 318-19 §9.7.6.2.2'), demand: String(a.stirrups.legs), capacity: `≥ ${e.reqLegs}` })] : []),
    ...(tor.design ? [
      check('rcSheets.v.al', e.ok.al, { clause: tor.cracked ? '8.2.4' : '8.2.5a', demand: `${fmt(tor.asl)} cm²`, capacity: `${fmt(e.alProvided)} cm²`, ratio: ratioOf(tor.asl, e.alProvided) }),
      check('rcSheets.v.alSpacing', e.ok.alSpacing, { clause: '8.2.6', demand: `${fmt(e.alGap * 100, 1)} cm`, capacity: '≤ 30 cm' }),
      check('rcSheets.v.torsionSection', e.ok.torsionSection, { clause: '8.2.5b', demand: `${fmt(sec.vt)} kN`, capacity: `${fmt(sec.vtMax)} kN`, ratio: ratioOf(sec.vt, sec.vtMax) }),
    ] : d.tu.value > 1e-6 ? [check('rcSheets.v.torsionNeglect', true, { clause: '8.2.3', demand: `${fmt(d.tu.value)} kN·m`, capacity: `≤ 0.65·fctd·S = ${fmt((0.65 / 1.35) * tor.tcr)} kN·m` })] : []),
    ...(skin ? [skinCheck('rcSheets.ts500.v.skin', '7.3', a, skin, fmt)] : []),
    ...((w) => (w ? [check('rcSheets.v.everyCombo', e.ok.combos, { clause: '7.1, 8.1', demand: w.combo, ratio: w.ratio })] : []))(e.combos.reduce<ComboRatio | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined)),
  ];
}

function comboTable(d: BeamDemand, c: BeamContext, t: Ts500Mat, a: BeamAdopted, hogging: boolean, fmt: Fmt): ComboTable {
  const ratios = comboRatios(d, c, t, a, hogging);
  return {
    headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'],
    rows: d.combos.map((k, i) => ({ combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(k.v, 1), fmt(k.t, 1), fmt(k.nSpan, 1)], ratio: ratios[i]!.ratio, ok: ratios[i]!.ratio <= 1 + 1e-6 })),
  };
}

function comboRatios(d: BeamDemand, c: BeamContext, t: Ts500Mat, a: BeamAdopted, hogging: boolean): ComboRatio[] {
  const sd = a.stirrups.dia;
  const own = flexuralCage(a), S = barsAt(own, 'start'), M = barsAt(own, 'span'), E = barsAt(own, 'end');
  const cases = shearCases(d, c, t, a, hogging).slice(1);
  const alProvided = sideBarsPlaced(a).area + 2 * torsionOnFace(a.torsionLong);
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  return d.combos.map((k, i) => {
    const mr = (bars: { top: BarGroup[]; bottom: BarGroup[] }, sag: boolean, n: number) => (sag ? mrOf(d, c, t, bars.bottom, bars.top, sd, true, n) : mrOf(d, c, t, bars.top, bars.bottom, sd, false, n));
    const at = (m: number, bars: { top: BarGroup[]; bottom: BarGroup[] }, n: number, sag: boolean) => (sag === m >= 0 ? ratioOf(Math.abs(m), mr(bars, m >= 0, n)) : 0);
    const bars = { start: [S, k.nStart], span: [M, k.nSpan], end: [E, k.nEnd] } as const;
    const peak = (sec: SectionName, sag: boolean) => mr(bars[sec][0], sag, bars[sec][1]);
    const sp = peakSection(d, k.xPos) ?? 'span', sn = peakSection(d, k.xNeg);
    const carries = (bars: { top: BarGroup[]; bottom: BarGroup[] }, n: number) => !!stripAtAxial(beamStrip(d, c, bars.bottom, bars.top, sd, true).strip, t, n);
    const moment = { start: k.mStart, span: k.mSpan, end: k.mEnd };
    const axial = Math.max(...SECTION_NAMES.map((s) => zeroMomentRatio(moment[s], bars[s][1], () => carries(bars[s][0], bars[s][1]))));
    const pos = Math.max(axial, at(k.mStart, S, k.nStart, true), at(k.mSpan, M, k.nSpan, true), at(k.mEnd, E, k.nEnd, true), ratioOf(k.mPos, peak(sp, true)));
    const neg = Math.max(at(k.mStart, S, k.nStart, false), at(k.mSpan, M, k.nSpan, false), at(k.mEnd, E, k.nEnd, false),
      ratioOf(k.mNeg, sn ? peak(sn, false) : Math.min(mr(S, false, k.nStart), mr(E, false, k.nEnd), mr(M, false, k.nSpan))));
    const { sh, tor } = cases[i]!;
    const stir = Math.max(ratioOf(legNeed(sh, tor, legs), perLegProvided), ratioOf(a.stirrups.spacing, Math.min(sh.sMax, tor.sMax))), al = tor.design ? ratioOf(tor.asl, alProvided) : 0;
    const vr = vrOf(t, sh, a.stirrups), shear = ratioOf(Math.min(k.v, sh.vmax), vr), section = Math.max(ratioOf(k.v, sh.vmax), tor.design ? ratioOf(tor.vt, tor.vtMax) : 0);
    return { combo: k.combo, pos, neg, stir, shear, section, al, ratio: Math.max(pos, neg, stir, ratioOf(k.v, vr), section, al) };
  });
}

function dataSteps(d: BeamDemand, c: BeamContext, t: Ts500Mat, f: Fmt): StepGroup {
  const src = (s: { source?: { combo: string } }) => (s.source ? ` (${s.source.combo})` : '');
  const sec = (name: SectionName): Step => {
    const e = sectionOf(d, name);
    return { label: `rcSheets.sec.${name}`, formula: `x = ${f(e.x)} m`, value: `M⁺ = ${f(e.pos.value)}${src(e.pos)} · M⁻ = ${f(e.neg.value)}${src(e.neg)} kN·m` };
  };
  return {
    title: 'rcSheets.g.data',
    steps: [
      { label: 'rcSheets.s.section', formula: 'bw × h · L', value: `${f(d.b * 100, 0)} × ${f(d.h * 100, 0)} cm · ${f(d.length)} m` },
      ...materialSteps(t, f),
      { label: 'rcSheets.s.cover', formula: 'c', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'Md(x = c) · Vd, Td(x = c + d)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; d = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.s.flangeWidth', formula: 'b · hf (6.3.6)', value: `b = ${f(d.flange.bf * 100, 0)} cm; hf = ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start'), sec('span'), sec('end'),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6
        ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'Vd', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'Td', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
      { label: 'rcSheets.ts500.s.crackOut', value: '' },
    ],
  };
}

function flexureSteps(title: string, t: Ts500Mat, need: SectionNeed, bars: BarGroup[], fl: Ts500Flexure[], f: Fmt): StepGroup {
  const r = need.r;
  const steps: Step[] = [
    { label: `rcSheets.sec.${need.s}`, formula: `Md = ${f(need.env.value)} kN·m; Nd = ${f(need.n)} kN`, value: need.env.source?.combo ?? '' },
    { label: 'rcSheets.s.d', formula: 'd = h − c − Øw − Ø/2', value: `${f(r.d * 100, 1)} cm` },
    { label: 'rcSheets.ts500.s.block', formula: `εcu = 3 ‰; 0.85·fcd (a = k1·c); k1 = 0.85 − 0.006·(fck − 25) = ${f(t.k1, 3)}`, value: '' },
  ];
  if (need.env.value <= 1e-6) steps.push({ label: 'rcSheets.s.noMoment', value: '' });
  else {
    steps.push(
      { label: 'rcSheets.s.c', formula: 'ΣF = Nd → c', value: `${f(r.c * 100, 2)} cm` },
      { label: 'rcSheets.ts500.s.asLim', formula: 'As ≤ min(0.85·Asb; 0.02·bw·d)', value: `Asb = ${f(r.asb)} cm² → ${f(r.asLim)} cm²` },
      ...(r.asComp > 1e-6 ? [{ label: 'rcSheets.s.compression', formula: 'As′ = ΔM/((d − d′)·σs′)', value: `${f(r.asComp)} cm²` }] : []),
      { label: 'rcSheets.s.asStrength', formula: 'Mr(As) = Md', value: `${f(r.as)} cm²`, ok: !r.impossible },
    );
  }
  steps.push(
    { label: 'rcSheets.s.asMin', formula: 'ρmin = 0.8·fctd/fyd (7.3)', value: `${f(r.asMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${f(r.asReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.asReq - 1e-6 },
  );
  for (const k of fl.filter((x) => x.mu > 1e-6)) {
    steps.push({ label: `rcSheets.sec.${k.section}`, formula: `d = ${f(k.d * 100, 1)} cm; εs = ${f(k.epsT * 1000, 2)} ‰ (≥ ${f(k.epsTMin * 1000, 2)} ‰ ⇔ ρ − ρ′ ≤ 0.85·ρb)`, value: `Mr = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  }
  return { title, steps };
}

function shearSteps(d: BeamDemand, e: Evaluation, st: Stirrups, f: Fmt): StepGroup {
  const s = e.sh;
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: `Vd; Nd = ${f(s.nd)} kN`, value: `${f(d.vu.value)} kN${d.vu.source ? ` (${d.vu.source.combo})` : ''}` },
      { label: 'rcSheets.ts500.s.vcr', formula: 'Vcr = 0.65·fctd·bw·d·(1 + γ·Nd/Ac), γ = 0.07 (8.1.3)', value: `${f(s.vcr)} kN` },
      { label: 'rcSheets.s.vc', formula: 'Vc = 0.8·Vcr (8.1.4)', value: `${f(s.vc)} kN` },
      { label: 'rcSheets.ts500.v.shearMax', formula: 'Vd ≤ 0.22·fcd·bw·d', value: `${f(s.vmax)} kN`, ok: e.ok.vmax },
      { label: 'rcSheets.s.avMin', formula: 'Asw/s ≥ 0.3·(fctd/fywd)·bw (8.1.5)', value: `${f(s.swMin)} cm²/m` },
      { label: 'rcSheets.s.avReq', formula: s.vd > s.vcr ? 'Asw/s = (Vd − Vc)/(fywd·d)' : 'Vd ≤ Vcr → Asw,min', value: `${f(s.swReq)} cm²/m` },
      { label: 'rcSheets.ts500.s.spacing', formula: e.spacing.sh.dense ? 'Vd > 3·Vcr: s ≤ d/4 (8.1.6)' : 's ≤ d/2 (8.1.6)', value: `${f(e.sMax * 100, 1)} cm` },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(st), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'Vr = Vc + Asw·fywd·d/s', value: `${f(e.vr)} ≥ Vd = ${f(e.shear.sh.vd)} kN`, ok: e.ok.shear },
    ],
  };
}

function torsionSteps(c: BeamContext, e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const r = e.torsion.tor;
  const steps: Step[] = [
    { label: 'rcSheets.ts500.s.tcr', formula: 'Tcr = 1.35·fctd·S; S = Σx²·y/3 (8.11)', value: `${f(r.tcr)} kN·m` },
    { label: 'rcSheets.v.torsionNeglect', formula: 'Td ≤ 0.65·fctd·S (8.2.3)', value: `${f(r.td)} ≤ ${f((0.65 / 1.35) * r.tcr)} kN·m`, ...(r.design ? {} : { ok: true }) },
  ];
  if (r.design) {
    steps.push(
      ...(c.torsion === 'compatibility' ? [{ label: 'rcSheets.ts500.s.compatibility', formula: 'Td = Tcr (8.12)', value: `${f(r.tdDesign)} kN·m` }] : [{ label: 'rcSheets.ts500.s.interaction', formula: '(Vd/Vcr)² + (Td/Tcr)² ≤ 1 (8.10)', value: f(r.interaction, 3) }]),
      { label: 'rcSheets.s.atReq', formula: r.cracked ? 'Aot/s = Td/(2·Ae·fywd) (8.15)' : '0.15·(fctd/fywd)·1.3·Td/(Vd·bw)·bw (8.17)', value: `${f(r.cracked ? r.aot : r.aoMin)} cm²/m` },
      { label: 'rcSheets.s.legReq', formula: 'max(Aov/s + Aot/s; (8.17))', value: `${f(e.perLegRequired)} cm²/m` },
      { label: 'rcSheets.s.legProv', formula: `${stirrupsLabel(a.stirrups)}: Ab/s`, value: `${f(e.perLegProvided)} cm²/m`, ok: e.ok.stirrups },
      { label: 'rcSheets.s.alReq', formula: 'Asl = Td·ue/(2·Ae·fyd) (8.18)', value: `${f(r.asl)} cm²` },
      { label: 'rcSheets.s.alProv', formula: sidesLabel(a.torsionLong, f), value: `${f(e.alProvided)} cm²`, ok: e.ok.al && e.ok.alSpacing },
      { label: 'rcSheets.s.torsionSection', formula: 'Vd + (Td/S)·bw·d ≤ 0.22·fcd·bw·d (8.19)', value: `${f(r.vt)} ≤ ${f(r.vtMax)} kN`, ok: r.sectionOk },
      { label: 'rcSheets.ts500.s.torsionSpacing', formula: 's ≤ min(d/2; ue/8; 300 mm) (8.2.6)', value: `${f(r.sMax * 100, 1)} cm` },
    );
  }
  return { title: 'rcSheets.g.torsion', steps };
}
