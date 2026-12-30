import { groupsArea, groupsLabel, stirrupsLabel } from '../bars';
import { axialOnlyChecks, peakSection, SECTION_NAMES, zeroMomentRatio, type BeamContext, type BeamDemand, type SectionName } from '../beam-row';
import type { Fmt } from '../format';
import { barsAt, beamStrip, mrOf, sectionOf, type NbrFlexure, type SectionNeed } from '../nbr6118/beam-flexure';
import { stripAtAxial } from '../nbr6118/section';
import { sidesLabel, skinCheck } from '../side-bars';
import { check, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type ComboTable, type Step, type StepGroup } from '../types';
import type { Evaluation, Requirement } from './beam';
import type { TcvnMat } from './basis';
import { legArea, shearRatio, torsionOf, type ActionCase } from './beam-actions';
import { leastSteel } from './beam-flexure';
import { materialSteps } from './steps';
import { crackingTorque, NEGLECTED, stripTorque } from './torsion';

export interface ComboRatio { combo: string; pos: number; neg: number; shear: number; ratio: number }

type Bars = { top: BarGroup[]; bottom: BarGroup[] };

/** The bars each side of `x`, where a moment peaks between a line's sections; `s`'s own without its stations. */
export function barsAround(d: BeamDemand, a: BeamAdopted, x: number | undefined, s: SectionName): Bars[] {
  if (x === undefined || !a.stations?.length) return [barsAt(a, s)];
  const all = [...SECTION_NAMES.map((name) => ({ x: sectionOf(d, name).x, ...barsAt(a, name) })), ...a.stations];
  const before = all.filter((p) => p.x <= x + 1e-9).sort((p, q) => q.x - p.x)[0], after = all.filter((p) => p.x >= x - 1e-9).sort((p, q) => p.x - q.x)[0];
  return [before, after].filter((p) => !!p);
}

export function comboRatios(d: BeamDemand, c: BeamContext, t: TcvnMat, a: BeamAdopted, cases: ActionCase[]): ComboRatio[] {
  const sd = a.stirrups.dia;
  const mr = (b: Bars, sag: boolean, n: number) => (sag ? mrOf(d, c, t, b.bottom, b.top, sd, true, n) : mrOf(d, c, t, b.top, b.bottom, sd, false, n));
  const carries = (b: Bars, n: number) => !!stripAtAxial(beamStrip(d, c, b.bottom, b.top, sd, true).strip, t, n);
  return d.combos.map((k, i) => {
    const at = { start: { m: k.mStart, n: k.nStart }, span: { m: k.mSpan, n: k.nSpan }, end: { m: k.mEnd, n: k.nEnd } };
    const flex = (sag: boolean) => Math.max(...SECTION_NAMES.map((s) => (sag === at[s].m >= 0 ? ratioOf(Math.abs(at[s].m), mr(barsAt(a, s), sag, at[s].n)) : 0)));
    const peak = (x: number | undefined, s: SectionName, sag: boolean) => Math.min(...barsAround(d, a, x, s).map((b) => mr(b, sag, at[s].n)));
    const sn = peakSection(d, k.xNeg);
    const axial = Math.max(...SECTION_NAMES.map((s) => zeroMomentRatio(at[s].m, at[s].n, () => carries(barsAt(a, s), at[s].n))));
    const pos = Math.max(axial, flex(true), ratioOf(k.mPos, peak(k.xPos, peakSection(d, k.xPos) ?? 'span', true)));
    const neg = Math.max(flex(false), ratioOf(k.mNeg, sn ? peak(k.xNeg, sn, false) : Math.min(...SECTION_NAMES.map((s) => peak(undefined, s, false)))));
    const act = cases[i]!, s = act.sh;
    const shear = Math.max(
      shearRatio(t, d.b, act, a), ratioOf(s.vd, s.qMax), ratioOf(Math.max(s.swReq, s.swMin) / Math.max(1, a.stirrups.legs), legArea(a)),
      a.stirrups.spacing > s.sMax + 1e-6 ? a.stirrups.spacing / s.sMax : 0,
    );
    return { combo: k.combo, pos, neg, shear, ratio: Math.max(pos, neg, shear, torsionOf(d, c, t, a, act)?.ratio ?? 0) };
  });
}

export const comboTable = (d: BeamDemand, ratios: ComboRatio[], fmt: Fmt): ComboTable => ({
  headers: ['M i', 'M x*', 'M j', 'V', 'T', 'N'],
  rows: d.combos.map((k, i) => ({ combo: k.combo, values: [fmt(k.mStart, 1), fmt(k.mSpan, 1), fmt(k.mEnd, 1), fmt(k.v, 1), fmt(k.t, 1), fmt(k.nSpan, 1)], ratio: ratios[i]!.ratio, ok: ratios[i]!.ratio <= 1 + 1e-6 })),
});

export function checks(d: BeamDemand, c: BeamContext, t: TcvnMat, e: Evaluation, a: BeamAdopted, req: Requirement, fmt: Fmt): CheckLine[] {
  const loaded = e.flex.filter((x) => x.mu > 1e-6);
  const worst = loaded.reduce<NbrFlexure | undefined>((w, x) => (!w || x.xd > w.xd ? x : w), undefined);
  const sh = e.shear.sh, strip = e.strip.sh, tor = e.torsion;
  const heaviest = e.combos.reduce<ComboRatio | undefined>((w, x) => (!w || x.ratio > w.ratio ? x : w), undefined);
  return [
    ...loaded.map((x) => check(x.sign === 'pos' ? `rcSheets.v.flexPos.${x.section}` : `rcSheets.v.flexNeg.${x.section}`, x.phiMn >= x.mu - 1e-6, { clause: '8.1.2', demand: `${fmt(x.mu)} kN·m`, capacity: `${fmt(x.phiMn)} kN·m`, ratio: ratioOf(x.mu, x.phiMn) })),
    ...axialOnlyChecks(e.flex, '8.1.2', fmt),
    ...(worst ? [check('rcSheets.v.ductility', worst.xd <= t.xdMax + 1e-9, { clause: '8.1.2.2', demand: `x/h0 = ${fmt(worst.xd * t.lambda, 3)}`, capacity: `≤ ξR = ${fmt(t.xiR, 3)}`, ratio: ratioOf(worst.xd, t.xdMax) })] : []),
    check('rcSheets.v.minBottom', e.areaBottom, { clause: '8.1.1, 10.3.3', demand: `${fmt(req.bottom)} cm²`, capacity: `${fmt(groupsArea(a.bottom))} cm²`, ratio: ratioOf(req.bottom, groupsArea(a.bottom)) }),
    ...(req.top > 0 ? [check('rcSheets.v.minTop', e.areaTop, { clause: '8.1.1, 10.3.3', demand: `${fmt(req.top)} cm²`, capacity: `${fmt(groupsArea(a.top))} cm²`, ratio: ratioOf(req.top, groupsArea(a.top)) })] : []),
    check('rcSheets.v.fitBottom', e.fitBottom, { clause: '10.3.2', capacity: '≥ max(Ø; 25 mm)' }),
    check('rcSheets.v.fitTop', e.fitTop, { clause: '10.3.2', capacity: '≥ max(Ø; 30 mm)' }),
    check('rcSheets.nbr6118.v.vrd2', e.ok.strip, { clause: '8.1.3', demand: `${fmt(strip.vd)} kN`, capacity: `${fmt(strip.qMax)} kN`, ratio: ratioOf(strip.vd, strip.qMax) }),
    check('rcSheets.v.shear', e.ok.shear, { clause: '8.1.3', demand: `${fmt(sh.vd)} kN`, capacity: `${fmt(e.vr)} kN`, ratio: ratioOf(sh.vd, e.vr) }),
    check('rcSheets.tcvn5574.v.stirrups', e.ok.stirrups, { clause: '8.1.3', demand: `${fmt(e.perLegRequired)} cm²/m`, capacity: `${fmt(e.perLegProvided)} cm²/m`, ratio: ratioOf(e.perLegRequired, e.perLegProvided) }),
    check('rcSheets.v.stirrupSpacing', e.ok.spacing, { clause: '10.3.4', demand: `${fmt(a.stirrups.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(e.sMax * 100, 1)} cm` }),
    ...(tor ? [
      check('rcSheets.tcvn5574.v.torsionShear', Math.max(tor.r.strip, tor.r.shear) <= 1 + 1e-6, { clause: '8.1.4', demand: `T = ${fmt(tor.k.td)} kN·m · Q = ${fmt(tor.k.sh.vd)} kN`, capacity: `T0 = ${fmt(tor.r.t0)} kN·m`, ratio: Math.max(tor.r.strip, tor.r.shear) }),
      check('rcSheets.tcvn5574.v.torsionMoment', tor.r.moment <= 1 + 2e-6, { clause: '8.1.4', demand: '(T/T0)² + (M/M0)²', capacity: '≤ 1', ratio: Math.sqrt(tor.r.moment) }),
    ] : d.tu.value > 1e-6 ? [check(c.torsion === 'compatibility' ? 'rcSheets.nbr6118.v.torsionCompat' : 'rcSheets.tcvn5574.v.torsionSmall', true, { clause: '8.1.4', demand: `T = ${fmt(d.tu.value)} kN·m`, capacity: c.torsion === 'compatibility' ? '—' : `≤ ${fmt(NEGLECTED * crackingTorque(t, d.b, d.h))} kN·m` })] : []),
    ...(e.side ? [skinCheck('rcSheets.nbr6118.v.skin', 'SP 63.13330 10.4.13', a, e.side, fmt)] : []),
    ...(heaviest ? [check('rcSheets.v.everyCombo', e.ok.combos, { clause: '8.1', demand: heaviest.combo, ratio: heaviest.ratio })] : []),
  ];
}

export function beamSteps(d: BeamDemand, c: BeamContext, t: TcvnMat, e: Evaluation, a: BeamAdopted, need: { pos: SectionNeed; neg: SectionNeed | null }, f: Fmt): StepGroup[] {
  return [
    dataSteps(d, c, t, f),
    flexureSteps('rcSheets.g.flexBottom', d, t, need.pos, a.bottom, e.flex.filter((x) => x.sign === 'pos'), f),
    ...(need.neg ? [flexureSteps('rcSheets.g.flexTop', d, t, need.neg, a.top, e.flex.filter((x) => x.sign === 'neg'), f)] : []),
    shearSteps(e, a, f),
    torsionSteps(d, c, t, e, a, f),
  ];
}

function dataSteps(d: BeamDemand, c: BeamContext, t: TcvnMat, f: Fmt): StepGroup {
  const src = (s: { source?: { combo: string } }) => (s.source ? ` (${s.source.combo})` : '');
  const sec = (name: SectionName): Step => {
    const s = sectionOf(d, name);
    return { label: `rcSheets.sec.${name}`, formula: `x = ${f(s.x)} m`, value: `M⁺ = ${f(s.pos.value)}${src(s.pos)} · M⁻ = ${f(s.neg.value)}${src(s.neg)} kN·m` };
  };
  return {
    title: 'rcSheets.g.data',
    steps: [
      { label: 'rcSheets.s.section', formula: 'b × h · ℓ', value: `${f(d.b * 100, 0)} × ${f(d.h * 100, 0)} cm · ${f(d.length)} m` },
      ...materialSteps(t, f),
      { label: 'rcSheets.s.cover', formula: 'c', value: `${f(c.cover * 100, 1)} cm` },
      d.faces ? { label: 'rcSheets.s.atFaces', formula: 'M(x = c) · Q, T(x = c + h0)', value: `${f(d.faces.start * 100, 0)} · ${f(d.faces.end * 100, 0)} cm; h0 = ${f(d.faces.shearAt * 100, 0)} cm` } : { label: 'rcSheets.s.assumptionAxis', value: '' },
      ...(d.flange ? [{ label: 'rcSheets.tcvn5574.s.flangeGiven', formula: "b′f · h′f", value: `${f(d.flange.bf * 100, 0)} · ${f(d.flange.hf * 100, 0)} cm` }] : []),
      sec('start'), sec('span'), sec('end'),
      ...(d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6
        ? [{ label: 'rcSheets.s.negAny', formula: `x = ${f(d.negAny.source?.x ?? 0)} m`, value: `M⁻ = ${f(d.negAny.value)} kN·m${src(d.negAny)}` }] : []),
      { label: 'rcSheets.s.vu', formula: 'Q', value: `${f(d.vu.value)} kN${src(d.vu)}` },
      { label: 'rcSheets.s.tu', formula: 'T', value: `${f(d.tu.value)} kN·m${src(d.tu)}` },
      { label: 'rcSheets.nbr6118.s.crackOut', value: '' },
    ],
  };
}

function flexureSteps(title: string, d: BeamDemand, t: TcvnMat, need: SectionNeed, bars: BarGroup[], fl: NbrFlexure[], f: Fmt): StepGroup {
  const r = need.r, least = leastSteel(t, d.b, d.h, r.d, d.flange, need.sign);
  const steps: Step[] = [
    { label: `rcSheets.sec.${need.s}`, formula: `M = ${f(need.env.value)} kN·m; N = ${f(need.n)} kN`, value: need.env.source?.combo ?? '' },
    { label: 'rcSheets.s.d', formula: 'h0 = h − c − Øw − Ø/2', value: `${f(r.d * 100, 1)} cm` },
    { label: 'rcSheets.nbr6118.s.block', formula: `Rb·b·x; ξR = ${f(t.lambda, 1)}/(1 + εs,el/εb2) (8.1.2.2)`, value: `ξR = ${f(t.xiR, 3)}` },
  ];
  if (need.env.value <= 1e-6) steps.push({ label: 'rcSheets.s.noMoment', value: '' });
  else {
    steps.push(
      { label: 'rcSheets.s.c', formula: 'Rs·As − Rsc·A′s = Rb·b·x', value: `x = ${f(r.c * t.lambda * 100, 2)} cm` },
      { label: 'rcSheets.tcvn5574.s.asLim', formula: 'As(x = ξR·h0)', value: `${f(r.asLim)} cm²` },
      ...(r.asComp > 1e-6 ? [{ label: 'rcSheets.s.compression', formula: "A′s = ΔM/(Rsc·(h0 − a′))", value: `${f(r.asComp)} cm²` }] : []),
      { label: 'rcSheets.s.asStrength', formula: 'Mult(As) = M', value: `${f(r.as)} cm²`, ok: !r.impossible },
    );
  }
  steps.push(
    { label: 'rcSheets.s.asMin', formula: 'max(0.1 %·b·h0; min(1.15·As; As(Mcrc))) (10.3.3, 8.1.1)', value: `max(${f(least.ratio)}; min(${f(1.15 * r.as)}; ${f(least.crack)})) = ${f(r.asMin)} cm²` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${f(r.asReq)} cm²` },
    { label: 'rcSheets.s.adopted', formula: groupsLabel(bars), value: `${f(groupsArea(bars))} cm²`, ok: groupsArea(bars) >= r.asReq - 1e-6 },
  );
  for (const k of fl.filter((x) => x.mu > 1e-6)) {
    steps.push({ label: `rcSheets.sec.${k.section}`, formula: `h0 = ${f(k.d * 100, 1)} cm; x/h0 = ${f(k.xd * t.lambda, 3)} (≤ ${f(t.xiR, 3)})`, value: `Mult = ${f(k.phiMn)} ≥ ${f(k.mu)} kN·m`, ok: k.ok });
  }
  return { title, steps };
}

function shearSteps(e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const s = e.shear.sh;
  return {
    title: 'rcSheets.g.shear',
    steps: [
      { label: 'rcSheets.s.vu', formula: `Q; N = ${f(s.nd)} kN; φn = ${f(s.phiN, 2)}`, value: `${f(s.vd)} kN${e.shear.combo ? ` (${e.shear.combo})` : ''}` },
      { label: 'rcSheets.nbr6118.v.vrd2', formula: '0.3·φn·Rb·b·h0 (8.1.3)', value: `${f(e.strip.sh.qMax)} kN`, ok: e.ok.strip },
      { label: 'rcSheets.tcvn5574.s.qb', formula: '0.5·φn·Rbt·b·h0', value: `${f(s.qb)} kN` },
      { label: 'rcSheets.s.avMin', formula: 'qsw ≥ 0.25·Rbt·b', value: `${f(s.swMin)} cm²/m` },
      { label: 'rcSheets.s.avReq', formula: 'Q = min C (1.5·Rbt·b·h0²/C + 0.75·qsw·C)', value: `${f(s.swReq)} cm²/m` },
      { label: 'rcSheets.is456.s.spacing', formula: s.vd > s.qb ? 'min(0.5·h0; 300 mm; Rbt·b·h0²/Q)' : 'min(0.75·h0; 500 mm)', value: `${f(e.sMax * 100, 1)} cm`, ok: e.ok.spacing },
      { label: 'rcSheets.s.stirrups', formula: stirrupsLabel(a.stirrups), value: '' },
      { label: 'rcSheets.s.verifyShear', formula: 'min C (Qb + Qsw), h0 ≤ C ≤ 3·h0', value: `${f(e.vr)} ≥ Q = ${f(s.vd)} kN`, ok: e.ok.shear },
    ],
  };
}

function torsionSteps(d: BeamDemand, c: BeamContext, t: TcvnMat, e: Evaluation, a: BeamAdopted, f: Fmt): StepGroup {
  const tor = e.torsion;
  const none: Step = d.tu.value <= 1e-6 ? { label: 'rcSheets.nbr6118.s.noTorsion', value: '' }
    : c.torsion === 'compatibility' ? { label: 'rcSheets.nbr6118.v.torsionCompat', value: `T = ${f(d.tu.value)} kN·m` }
    : { label: 'rcSheets.tcvn5574.v.torsionSmall', formula: '0.25·Rbt·b²·(3·h − b)/6', value: `T = ${f(d.tu.value)} ≤ ${f(NEGLECTED * crackingTorque(t, d.b, d.h))} kN·m`, ok: true };
  if (!tor) return { title: 'rcSheets.g.torsion', steps: [none] };
  const { k, r } = tor;
  return {
    title: 'rcSheets.g.torsion',
    steps: [
      { label: 'rcSheets.s.tu', formula: 'T · Q', value: `${f(k.td)} kN·m · ${f(k.sh.vd)} kN${k.combo ? ` (${k.combo})` : ''}` },
      { label: 'rcSheets.tcvn5574.s.torsionStrip', formula: 'T/(0.1·Rb·b²·h) + Q/(0.3·Rb·b·h0) ≤ 1', value: `T0 = ${f(stripTorque(t, d.b, d.h))} kN·m · ${f(r.strip, 3)}`, ok: r.strip <= 1 + 1e-6 },
      { label: 'rcSheets.tcvn5574.s.torsionT0', formula: 'Z2·(δ·qsw·Z1 + 0.5·Rs·As,1); δ = Z1/(2·Z2 + Z1); 0.5 ≤ qsw·Z1/(Rs·As,1) ≤ 1.5', value: `${f(r.t0)} kN·m` },
      { label: 'rcSheets.tcvn5574.v.torsionShear', formula: 'T/T0 + Q/Q0 ≤ 1', value: f(r.shear, 3), ok: r.shear <= 1 + 1e-6 },
      { label: 'rcSheets.tcvn5574.v.torsionMoment', formula: '(T/T0)² + (M/M0)² ≤ 1', value: f(r.moment, 3), ok: r.moment <= 1 + 2e-6 },
      { label: 'rcSheets.s.stirrups', formula: `${stirrupsLabel(a.stirrups)} · ${sidesLabel(a.torsionLong, f)}`, value: '' },
    ],
  };
}
