import { barArea, beamFaceWithBars, faceLayout, groupsArea, groupsLabel, moreStirrup, proposeBeamFace, proposeStirrups, roundDown, stirrupsLabel } from '../bars';
import { axialOnlyChecks, beamBarWhere, shearDepth, zeroMomentRatio, compressionMargin, hangerBar, peakSection, searchFaces } from '../beam-row';
import { SECTION_NAMES, type BeamContext, type BeamDemand, type BeamRow, type SectionName } from '../beam-row';
import type { Fmt } from '../format';
import { faceHolds, facesAtLeast, firstAreas, flexuralCage, holdsSkin, perimeterBars, settled, sideBarsPlaced, sidesLabel, skinCheck, torsionOnFace, torsionSteelHeld, webOf, withTorsionShare, type FaceNeed, type SkinNeed, type TorsionNeed } from '../side-bars';
import { check, flangeUnknownCheck, missingForceCheck, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type Step, type StepGroup, type Stirrups, isGenerous } from '../types';
import { toConfirm as U, alphaV2, nbrMat, type NbrMat } from './basis';
import { barsAt, beamStrip, flexChecks, flexHolds, flexureNeeds, mrOf, sectionOf, type SectionNeed, type NbrFlexure } from './beam-flexure';
import { shearState, torsionState, vrOf, type ShearState, type TorsionState } from './beam-shear';
import { materialSteps } from './steps';
import { stripAtAxial } from './section';
import { crackLimit, crackSteps, faceCrack, frequentMoments, narrowerFace, type FaceCrack, type FrequentMoments } from './crack-width';

const MAX_ITERATIONS = 12;

interface Requirement { bottom: number; top: number; bySection: FaceNeed[]; legs: number }

/** The legs a stirrup needs across a web `b` wide so none stands farther than st,max from the next (18.3.3.2). */
export const legsAcross = (b: number, cover: number, sdMm: number, stMax: number): number => Math.max(2, Math.ceil((b - 2 * cover - sdMm / 1000) / stMax - 1e-9) + 1);

interface ShearCase { combo: string; sh: ShearState; tor: TorsionState }

/** `section`, what no stirrup raises: the concrete's own limit; `al`, the longitudinal steel of torsion. */
interface ComboRatio { combo: string; pos: number; neg: number; stir: number; shear: number; section: number; al: number; ratio: number }

interface Evaluation {
  flex: NbrFlexure[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean;
  sh: ShearState; tor: TorsionState; vr: number; legs: number; reqLegs: number;
  shear: ShearCase; spacing: ShearCase; torsion: ShearCase; crush: ShearCase; vdMax: number;
  perLegProvided: number; perLegRequired: number; /** What one leg needs however many there are, cm²/m: torsion is the outer ones' alone. */ perLegLeast: number; sMax: number;
  alProvided: number; alGap: number; rhoTotal: number; side: SkinNeed | null;
  /** The bars given, with what torsion asks of the faces. */
  cage: BeamAdopted; twist: TorsionNeed | null;
  crack: { limit: number; moments: FrequentMoments; bottom: FaceCrack | null; top: FaceCrack | null };
  combos: ComboRatio[];
  ok: { shear: boolean; vrd2: boolean; stirrups: boolean; spacing: boolean; al: boolean; alSpacing: boolean; skin: boolean; torsionSection: boolean; combos: boolean; legs: boolean; rhoMax: boolean; crack: boolean };
  all: boolean;
}

function shearCases(d: BeamDemand, c: BeamContext, t: NbrMat, a: BeamAdopted, hogging: boolean): ShearCase[] {
  const depth = shearDepth(d, c, a, hogging);
  const longDia = Math.max(...[...a.top, ...a.bottom].filter((g) => g.count > 0).map((g) => g.dia), 10);
  const one = (combo: string, v: number, n: number, tq: number): ShearCase => {
    const sh = shearState(t, d.b, depth, Math.abs(v), n);
    return { combo, sh, tor: torsionState(t, c, d.b, d.h, sh, tq, c.torsion, a.stirrups.dia, longDia) };
  };
  return [one(d.vu.source?.combo ?? '', d.vu.value, d.nAtV, d.tu.value), ...d.combos.map((k) => one(k.combo, k.v, k.nV, k.t))];
}

const governing = (cases: ShearCase[], f: (k: ShearCase) => number) => cases.reduce((w, k) => (f(k) > f(w) + 1e-12 ? k : w));

const perLegOf = (k: ShearCase, legs: number) => Math.max(k.sh.swReq, k.sh.swMin) / legs + k.tor.aoS;

/** Skin bars of 17.3.5.2.3 past 60 cm of depth, 0.10 % of the web per face at most 20 cm apart and no more than 5 cm²/m per face; the sheets carry them with the longitudinal torsion bars. */
export function sideBarsOf(d: Pick<BeamDemand, 'b' | 'h'>, c: Pick<BeamContext, 'cover' | 'stirrupDia'>): SkinNeed | null {
  if (d.h <= 0.6 + 1e-9) return null;
  const zone = d.h - 2 * (c.cover + c.stirrupDia / 1000 + 0.02);
  const perFace = Math.max(1, Math.ceil(zone / 0.2 - 1e-9) - 1);
  return { perSide: perFace, dia: 10, area: 2 * Math.min(0.001 * d.b * d.h * 1e4, 5 * zone) };
}

/** 18.3.4: longitudinal bars of 10 mm at most 350 mm apart round the hollow section. */
const twistOf = (tor: TorsionState): TorsionNeed | null => (tor.design ? { al: tor.asl, gap: 0.35, dia: 10 } : null);

function evaluate(d: BeamDemand, c: BeamContext, t: NbrMat, given: BeamAdopted, req: Requirement, moments: FrequentMoments): Evaluation {
  const sd = given.stirrups.dia, cases = shearCases(d, c, t, given, req.top > 0);
  const torsion = governing(cases, (k) => k.tor.asl), twist = twistOf(torsion.tor), web = webOf(d, c.cover, sd);
  const a = settled(given, web, twist), held = torsionSteelHeld(a, d.b, c.cover, web, twist);
  const flex = flexChecks(c, t, d, flexuralCage(a));
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => faceLayout(barsAt(a, s)[face], d.b, c.cover, sd).fits);
  const { sh, tor } = cases[0]!;
  const legs = Math.max(1, a.stirrups.legs);
  const perLegProvided = a.stirrups.spacing > 0 ? barArea(sd) / a.stirrups.spacing : 0;
  const perLegRequired = Math.max(...cases.map((k) => perLegOf(k, legs)));
  const spacing = governing(cases, (k) => -k.sh.sMax), sMax = spacing.sh.sMax;
  const shear = governing(cases, (k) => ratioOf(k.sh.vd, vrOf(t, k.sh, a.stirrups)));
  const vr = vrOf(t, shear.sh, a.stirrups);
  const crush = governing(cases, (k) => (k.tor.design ? k.tor.interaction : k.sh.vd / k.sh.vrd2));
  const vdMax = Math.max(...cases.map((k) => k.sh.vd));
  const alProvided = held.provided, side = sideBarsOf(d, c);
  const area = (face: 'top' | 'bottom') => Math.max(...SECTION_NAMES.map((s) => groupsArea(barsAt(a, s)[face])));
  const rhoTotal = (area('top') + area('bottom')) * 1e-4 / (d.b * d.h);
  const combos = comboRatios(d, c, t, a, req.top > 0);
  const crack = { limit: crackLimit(c.cover), moments, bottom: faceCrack(d, c, a, t, moments, 'bottom'), top: req.top > 0 ? faceCrack(d, c, a, t, moments, 'top') : null };
  const ok = {
    crack: Math.max(crack.bottom?.wk ?? 0, crack.top?.wk ?? 0) <= crack.limit + 1e-6,
    shear: shear.sh.vd <= vr + 1e-6, vrd2: cases.every((k) => k.sh.vd <= k.sh.vrd2 + 1e-6),
    stirrups: perLegProvided >= perLegRequired - 1e-6, spacing: a.stirrups.spacing <= sMax + 1e-6,
    al: held.area && held.dia, alSpacing: held.spacing, skin: !side || holdsSkin(a, side), torsionSection: cases.every((k) => k.tor.sectionOk),
    combos: combos.every((k) => k.ratio <= 1 + 1e-6), legs: a.stirrups.legs >= req.legs, rhoMax: rhoTotal <= 0.04 + 1e-9,
  };
  const areaOk = (sign: 'pos' | 'neg') => faceHolds(a, req.bySection, sign);
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && Object.values(ok).every(Boolean);
  return { flex, fitBottom, fitTop, areaBottom, areaTop, sh, tor, shear, spacing, torsion, crush, vdMax, vr, legs, reqLegs: req.legs, perLegProvided, perLegRequired, perLegLeast: Math.max(...cases.map((k) => perLegOf(k, Infinity))), sMax, alProvided, alGap: held.gap, rhoTotal, side, cage: a, twist, crack, combos, ok, all };
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => x >= 10 && x <= 25);

const bumpFace = (groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number) =>
  proposeBeamFace(groupsArea(groups) + barArea(groups.find((g) => g.count > 0)?.dia ?? 16) * 0.999, d.b, d.h, c.cover, sd, LONG(c));

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext, t: NbrMat): BeamAdopted {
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
  for (const face of ['bottom', 'top'] as const) if ((e.crack[face]?.wk ?? 0) > e.crack.limit + 1e-6) next[face] = narrowerFace(next[face], face, d, c, sd, t, e.crack.moments);
  if (!e.ok.legs) next.stirrups.legs = e.reqLegs;
  if (Math.min(e.shear.sh.vd, e.shear.sh.vrd2) > e.vr + 1e-6 || !e.ok.stirrups || !e.ok.spacing || over('stir') || over('shear')) {
    if (!e.ok.spacing && next.stirrups.spacing > e.sMax + 1e-9) next.stirrups.spacing = roundDown(e.sMax);
    else {
      const more = moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(e.sMax)));
      if (more) next.stirrups = more;
      else if (e.perLegLeast <= e.perLegProvided + 1e-6) next.stirrups.legs += 2;
    }
  }
  if (!e.ok.al || !e.ok.alSpacing || !e.ok.skin) next.torsionLong = perimeterBars(webOf(d, c.cover, sd), e.twist, e.side, (f) => beamBarWhere(c, f));
  Object.assign(next, facesAtLeast(next, (g, n) => beamFaceWithBars(groupsArea(g), n, d.b, c.cover, sd, LONG(c)) ?? g));
  return next;
}

export function beamRow(d: BeamDemand, c: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
  const t = nbrMat(c.mat);
  const needs = flexureNeeds(c, t, d);
  const heavier = (p: SectionNeed, q: SectionNeed) => (q.r.asReq > p.r.asReq + 1e-9 || (Math.abs(q.r.asReq - p.r.asReq) <= 1e-9 && q.env.value > p.env.value) ? q : p);
  const gPos = needs.pos.reduce(heavier);
  const hogging = needs.neg.filter((x) => x.env.value > 1e-6);
  const gNeg = (hogging.length ? hogging : needs.neg).reduce(heavier);
  const bottomReq = gPos.r.asReq, topReq = hogging.length ? gNeg.r.asReq : 0;
  const bySection = [
    ...needs.pos.filter((x) => x.env.value > 1e-6 || x.s === 'span').map((x) => ({ section: x.s, sign: 'pos' as const, req: x.r.asReq, strength: x.r.as })),
    ...hogging.map((x) => ({ section: x.s, sign: 'neg' as const, req: x.r.asReq, strength: x.r.as })),
  ];
  const d0 = gPos.r.d;
  const sh0 = shearState(t, d.b, d0, d.vu.value, d.nAtV);
  const req: Requirement = { bottom: bottomReq, top: topReq, bySection, legs: legsAcross(d.b, c.cover, c.stirrupDia, sh0.stMax) };
  const tor0 = torsionState(t, c, d.b, d.h, sh0, d.tu.value, c.torsion);
  const side0 = sideBarsOf(d, c);
  const legs = req.legs;
  const perLeg = Math.max(sh0.swReq, sh0.swMin) / legs + tor0.aoS;

  const compression = (list: SectionNeed[]) => compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6).map((x) => x.r.asComp));
  const compTop = compression(needs.pos), compBottom = compression(hogging);
  const sides: Pick<BeamAdopted, 'torsionLong'> = tor0.design || side0 ? { torsionLong: perimeterBars(webOf(d, c.cover, c.stirrupDia), twistOf(tor0), side0, (f) => beamBarWhere(c, f)) } : {};
  const hangers = [{ count: 2, dia: hangerBar(c) }], first = firstAreas(req, { top: compTop, bottom: compBottom }, sides, groupsArea(hangers));
  const initial: BeamAdopted = {
    bottom: proposeBeamFace(first.bottom, d.b, d.h, c.cover, c.stirrupDia, c.diameters),
    top: first.top > 0 ? proposeBeamFace(first.top, d.b, d.h, c.cover, c.stirrupDia, c.diameters) : hangers,
    stirrups: proposeStirrups(perLeg, legs, roundDown(sh0.sMax), c),
    ...sides,
  };
  const moments = frequentMoments(d, c);
  let proposed = initial, iterations = 0;
  let ev = evaluate(d, c, t, proposed, req, moments);
  const loop = () => {
    for (let k = 0; !ev.all && k < MAX_ITERATIONS; k++) {
      iterations++;
      proposed = improve(proposed, ev, d, c, t);
      ev = evaluate(d, c, t, proposed, req, moments);
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const faces = searchFaces(ev.cage, first.bottom, first.top, d, c, (x) => flexHolds(c, t, d, flexuralCage(x)));
    proposed = faces ?? { ...ev.cage, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, t, proposed, req, moments);
    if (faces) loop();
  }
  const e = adopted ? evaluate(d, c, t, adopted, req, moments) : ev, a = e.cage;
  proposed = ev.cage;
  const asked = withTorsionShare(req, a);
  const verifications = checks(d, t, e, a, asked, fmt);
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
  verifications.unshift(...flangeUnknownCheck(d));
  if (missing) verifications.unshift(missing);
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);
  const steps: StepGroup[] = [
    dataSteps(d, c, t, fmt, !e.crack.bottom && !e.crack.top),
    flexureSteps('rcSheets.g.flexBottom', t, gPos, a.bottom, e.flex.filter((x) => x.sign === 'pos'), fmt),
    ...(topReq > 0 ? [flexureSteps('rcSheets.g.flexTop', t, gNeg, a.top, e.flex.filter((x) => x.sign === 'neg'), fmt)] : []),
    shearSteps(d, t, e, a.stirrups, fmt),
    torsionSteps(c, e, a, fmt),
    ...(e.crack.bottom || e.crack.top ? [{ title: 'rcSheets.ec2.g.crack', steps: [...(e.crack.bottom ? crackSteps('rcSheets.g.flexBottom', e.crack.bottom, t, e.crack.limit, fmt) : []), ...(e.crack.top ? crackSteps('rcSheets.g.flexTop', e.crack.top, t, e.crack.limit, fmt) : [])] }] : []),
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As(d) → MRd ≥ MSd; x/d ≤ 0.45; s ≤ s,max', value: String(iterations), ok: ev.all }],
    },
  ];
  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: { bottom: asked.bottom, top: asked.top, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.perLegRequired, legs: e.legs, sMax: e.sMax, al: Math.max(e.torsion.tor.asl, e.side?.area ?? 0), torsionNeglected: !e.torsion.tor.design, tuDesign: e.torsion.tor.tdDesign, twist: { none: 0, full: e.torsion.tor.tdFull }, bySection: asked.bySection, ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}) },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications,
    wide: (['bottom', 'top'] as const).flatMap((face) => { const x = e.crack[face]; return x && x.wk > e.crack.limit + 1e-6 ? [{ face, x: x.x0 }] : []; }),
    combos: comboTable(d, c, t, a, topReq > 0, fmt),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

function checks(d: BeamDemand, t: NbrMat, e: Evaluation, a: BeamAdopted, asked: { bottom: number; top: number }, fmt: Fmt): CheckLine[] {
  const loaded = e.flex.filter((x) => x.mu > 1e-6);
  const worst = loaded.reduce<NbrFlexure | undefined>((w, x) => (!w || x.xd > w.xd ? x : w), undefined);
  const sh = e.shear.sh, tor = e.torsion.tor, crush = e.crush;
  return [
    ...loaded.map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.phiMn >= x.mu - 1e-6, {
      clause: '17.2.2', demand: `${fmt(x.mu)} kN·m`, capacity: `${fmt(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn),
    })),
    ...axialOnlyChecks(e.flex, '17.2.2', fmt),
    ...(worst ? [check(U('rcSheets.v.ductility'), worst.xd <= t.xdMax + 1e-9, { clause: '14.6.4.3', demand: `x/d = ${fmt(worst.xd, 3)}`, capacity: `≤ ${fmt(t.xdMax, 2)}`, ratio: ratioOf(worst.xd, t.xdMax) })] : []),
    check('rcSheets.nbr6118.v.rhoMax', e.ok.rhoMax, { clause: '17.3.5.2.4', demand: `(As + A′s)/Ac = ${fmt(e.rhoTotal * 100, 2)} %`, capacity: '≤ 4 %', ratio: e.rhoTotal / 0.04 }),
    check('rcSheets.v.minBottom', e.areaBottom, { clause: '17.3.5.2.1', demand: `${fmt(asked.bottom)} cm²`, capacity: `${fmt(groupsArea(a.bottom))} cm²`, ratio: ratioOf(asked.bottom, groupsArea(a.bottom)) }),
    ...(asked.top > 0 ? [check('rcSheets.v.minTop', e.areaTop, { clause: '17.3.5.2.1', demand: `${fmt(asked.top)} cm²`, capacity: `${fmt(groupsArea(a.top))} cm²`, ratio: ratioOf(asked.top, groupsArea(a.top)) })] : []),
    check(U('rcSheets.v.fitBottom'), e.fitBottom, { clause: '18.3.2.2', capacity: '≥ max(Ø; 20 mm)' }),
    check(U('rcSheets.v.fitTop'), e.fitTop, { clause: '18.3.2.2', capacity: '≥ max(Ø; 20 mm)' }),
    ...(e.crack.bottom || e.crack.top ? [((w) => check('rcSheets.ec2.v.crack', e.ok.crack, { clause: '17.3.3.2, 13.4.2', demand: `wk = ${fmt(w.wk, 2)} mm; σs = ${fmt(w.sigma, 0)} MPa`, capacity: `≤ ${fmt(e.crack.limit, 1)} mm`, ratio: w.wk / e.crack.limit }))([e.crack.bottom, e.crack.top].filter((x): x is FaceCrack => !!x).reduce((w, x) => (x.wk > w.wk ? x : w)))] : []),
    check('rcSheets.nbr6118.v.vrd2', e.ok.vrd2, { clause: '17.4.2.2', demand: `${fmt(e.vdMax)} kN`, capacity: `${fmt(e.sh.vrd2)} kN`, ratio: ratioOf(e.vdMax, e.sh.vrd2) }),
    check('rcSheets.v.shear', e.ok.shear, { clause: '17.4.2.2', demand: `${fmt(sh.vd)} kN`, capacity: `${fmt(e.vr)} kN`, ratio: ratioOf(sh.vd, e.vr) }),
    check('rcSheets.v.stirrupsVT', e.ok.stirrups, { clause: tor.design ? '17.4.1.1.1, 17.5.1.6' : '17.4.1.1.1, 17.4.2.2', demand: `${fmt(e.perLegRequired)} cm²/m`, capacity: `${fmt(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
    check(U('rcSheets.v.stirrupSpacing'), e.ok.spacing, { clause: '18.3.3.2', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sMax * 100, 1)} cm` }),
    ...(e.reqLegs > 2 ? [check(U('rcSheets.v.stirrupLegs'), e.ok.legs, { clause: '18.3.3.2', demand: String(a.stirrups.legs), capacity: `≥ ${e.reqLegs}` })] : []),
    ...(tor.design ? [
      check('rcSheets.v.al', e.ok.al, { clause: '17.5.1.6', demand: `${fmt(tor.asl)} cm²`, capacity: `${fmt(e.alProvided)} cm²`, ratio: ratioOf(tor.asl, e.alProvided) }),
      check('rcSheets.v.alSpacing', e.ok.alSpacing, { clause: '18.3.4', demand: `${fmt(e.alGap * 100, 1)} cm`, capacity: '≤ 35 cm' }),
      check(U('rcSheets.v.torsionSection'), e.ok.torsionSection, { clause: '17.7.2.2', demand: `VSd/VRd2 + TSd/TRd2 = ${fmt(crush.tor.interaction, 3)}`, capacity: '≤ 1', ratio: crush.tor.interaction }),
    ] : d.tu.value > 1e-6 ? [check('rcSheets.nbr6118.v.torsionCompat', true, { clause: '17.5.1.2', demand: `TSd = ${fmt(d.tu.value)} kN·m`, capacity: '—' })] : []),
    ...(e.side ? [skinCheck('rcSheets.nbr6118.v.skin', '17.3.5.2.3', a, e.side, fmt)] : []),
    ...((w) => (w ? [check('rcSheets.v.everyCombo', e.ok.combos, { clause: '17.2.2, 17.4.2.2', demand: w.combo, ratio: w.ratio })] : []))(e.combos.reduce<ComboRatio | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined)),
  ];
}

function comboTable(d: BeamDemand, c: BeamContext, t: NbrMat, a: BeamAdopted, hogging: boolean, fmt: Fmt): ComboTable {
  const ratios = comboRatios(d, c, t, a, hogging);
  return {
    headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'],
    rows: d.combos.map((k, i) => ({ combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(k.v, 1), fmt(k.t, 1), fmt(k.nSpan, 1)], ratio: ratios[i]!.ratio, ok: ratios[i]!.ratio <= 1 + 1e-6 })),
  };
}

function comboRatios(d: BeamDemand, c: BeamContext, t: NbrMat, a: BeamAdopted, hogging: boolean): ComboRatio[] {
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
    const carries = (b: { top: BarGroup[]; bottom: BarGroup[] }, n: number) => !!stripAtAxial(beamStrip(d, c, b.bottom, b.top, sd, true).strip, t, n);
    const moment = { start: k.mStart, span: k.mSpan, end: k.mEnd };
    const axial = Math.max(...SECTION_NAMES.map((s) => zeroMomentRatio(moment[s], bars[s][1], () => carries(bars[s][0], bars[s][1]))));
    const pos = Math.max(axial, at(k.mStart, S, k.nStart, true), at(k.mSpan, M, k.nSpan, true), at(k.mEnd, E, k.nEnd, true), ratioOf(k.mPos, peak(sp, true)));
    const neg = Math.max(at(k.mStart, S, k.nStart, false), at(k.mSpan, M, k.nSpan, false), at(k.mEnd, E, k.nEnd, false),
      ratioOf(k.mNeg, sn ? peak(sn, false) : Math.min(mr(S, false, k.nStart), mr(E, false, k.nEnd), mr(M, false, k.nSpan))));
    const { sh, tor } = cases[i]!;
    const spacing = ratioOf(a.stirrups.spacing, sh.sMax);
    const stir = Math.max(ratioOf(perLegOf(cases[i]!, legs), perLegProvided), spacing > 1 + 1e-9 ? spacing : 0), al = tor.design ? ratioOf(tor.asl, alProvided) : 0;
    const vr = vrOf(t, sh, a.stirrups), shear = ratioOf(Math.min(k.v, sh.vrd2), vr), section = Math.max(ratioOf(k.v, sh.vrd2), tor.design ? tor.interaction : 0);
    return { combo: k.combo, pos, neg, stir, shear, section, al, ratio: Math.max(pos, neg, stir, ratioOf(k.v, vr), section, al) };
  });
}

function dataSteps(d: BeamDemand, c: BeamContext, t: NbrMat, f: Fmt, noCrack: boolean): StepGroup {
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
      { label: 'rcSheets.s.cover', formula: 'c', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'MSd(x = c) · VSd, TSd(x = c + d)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; d = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.s.flangeWidth', formula: 'bf · hf (14.6.2.2)', value: `bf = ${f(d.flange.bf * 100, 0)} cm; hf = ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start'), sec('span'), sec('end'),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6
        ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'VSd', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'TSd', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
      ...(noCrack ? [{ label: 'rcSheets.nbr6118.s.crackOut', value: '' }] : []),
    ],
  };
}

function flexureSteps(title: string, t: NbrMat, need: SectionNeed, bars: BarGroup[], fl: NbrFlexure[], f: Fmt): StepGroup {
  const r = need.r;
  const steps: Step[] = [
    { label: `rcSheets.sec.${need.s}`, formula: `MSd = ${f(need.env.value)} kN·m; NSd = ${f(need.n)} kN`, value: need.env.source?.combo ?? '' },
    { label: 'rcSheets.s.d', formula: 'd = h − c − Øt − Ø/2', value: `${f(r.d * 100, 1)} cm` },
    { label: 'rcSheets.nbr6118.s.block', formula: `εcu = ${f(t.ecu * 1000, 1)} ‰; C = σcd·b·λ·x, λ = ${f(t.lambda, 2)} (17.2.2); ηc = ${f(t.sigmaC / (0.85 * t.fcd), 3)} (8.2.10.1)`, value: '' },
  ];
  if (need.env.value <= 1e-6) steps.push({ label: 'rcSheets.s.noMoment', value: '' });
  else {
    steps.push(
      { label: 'rcSheets.s.c', formula: 'ΣF = NSd → x', value: `${f(r.c * 100, 2)} cm` },
      { label: U('rcSheets.s.asLim'), formula: `As,lim: x/d = ${f(t.xdMax, 2)} (14.6.4.3)`, value: `${f(r.asLim)} cm²` },
      ...(r.asComp > 1e-6 ? [{ label: 'rcSheets.s.compression', formula: 'A′s = ΔM/((d − d′)·σ′sd)', value: `${f(r.asComp)} cm²` }] : []),
      { label: 'rcSheets.s.asStrength', formula: 'MRd(As) = MSd', value: `${f(r.as)} cm²`, ok: !r.impossible },
    );
  }
  steps.push(
    { label: 'rcSheets.s.asMin', formula: 'Md,mín = 0.8·W0·fctk,sup; ρ ≥ 0.15 % (17.3.5.2.1)', value: `${f(r.asMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,mín)', value: `${f(r.asReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.asReq - 1e-6 },
  );
  for (const k of fl.filter((x) => x.mu > 1e-6)) {
    steps.push({ label: `rcSheets.sec.${k.section}`, formula: `d = ${f(k.d * 100, 1)} cm; x/d = ${f(k.xd, 3)} (≤ ${f(t.xdMax, 2)})`, value: `MRd = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  }
  return { title, steps };
}

function shearSteps(d: BeamDemand, t: NbrMat, e: Evaluation, st: Stirrups, f: Fmt): StepGroup {
  const s = e.shear.sh;
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: `VSd; NSd = ${f(s.nd)} kN`, value: `${f(d.vu.value)} kN${d.vu.source ? ` (${d.vu.source.combo})` : ''}` },
      { label: 'rcSheets.nbr6118.s.vc', formula: 'Vc = Vc0 = 0.6·fctd·bw·d; NSd < 0 → Vc = 0 (17.4.2.2, I)', value: `${f(s.vc)} kN` },
      { label: 'rcSheets.nbr6118.v.vrd2', formula: `VRd2 = 0.27·αv2·fcd·bw·d; αv2 = 1 − fck/250 = ${f(alphaV2(t), 3)}`, value: `${f(s.vrd2)} kN`, ok: e.ok.vrd2 },
      { label: 'rcSheets.s.avMin', formula: 'ρsw ≥ 0.2·fct,m/fywk (17.4.1.1.1)', value: `${f(s.swMin)} cm²/m` },
      { label: 'rcSheets.s.avReq', formula: s.vd > s.vc ? 'Asw/s = (VSd − Vc)/(0.9·d·fywd)' : 'VSd ≤ Vc → Asw,mín', value: `${f(s.swReq)} cm²/m` },
      { label: U('rcSheets.s.spacing'), formula: s.vd <= 0.67 * s.vrd2 ? 'VSd ≤ 0.67·VRd2: s ≤ min(0.6·d; 300 mm)' : 'VSd > 0.67·VRd2: s ≤ min(0.3·d; 200 mm)', value: `${f(e.sMax * 100, 1)} cm` },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(st), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'VRd3 = Vc + (Asw/s)·0.9·d·fywd ≤ VRd2', value: `${f(e.vr)} ≥ VSd = ${f(e.shear.sh.vd)} kN`, ok: e.ok.shear },
    ],
  };
}

function torsionSteps(c: BeamContext, e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const r = e.torsion.tor;
  const steps: Step[] = [];
  if (c.torsion === 'compatibility' && r.td > 1e-9) steps.push({ label: 'rcSheets.nbr6118.s.compatibility', formula: '17.5.1.2', value: `TSd = ${f(r.td)} kN·m` });
  if (r.design) {
    steps.push(
      { label: 'rcSheets.nbr6118.s.hollow', formula: 'he ≤ A/u, he ≥ 2·c1; Ae, ue (17.5.1.4.1)', value: `he = ${f(r.he * 100, 1)} cm; Ae = ${f(r.ae * 1e4, 0)} cm²; ue = ${f(r.ue * 100, 0)} cm` },
      { label: 'rcSheets.nbr6118.s.trd2', formula: 'TRd2 = 0.5·αv2·fcd·Ae·he (θ = 45°)', value: `${f(r.trd2)} kN·m` },
      { label: 'rcSheets.s.atReq', formula: 'A90/s = TSd/(2·Ae·fywd) (17.5.1.6)', value: `${f(r.aoS)} cm²/m` },
      { label: 'rcSheets.s.legReq', formula: 'Asw/(n·s) + A90/s', value: `${f(e.perLegRequired)} cm²/m` },
      { label: 'rcSheets.s.legProv', formula: `${stirrupsLabel(a.stirrups)}: Ab/s`, value: `${f(e.perLegProvided)} cm²/m`, ok: e.ok.stirrups },
      { label: 'rcSheets.s.alReq', formula: 'Asℓ = TSd·ue/(2·Ae·fywd) ≥ 0.2·fct,m/fywk·he·ue', value: `${f(r.asl)} cm²` },
      { label: 'rcSheets.s.alProv', formula: sidesLabel(a.torsionLong, f), value: `${f(e.alProvided)} cm²`, ok: e.ok.al && e.ok.alSpacing },
      { label: U('rcSheets.s.torsionSection'), formula: 'VSd/VRd2 + TSd/TRd2 ≤ 1 (17.7.2.2)', value: f(r.interaction, 3), ok: r.sectionOk },
    );
  } else if (!(c.torsion === 'compatibility' && r.td > 1e-9)) steps.push({ label: 'rcSheets.nbr6118.s.noTorsion', value: '' });
  return { title: 'rcSheets.g.torsion', steps };
}
