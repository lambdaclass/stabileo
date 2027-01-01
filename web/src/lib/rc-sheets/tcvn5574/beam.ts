import { barArea, groupsArea, moreStirrup, proposeBeamFace, proposeStirrups, roundDown } from '../bars';
import { compressionMargin, hangerBar, SECTION_NAMES, searchFaces, type BeamContext, type BeamDemand, type BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { barsAt, flexChecks, flexHolds, type NbrFlexure, type SectionNeed } from '../nbr6118/beam-flexure';
import { holdsSkin, perimeterBars, settled, sideBarsPlaced, webOf, type SkinNeed } from '../side-bars';
import { flangeUnknownCheck, isGenerous, missingForceCheck, type BarGroup, type BeamAdopted, type StepGroup } from '../types';
import { tcvnMat, type TcvnMat } from './basis';
import { actionCases, clearFits, heldSpacing, legArea, shearRatio, sideBarsOf, torsionOf, type ActionCase } from './beam-actions';
import { flexureNeeds } from './beam-flexure';
import { beamSteps, checks, comboRatios, comboTable, type ComboRatio } from './beam-report';
import { shearState, vrOf } from './shear';
import { crackingTorque, NEGLECTED, type TorsionCheck } from './torsion';

const MAX_ITERATIONS = 40;

export interface Requirement { bottom: number; top: number; bySection: BeamRow['req']['bySection']; compressed: { top: boolean; bottom: boolean } }

export interface Evaluation {
  flex: NbrFlexure[];
  fitBottom: boolean; fitTop: boolean; areaBottom: boolean; areaTop: boolean;
  shear: ActionCase; vr: number; strip: ActionCase;
  torsion: { k: ActionCase; r: TorsionCheck } | null;
  perLegProvided: number; perLegRequired: number; sMax: number;
  side: SkinNeed | null;
  /** The bars given, those of the sides counted side by side. */
  cage: BeamAdopted;
  combos: ComboRatio[];
  ok: { shear: boolean; strip: boolean; stirrups: boolean; spacing: boolean; torsion: boolean; side: boolean; combos: boolean };
  all: boolean;
}

const governing = (cases: ActionCase[], f: (k: ActionCase) => number) => cases.reduce((w, k) => (f(k) > f(w) + 1e-12 ? k : w));

function worstTorsion(d: BeamDemand, c: BeamContext, t: TcvnMat, a: BeamAdopted, cases: ActionCase[]): Evaluation['torsion'] {
  let worst: Evaluation['torsion'] = null;
  for (const k of cases) {
    const r = torsionOf(d, c, t, a, k);
    if (r && (!worst || r.ratio > worst.r.ratio)) worst = { k, r };
  }
  return worst;
}

function evaluate(d: BeamDemand, c: BeamContext, t: TcvnMat, given: BeamAdopted, req: Requirement): Evaluation {
  const a = settled(given, webOf(d, c.cover, given.stirrups.dia), null);
  const flex = flexChecks(c, t, d, a);
  const fits = (face: 'top' | 'bottom') => SECTION_NAMES.every((s) => clearFits(barsAt(a, s)[face], d.b, c.cover, a.stirrups.dia, face === 'top'));
  const cases = actionCases(d, c, t, a, req.top > 0);
  const legs = Math.max(1, a.stirrups.legs), perLegProvided = legArea(a);
  const perLegRequired = Math.max(...cases.map((k) => Math.max(k.sh.swReq, k.sh.swMin))) / legs;
  const sMax = Math.min(...cases.map((k) => k.sh.sMax), heldSpacing(d, c, a, req.compressed));
  const shear = governing(cases, (k) => shearRatio(t, d.b, k, a)), strip = governing(cases, (k) => k.sh.vd / Math.max(k.sh.qMax, 1e-9));
  const torsion = worstTorsion(d, c, t, a, cases);
  const side = sideBarsOf(d, c);
  const combos = comboRatios(d, c, t, a, cases.slice(1));
  const ok = {
    shear: shearRatio(t, d.b, shear, a) <= 1 + 1e-6, strip: strip.sh.vd <= strip.sh.qMax + 1e-6,
    stirrups: perLegProvided >= perLegRequired - 1e-6, spacing: a.stirrups.spacing <= sMax + 1e-6,
    torsion: !torsion || torsion.r.ratio <= 1 + 1e-6,
    side: !side || holdsSkin(a, side),
    combos: combos.every((k) => k.ratio <= 1 + 1e-6),
  };
  const areaOk = (sign: 'pos' | 'neg') => req.bySection.filter((x) => x.sign === sign).every((x) => groupsArea(barsAt(a, x.section)[sign === 'pos' ? 'bottom' : 'top']) >= x.req - 1e-6);
  const fitBottom = fits('bottom'), fitTop = fits('top'), areaBottom = areaOk('pos'), areaTop = areaOk('neg');
  const all = flex.every((f) => f.ok) && fitBottom && fitTop && areaBottom && areaTop && Object.values(ok).every(Boolean);
  return { flex, fitBottom, fitTop, areaBottom, areaTop, shear, vr: vrOf(t, d.b, shear.sh, a.stirrups), strip, torsion, perLegProvided, perLegRequired, sMax, side, cage: a, combos, ok, all };
}

const LONG = (c: BeamContext) => c.diameters.filter((x) => x >= 10 && x <= 32);

/** A face of at least `area` with the clear spacing of 10.3.2: where the thin bars crowd, thicker ones. */
function faceFor(area: number, d: BeamDemand, c: BeamContext, sd: number, top: boolean): BarGroup[] {
  const pool = LONG(c), all = pool.length ? pool : c.diameters;
  const first = proposeBeamFace(area, d.b, d.h, c.cover, sd, all);
  if (clearFits(first, d.b, c.cover, sd, top)) return first;
  for (const least of all) {
    const face = proposeBeamFace(area, d.b, d.h, c.cover, sd, all.filter((x) => x >= least));
    if (groupsArea(face) >= area - 1e-6 && clearFits(face, d.b, c.cover, sd, top)) return face;
  }
  return first;
}

const more = (groups: BarGroup[]) => groupsArea(groups) + barArea(groups.find((g) => g.count > 0)?.dia ?? 16) * 0.999;

/** The closest side bars stand, m. */
const SIDE_PITCH = 0.1;

/** The next stirrups, side bars or bars at the faces, whichever lowers the torsion's ratio the most. */
function moreTorsion(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext, t: TcvnMat, hogging: boolean): BeamAdopted {
  const { perSide, dia } = sideBarsPlaced(a), sides = (n: number, x: number): BeamAdopted => ({ ...a, torsionLong: { count: 2 * n, dia: x, perSide: n } });
  const thicker = perSide ? LONG(c).find((x) => x > dia) : undefined, st = moreStirrup(a.stirrups, c, Math.min(0.15, roundDown(e.sMax)));
  const web = webOf(d, c.cover, a.stirrups.dia), face = (f: 'top' | 'bottom') => faceFor(more(a[f]), d, c, a.stirrups.dia, f === 'top');
  const options: BeamAdopted[] = [
    ...(st ? [{ ...a, stirrups: st }] : []),
    ...(web.h / (perSide + 2) >= SIDE_PITCH - 1e-9 ? [sides(perSide + 1, Math.max(10, dia))] : []),
    ...(thicker ? [sides(perSide, thicker)] : []),
    { ...a, bottom: face('bottom') }, { ...a, top: face('top') }, { ...a, bottom: face('bottom'), top: face('top') },
  ];
  const ratio = (x: BeamAdopted) => worstTorsion(d, c, t, x, actionCases(d, c, t, x, hogging))?.r.ratio ?? 0;
  return options.map((x) => ({ x, r: ratio(x) })).reduce((w, x) => (x.r < w.r - 1e-9 ? x : w)).x;
}

const skinBars = (d: BeamDemand, c: BeamContext, sd: number, side: SkinNeed) =>
  perimeterBars(webOf(d, c.cover, sd), null, side, (f) => LONG(c).find(f) ?? LONG(c).at(-1) ?? 10);

function improve(a: BeamAdopted, e: Evaluation, d: BeamDemand, c: BeamContext, t: TcvnMat, req: Requirement): BeamAdopted {
  const sd = a.stirrups.dia;
  let next: BeamAdopted = structuredClone(a);
  const failing = (sign: 'pos' | 'neg') => e.flex.filter((f) => f.sign === sign && !f.ok);
  const over = (k: 'pos' | 'neg' | 'shear') => e.combos.some((x) => x[k] > 1 + 1e-6);
  const pos = failing('pos'), neg = failing('neg');
  const bump = (face: 'top' | 'bottom') => { next[face] = faceFor(more(next[face]), d, c, sd, face === 'top'); };
  if (pos.some((f) => !f.ductile)) bump('top');
  else if (pos.length || !e.areaBottom || over('pos')) bump('bottom');
  if (neg.some((f) => !f.ductile)) bump('bottom');
  else if (neg.length || !e.areaTop || over('neg')) bump('top');
  if (!e.fitBottom) next.bottom = faceFor(groupsArea(next.bottom), d, c, sd, false);
  if (!e.fitTop) next.top = faceFor(groupsArea(next.top), d, c, sd, true);
  if (!e.ok.spacing && next.stirrups.spacing > e.sMax + 1e-9) next.stirrups.spacing = roundDown(e.sMax);
  else if (!e.ok.shear || !e.ok.stirrups || over('shear')) {
    const st = e.ok.strip ? moreStirrup(next.stirrups, c, Math.min(0.15, roundDown(e.sMax))) : null;
    if (st) next.stirrups = st;
    else if (e.ok.strip && next.stirrups.legs < 6) next.stirrups.legs += 2;
  } else if (e.torsion && !e.ok.torsion && e.torsion.r.strip <= 1 + 1e-6) next = moreTorsion(next, e, d, c, t, req.top > 0);
  if (!e.ok.side && e.side) next.torsionLong = skinBars(d, c, sd, e.side);
  return next;
}

export function beamRow(d: BeamDemand, c: BeamContext, adopted: BeamAdopted | undefined, fmt: Fmt): BeamRow {
  const t = tcvnMat(c.mat);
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
  const compression = (list: SectionNeed[]) => compressionMargin(c) * Math.max(0, ...list.filter((x) => x.env.value > 1e-6).map((x) => x.r.asComp));
  const compTop = compression(needs.pos), compBottom = compression(hogging);
  const req: Requirement = { bottom: bottomReq, top: topReq, bySection, compressed: { top: compTop > 0, bottom: compBottom > 0 } };
  const sh0 = shearState(t, d.b, d.h, gPos.r.d, d.vu.value, d.nAtV);
  const legs = d.b > 0.4 + 1e-9 ? 4 : 2;
  const side = sideBarsOf(d, c);
  const initial: BeamAdopted = {
    bottom: faceFor(Math.max(bottomReq, compBottom), d, c, c.stirrupDia, false),
    top: topReq > 0 || compTop > 0 ? faceFor(Math.max(topReq, compTop), d, c, c.stirrupDia, true) : [{ count: 2, dia: hangerBar(c) }],
    stirrups: proposeStirrups(Math.max(sh0.swReq, sh0.swMin) / legs, legs, roundDown(sh0.sMax), c),
    ...(side ? { torsionLong: skinBars(d, c, c.stirrupDia, side) } : {}),
  };
  let proposed = initial, iterations = 0, ev = evaluate(d, c, t, proposed, req);
  const loop = () => {
    for (let k = 0; !ev.all && k < MAX_ITERATIONS; k++) {
      const was = JSON.stringify(proposed);
      proposed = improve(proposed, ev, d, c, t, req);
      if (JSON.stringify(proposed) === was) break;
      iterations++;
      ev = evaluate(d, c, t, proposed, req);
    }
  };
  loop();
  if (!adopted && !ev.flex.every((f) => f.ok)) {
    const faces = searchFaces(proposed, Math.max(bottomReq, compBottom), Math.max(topReq, compTop), d, c, (x) => flexHolds(c, t, d, x));
    proposed = faces ?? { ...proposed, bottom: initial.bottom, top: initial.top };
    ev = evaluate(d, c, t, proposed, req);
    if (faces) loop();
  }
  const e = adopted ? evaluate(d, c, t, adopted, req) : ev, a = e.cage;
  proposed = ev.cage;
  const verifications = checks(d, c, t, e, a, req, fmt);
  const missing = missingForceCheck(d.missing, d.combos.length, d.oblique);
  verifications.unshift(...flangeUnknownCheck(d));
  if (missing) verifications.unshift(missing);
  const allOk = verifications.every((v) => v.ok), generous = isGenerous(verifications);
  const steps: StepGroup[] = [
    ...beamSteps(d, c, t, e, a, { pos: gPos, neg: topReq > 0 ? gNeg : null }, fmt),
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As → Mult ≥ M; x ≤ ξR·h0; Q ≤ Qb + Qsw', value: String(iterations), ok: ev.all }],
    },
  ];
  return {
    family: 'beam', key: d.key, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, demand: d,
    req: {
      bottom: bottomReq, top: topReq, bottomAt: gPos.s, topAt: gNeg.s, stirrupPerLeg: e.torsion ? Math.max(e.perLegProvided, e.perLegRequired) : e.perLegRequired, legs: Math.max(1, a.stirrups.legs), sMax: e.sMax,
      al: e.torsion ? sideBarsPlaced(a).area : e.side?.area ?? 0, torsionNeglected: !e.torsion, tuDesign: e.torsion?.k.td ?? 0, bySection,
      ...(e.torsion ? { twist: { none: NEGLECTED * crackingTorque(t, d.b, d.h), full: e.torsion.k.td, beside: true } } : {}),
      ...(compTop > 0 || compBottom > 0 ? { compression: { top: compTop, bottom: compBottom } } : {}),
    },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, flexure: e.flex, verifications, combos: comboTable(d, e.combos, fmt),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

