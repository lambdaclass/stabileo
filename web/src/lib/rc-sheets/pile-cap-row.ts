import { sectionSteps } from './footing-punching-row';
import { planMoment, planPair, planSymbol } from '../axes/plan-names';
import type { Fmt } from './format';
import { CRITERION, critOf, withCriterion } from './criteria';
import { foundingOf, pedestalOf, pedestalSectionOf, proposeDowels, rowDowels, spacingClause, type FootingRowCode } from './footing-design';
import { proposeCombinedDowels } from './footing-combined';
import { anchorageText, meshText } from './footing-mesh';
import { edgeSteps } from './footing-steps';
import { ceilTo } from './footing-mechanics';
import { ROUNDING } from './pile-cap-shear';
import { strapDefault } from './footing-strap';
import { strapPullChecks } from './footing-needs';
import { analyseCap, CAP_SECONDARY, capBalance, capTops, pullHolds, capColumns, capCover, capHolds, capMeshes, capPlan, CAP_MAX_H, CAP_STEP_H, pileBars, pileCageFits, pilePatterns, PILE_COUNTS, PILE_EMBED, PILE_PHI, upCap, strapForce, type CapAnalysis } from './pile-cap';
import { check, governingOf, ratioOf, type CheckLine, type RowStatus, type Step, type StepGroup } from './types';
import type { CapPiles, FootingAdopted, FootingContext, FootingDemand, FootingEdgeResult, FootingRow, StrapResult } from './footing-types';

type CapAdopted = FootingAdopted & { piles: CapPiles };

/** The cap the model holds, as a plan its bars are proposed on: its own size and piles. */
function modelledCap(d: FootingDemand): (Pick<CapAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey'> & { piles: Array<[number, number]> }) | undefined {
  const m = d.footing;
  return m?.piles && m.B > 0 && m.L > 0 && m.h > 0 ? { B: m.B, L: m.L, h: m.h, ex: m.ex, ey: m.ey, piles: m.piles.at } : undefined;
}

/** Whether every pile and the group carry their service loads, none pulled past what it may take. */
const pilesHold = ({ result: k }: CapAnalysis): boolean =>
  Math.max(...k.piles.map((p) => p.service)) <= k.capacity + 1e-6 && Math.max(k.tension.service, k.tension.factored) <= k.tension.capacity + 1e-6 && k.group.service <= k.group.capacity + 1e-6;

/**
 * A pile cap for its column, its pier or the two columns of a combined cap: of the fewest piles
 * that hold and the next count, in every pattern that suits the footprint (`pilePatterns`), the
 * one of least concrete in cap and piles. The piles stand at the criterion's spacing, kept off the
 * property lines, with service loads on a rigid cap within each pile's allowable load and the
 * group's (§13.4.1.1; GA §8.3, §8.5); the cap as thick as shear and punching with the pile
 * reactions of §13.4.6.7, or the struts and nodes of a deep cap (ch. 23), ask; the piles' own bars
 * for the largest factored load. A cap the model holds keeps its piles and never goes under its size,
 * and gains thickness or piles where it does not hold. Null without piles or service loads.
 */
export function proposeCap(d: FootingDemand, c: FootingContext, code: FootingRowCode): { adopted: CapAdopted; reached: boolean } | null {
  const spec = d.piles, cols = capColumns(d);
  if (!spec || spec.invalid || !d.column || cols.some((k) => !k.demand.service)) return null;
  const cr = critOf(c), s = cr.footingPileSpacing * spec.diameter;
  const held = d.edge?.anchor ?? [0, 0];
  const span = (k: 'x' | 'y') => { const lo = Math.min(...cols.map((q) => q[k] - (k === 'x' ? q.b : q.h) / 2)), hi = Math.max(...cols.map((q) => q[k] + (k === 'x' ? q.b : q.h) / 2)); return Math.max(hi - lo, s); };
  const shaped = cols.length > 1 || !!d.pier;
  const along = shaped ? (span('x') >= span('y') ? 'x' : 'y') : held[0] && !held[1] ? 'y' : 'x';
  const aspect = shaped ? Math.max(span('x'), span('y')) / Math.min(span('x'), span('y')) : 1;
  const dowels = d.carried ? proposeCombinedDowels(d, c) : ((dw) => (dw ? { dowels: dw } : {}))(proposeDowels(d, c));
  const own = c.sizing === 'full' ? undefined : modelledCap(d);
  const minH = Math.max(upCap(0.3 + capCover(c.cover) + 0.04), own && c.sizing === 'minimum' ? own.h : 0);
  const volume = (a: CapAdopted) => a.B * a.L * a.h + a.piles.at.length * Math.PI * a.piles.diameter ** 2 / 4 * a.piles.length;
  let last: CapAdopted | null = null, best: CapAdopted | null = null, holding = 0;
  const barred = (plan: Pick<CapAdopted, 'B' | 'L' | 'ex' | 'ey'> & { piles: Array<[number, number]> }, h: number): CapAdopted => {
    const bars0 = pileBars(spec.diameter, 0, c);
    const base: CapAdopted = { B: plan.B, L: plan.L, h, ex: plan.ex, ey: plan.ey, x: { dia: 12, spacing: 0.2 }, y: { dia: 12, spacing: 0.2 }, ...dowels,
      piles: { diameter: spec.diameter, length: spec.length, at: plan.piles, bars: { count: bars0.count, dia: bars0.dia }, hoop: bars0.hoop } };
    const probe = analyseCap(d, c, base, code);
    const pb = pileBars(spec.diameter, probe.result.section.pu, c, probe.result.tension.factored);
    const meshed: CapAdopted = { ...base, ...capMeshes(d, c, base, code), piles: { ...base.piles, bars: { count: pb.count, dia: pb.dia }, hoop: pb.hoop } };
    const tops = capTops(d, c, meshed, code);
    return tops ? { ...meshed, tops } : meshed;
  };
  if (own && c.sizing === 'reinforce') { const a = barred(own, own.h); return { adopted: a, reached: capHolds(analyseCap(d, c, a, code)) }; }
  if (own) {
    for (let h = minH; h <= CAP_MAX_H + 1e-9; h = Math.round((h + CAP_STEP_H) * 1000) / 1000) {
      const a = barred(own, h), r = analyseCap(d, c, a, code);
      if (capHolds(r)) return { adopted: a, reached: true };
      last ??= a;
      if (!pilesHold(r)) break;
    }
  }
  for (const n of PILE_COUNTS.filter((k) => k >= Math.max(cr.footingPileMinCount, cols.length, own?.piles.length ?? 0))) {
    let holds = false;
    for (const pattern of pilePatterns(n, s, along, aspect)) {
      let past = 0, plan = capPlan(cols, pattern, spec, cr.footingPileLineClear, 0, own);
      for (let h = minH; h <= CAP_MAX_H + 1e-9; h = Math.round((h + CAP_STEP_H) * 1000) / 1000) {
        const a = barred(plan, h);
        if (plan.fits || !last) last = a;
        if (!plan.fits) break;
        const r = analyseCap(d, c, a, code), k = r.result;
        if (!pilesHold(r)) break;
        if (capHolds(r)) { holds = true; if (!best || volume(a) < volume(best) - 1e-9) best = a; break; }
        const short = Math.max(...[r.x, r.y].map((k) => (k.anchorage.ok ? 0 : k.anchorage.ld - k.anchorage.available)));
        if (capHolds(r, false) && k.section.pu <= k.section.phiPn + 1e-6 && pileCageFits(k.section.cage) && short > 0 && Number.isFinite(short) && past < CAP_MAX_H) {
          past = ceilTo(Math.max(spec.diameter / 2, 0.15, past) + short);
          const wider = capPlan(cols, pattern, spec, cr.footingPileLineClear, past, own);
          if (wider.B > plan.B + 1e-9 || wider.L > plan.L + 1e-9) { plan = wider; h = Math.round((h - CAP_STEP_H) * 1000) / 1000; }
        }
      }
    }
    if (holds && ++holding >= 2) break;
  }
  if (best) return { adopted: best, reached: true };
  return last ? { adopted: last, reached: false } : null;
}

function capEdge(d: FootingDemand, r: CapAnalysis, a: CapAdopted): FootingEdgeResult | undefined {
  if (!d.edge) return undefined;
  const bal = capBalance(d), first = r.cols[0]!, n = a.piles.at.length;
  const gx = a.piles.at.reduce((t, p) => t + p[0], 0) / n, gy = a.piles.at.reduce((t, p) => t + p[1], 0) / n;
  const straps: StrapResult[] = bal.filter((b) => b.kind === 'strap').map((b) => {
    const p = d.edge!.partners.find((x) => x.axis === b.axis)!, e = Math.abs(b.axis === 'x' ? first.x - gx : first.y - gy), arm = Math.max(0.1, p.L - e);
    const sec = a.straps?.[b.axis] ?? p.beam ?? strapDefault(d, a, b.axis), P1 = d.service?.N ?? 0, Vs = r.straps[b.axis] ?? 0;
    let M = 0, combo: string | null = null;
    for (const q of d.combos) { const m = Math.abs(strapForce(q, first, [gx, gy], b, r.lever)) * arm; if (m > M) { M = m; combo = q.combo; } }
    return { axis: b.axis, partner: p.name, partnerKey: p.key, L: p.L, e, b: sec.b, h: sec.h, M, V: M / arm, factor: P1 > 0 ? (P1 + Vs) / P1 : 1, relief: Vs, combo, R1: P1 + Vs, P1, pull: Math.max(0, Vs), ...(p.permanent !== undefined ? { partnerPermanent: p.permanent } : {}), ...(p.beam ? { group: p.beam.group } : {}) };
  });
  return { position: d.edge.anchor[0] && d.edge.anchor[1] ? 'corner' : 'edge', balance: d.edge.balance, anchor: d.edge.anchor, source: d.edge.source, straps, ties: [], columnMoment: 0, unpartnered: [] };
}

function verifications(r: CapAnalysis, a: CapAdopted, c: FootingContext, code: FootingRowCode, fmt: Fmt): CheckLine[] {
  const k = r.result, cr = critOf(c), out: CheckLine[] = [];
  const kn = (v: number) => `${fmt(v, 1)} kN`, mpa = (v: number) => `${fmt(v, 3)} MPa`, cm = (v: number) => `${fmt(v * 100, 1)} cm`, cm2 = (v: number) => `${fmt(v, 2)} cm²`;
  const n = k.piles.length, maxS = Math.max(...k.piles.map((p) => p.service)), minS = Math.min(...k.piles.map((p) => p.service));
  out.push(check(k.source === 'strata' ? 'rcSheets.v.pileStrata' : k.source === 'layers' ? 'rcSheets.v.pileLayers' : 'rcSheets.v.pilePresumed', k.beyond === undefined, { demand: `Ø${fmt(k.diameter * 100, 0)} · L = ${fmt(k.length, 1)} m (−${fmt(k.head, 2)} … −${fmt(k.head + k.length, 2)} m) · Qadm = ${kn(k.capacity)}`, ...(k.beyond !== undefined ? { capacity: `≤ −${fmt(k.beyond, 2)} m` } : {}) }));
  out.push(check('rcSheets.v.pileLoad', maxS <= k.capacity + 1e-6, { clause: '§13.4.1.1', demand: kn(maxS), capacity: kn(k.capacity), ratio: ratioOf(maxS, k.capacity) }));
  const pull = k.tension;
  out.push(pull.service > 1e-6 || pull.factored > 1e-6
    ? check('rcSheets.v.pileTension', pullHolds(pull), { clause: withCriterion('§13.4.1.1, §22.4.3'), demand: `T = ${kn(pull.service)} · Tu = ${kn(pull.factored)}`, capacity: `${fmt(pull.share * 100, 0)} %·Qf = ${kn(pull.capacity)} · φAs·fy = ${kn(pull.phiTn)}`, ratio: Math.max(ratioOf(Math.max(pull.service, pull.factored), pull.capacity), ratioOf(pull.factored, pull.phiTn)) })
    : check('rcSheets.v.pileUplift', true, { clause: '§13.4.1.1', demand: `${kn(minS)} · ${kn(r.leastFactored)}`, capacity: '≥ 0 kN' }));
  if (pull.factored > 1e-6) out.push(check('rcSheets.u.pileBarAnchor', false, { clause: '§13.4.1.1, §22.4.3', demand: `Tu = ${kn(pull.factored)}`, capacity: '—' }));
  if (r.unheld > r.noise) out.push(check('rcSheets.v.pileLine', false, { clause: CRITERION, demand: `${fmt(r.unheld, 1)} kN·m`, capacity: '0 kN·m' }));
  if (r.lineClear) out.push(check('rcSheets.v.pileLineClear', r.lineClear.least >= r.lineClear.keep - 1e-9, { clause: CRITERION, demand: cm(r.lineClear.least), capacity: `≥ ${cm(r.lineClear.keep)}` }));
  if (r.tieAsked) out.push(check('rcSheets.v.capTieOnPiles', true, { clause: CRITERION }));
  out.push(check('rcSheets.v.pileGroup', k.group.service <= k.group.capacity + 1e-6, { clause: CRITERION, demand: kn(k.group.service), capacity: `${fmt(k.efficiency, 2)}·${n}·${kn(k.capacity)} = ${kn(k.group.capacity)}`, ratio: ratioOf(k.group.service, k.group.capacity) }));
  const gap = n > 1 ? Math.min(...a.piles.at.flatMap((p, i) => a.piles.at.slice(i + 1).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))) : Infinity;
  out.push(check('rcSheets.v.pileSpacing', n >= cr.footingPileMinCount && gap >= cr.footingPileSpacing * k.diameter - ROUNDING, { clause: CRITERION, demand: `${n} · ${Number.isFinite(gap) ? cm(gap) : '—'}`, capacity: `≥ ${cr.footingPileMinCount} · ${fmt(cr.footingPileSpacing, 2)}·Ø = ${cm(cr.footingPileSpacing * k.diameter)}` }));
  out.push(check('rcSheets.v.pileSection', k.section.pu <= k.section.phiPn + 1e-6 && k.section.as >= k.section.asMin - 1e-6 && pileCageFits(k.section.cage), { clause: withCriterion('§22.4.2.1, §13.4.3.2, §25.2.3'), demand: `${kn(k.section.pu)} · ${cm2(k.section.asMin)} · s ≥ ${cm(k.section.cage.least)}`, capacity: `${kn(k.section.phiPn)} · ${a.piles.bars.count} Ø${a.piles.bars.dia} (${cm2(k.section.as)}) · s = ${Number.isFinite(k.section.cage.clear) ? cm(k.section.cage.clear) : '—'}`, ratio: ratioOf(k.section.pu, k.section.phiPn) }));
  for (const p of k.punching) out.push(check(p.at.startsWith('P') && !r.cols.some((x) => x.demand.name === p.at) ? 'rcSheets.v.pilePunching' : 'rcSheets.v.footPunching', p.vu <= p.phiVc + 1e-6, { clause: `§13.4.6.7, §22.6, ${k.size.clause} · ${p.at}`, demand: mpa(p.vu), capacity: mpa(p.phiVc), ratio: ratioOf(p.vu, p.phiVc) }));
  for (const s of k.shear) out.push(check(`rcSheets.v.footShear${s.dir.toUpperCase()}`, s.vu <= s.phiVc + 1e-6, { clause: `§13.4.6.5, ${k.size.oneWay}`, demand: kn(s.vu), capacity: kn(s.phiVc), ratio: ratioOf(s.vu, s.phiVc) }));
  if (k.stm) {
    const t = k.stm;
    out.push(check('rcSheets.v.capStmAngle', t.theta >= 25 - 1e-9, { clause: '§23.2.7', demand: `θ = ${fmt(t.theta, 1)}°`, capacity: '≥ 25°' }));
    out.push(check('rcSheets.v.capStmNodeColumn', t.node.column <= t.node.columnCap + 1e-6, { clause: '§23.9.1', demand: kn(t.node.column), capacity: kn(t.node.columnCap), ratio: ratioOf(t.node.column, t.node.columnCap) }));
    out.push(check('rcSheets.v.capStmNodePile', t.node.pile <= t.node.pileCap + 1e-6, { clause: '§23.4.3, §23.9.1', demand: kn(t.node.pile), capacity: kn(t.node.pileCap), ratio: ratioOf(t.node.pile, t.node.pileCap) }));
    const s = t.strut;
    out.push(check('rcSheets.v.capStmStrut', s.stress <= s.capacity + 1e-6, { clause: '§13.4.6.6, §23.4.3', demand: `${mpa(s.stress)} · θ = ${fmt(s.theta, 1)}°`, capacity: `φ·${fmt(0.85, 2)}·βc·βs·f'c = ${mpa(s.capacity)} (βc = ${fmt(s.betaC, 2)} · βs = ${fmt(s.betaS, 2)})`, ratio: ratioOf(s.stress, s.capacity) }));
  }
  for (const x of [r.x, r.y]) {
    const X = x.dir.toUpperCase(), m = x.dir === 'x' ? a.x : a.y;
    const tie = k.stm ? (x.dir === 'x' ? k.stm.asx : k.stm.asy) : 0;
    const held = k.stm ? k.stm.tie[x.dir] : 0;
    out.push(check(k.stm ? `rcSheets.v.capStmTie${X}` : `rcSheets.v.footFlexure${X}`, k.stm ? held >= tie - 1e-6 : x.mu <= x.phiMn + 1e-6, k.stm ? { clause: k.stm.banded[x.dir] ? withCriterion('§23.7, §23.8') : '§23.7', demand: cm2(tie), capacity: cm2(held), ratio: ratioOf(tie, held) } : { clause: '§13.2.7.1', demand: `${fmt(x.mu, 1)} kN·m`, capacity: `${fmt(x.phiMn, 1)} kN·m`, ratio: ratioOf(x.mu, x.phiMn) }));
    const bp = k.stm?.pitch[x.dir];
    if (bp) out.push(check(`rcSheets.v.capBandSpacing${X}`, bp.at >= bp.least - 1e-9, { clause: '§25.2.1', demand: cm(bp.at), capacity: `≥ ${cm(bp.least)}` }));
    const between = k.stm?.mesh[x.dir] ?? null;
    if (between !== null && tie > 1e-9) out.push(check(`rcSheets.v.capSecondary${X}`, between >= CAP_SECONDARY * tie - 1e-6, { clause: CRITERION, demand: `${fmt(CAP_SECONDARY, 2)} · ${cm2(tie)} = ${cm2(CAP_SECONDARY * tie)}`, capacity: cm2(between), ratio: ratioOf(CAP_SECONDARY * tie, between) }));
    out.push(check(`rcSheets.v.footAnchor${X}`, x.anchorage.ok, { clause: k.stm ? `§23.8.3, ${code.anchorage?.clause.hooked ?? ''}` : `§13.2.8, ${code.anchorage?.clause.hooked ?? ''}`, ...anchorageText(x.anchorage, 'ldh', fmt) }));
    out.push(check(`rcSheets.v.footMin${X}`, x.asProvided >= x.asMin - 1e-6, { clause: '§8.6.1.1', demand: cm2(x.asMin), capacity: cm2(x.asProvided) }));
    out.push(check(`rcSheets.v.footSpacing${X}`, m.spacing <= Math.min(0.45, cr.footingMaxSpacing) + 1e-9, { clause: spacingClause(cr.footingMaxSpacing, a.h), demand: cm(m.spacing), capacity: `≤ ${cm(Math.min(0.45, cr.footingMaxSpacing))}` }));
    if (x.top.m > r.noise) out.push(check(`rcSheets.v.capTop${X}`, x.top.phiMn >= x.top.m - 1e-6, { clause: '§13.2.7.1', demand: `${fmt(x.top.m, 1)} kN·m`, capacity: a.tops?.[x.dir] ? `${meshText(a.tops[x.dir]!)} · φMn = ${fmt(x.top.phiMn, 1)} kN·m` : '—', ratio: ratioOf(x.top.m, x.top.phiMn) }));
  }
  const dMin = Math.min(r.layers.dx, r.layers.dy);
  out.push(check('rcSheets.v.footMinD', dMin >= 0.3 - 1e-9, { clause: '§13.4.6.2', demand: cm(dMin), capacity: '≥ 30,0 cm' }));
  const named = r.bearing.length > 1;
  for (const b of r.bearing) {
    const dw = b.dowels, at = named ? ` · ${b.at}` : '';
    out.push(check('rcSheets.v.footBearingStrength', b.pu <= b.phiBn + 1e-6 || (!!dw && dw.area >= dw.required - 1e-6), { clause: `§22.8${at}`, demand: kn(b.pu), capacity: kn(b.phiBn), ratio: ratioOf(b.pu, b.phiBn) }));
    if (dw) {
      out.push(check('rcSheets.v.footDowelArea', dw.area >= dw.required - 1e-6, { clause: `§16.3.4.1${at}`, demand: cm2(dw.required), capacity: `${dw.count} Ø${dw.dia} (${cm2(dw.area)})` }));
      const need = Math.max(dw.ldc, dw.ldh);
      out.push(check('rcSheets.v.footDowelAnchor', need <= dw.available + 1e-9, { clause: `${code.anchorage?.clause.compression ?? ''}${at}`, demand: `ldc ${cm(need)}`, capacity: cm(dw.available) }));
    } else out.push(check('rcSheets.v.footDowelArea', false, { clause: `§16.3.4.1${at}` }));
  }
  if (r.pulled.length) out.push(check('rcSheets.u.capPileUplift', false, { demand: r.pulled.map((i) => `P${i + 1}`).join(', ') }));
  if (k.tie) out.push(check('rcSheets.u.capTie', false, { clause: withCriterion('§18.13.3'), demand: `T = ${kn(k.tie.force)}`, capacity: '—' }));
  return out;
}

function steps(r: CapAnalysis, a: CapAdopted, fmt: Fmt, reached: boolean | null, edge?: FootingEdgeResult): StepGroup[] {
  const k = r.result, cm = (v: number) => fmt(v * 100, 0);
  const size: Step[] = [
    { label: 'rcSheets.s.pileSpec', formula: 'Ø · L · Qadm · E', value: `${cm(k.diameter)} cm · ${fmt(k.length, 1)} m · ${fmt(k.capacity, 0)} kN · ${fmt(k.efficiency, 2)}` },
    { label: 'rcSheets.s.pileLoads', formula: 'Pi = ΣN/n ± Σ(N·e + w)·xi/Σx²', value: `${k.piles.length} × ${fmt(Math.min(...k.piles.map((p) => p.service)), 0)}…${fmt(Math.max(...k.piles.map((p) => p.service)), 0)} kN` },
    { label: 'rcSheets.s.footSize', formula: 'B × L × h', value: `${cm(a.B)} × ${cm(a.L)} × ${cm(a.h)} cm`, ...(reached !== null ? { ok: reached } : {}) },
    { label: 'rcSheets.s.footGroupMesh', formula: planPair(' · '), value: `${meshText(a.x)} · ${meshText(a.y)}` },
    { label: 'rcSheets.s.pileBars', formula: `Pu ≤ ${fmt(PILE_PHI, 2)}·${fmt(0.8, 2)}·Po`, value: `${a.piles.bars.count} Ø${a.piles.bars.dia} · eØ${a.piles.hoop.dia} c/${cm(a.piles.hoop.spacing)} · ${fmt(k.section.pu, 0)} ≤ ${fmt(k.section.phiPn, 0)} kN` },
  ];
  const shear: Step[] = [
    { label: 'rcSheets.s.capSize', formula: k.size.factor < 1 ? `λs = √(2/(1 + ${fmt(0.004, 3)}·d)) (${k.size.clause})` : k.size.clause, value: `${k.size.gap === null ? '' : `s = ${fmt(k.size.gap / k.diameter, 2)}·Ø · `}λs = ${fmt(k.size.factor, 2)}` },
    ...k.punching.flatMap((p): Step[] => [{ label: 'rcSheets.s.footPunchVc', formula: `${p.at} (§13.4.6.7)`, value: `${fmt(p.vu, 3)} ≤ ${fmt(p.phiVc, 3)} MPa`, ok: p.vu <= p.phiVc + 1e-6 }, ...sectionSteps(p.sections ?? [], fmt, p.at)]),
    ...k.shear.map((s) => ({ label: `rcSheets.s.footVu${s.dir.toUpperCase()}`, formula: `d · ${fmt(s.at, 2)} m`, value: `${fmt(s.vu, 1)} ≤ ${fmt(s.phiVc, 1)} kN`, ok: s.vu <= s.phiVc + 1e-6 })),
    ...(k.stm ? [{ label: 'rcSheets.s.capStm', formula: 'T = Σ Ri·xi/z · θ', value: `z = ${cm(k.stm.z)} cm · θ = ${fmt(k.stm.theta, 1)}° · ${planSymbol('T', 'x')} ${fmt(k.stm.tx, 0)} · ${planSymbol('T', 'y')} ${fmt(k.stm.ty, 0)} kN`, ok: k.stm.theta >= 25 - 1e-9 }, { label: 'rcSheets.v.capStmStrut', formula: `R/(A·sin²θ) ≤ φ·${fmt(0.85, 2)}·βc·βs·f'c`, value: `${fmt(k.stm.strut.stress, 2)} ≤ ${fmt(k.stm.strut.capacity, 2)} MPa`, ok: k.stm.strut.stress <= k.stm.strut.capacity + 1e-6 }] : []),
  ];
  return [
    { title: 'rcSheets.g.pileCap', steps: size },
    { title: 'rcSheets.g.footShear', steps: shear },
    ...(edge ? [{ title: 'rcSheets.g.footEdge', steps: edgeSteps(edge, fmt) }] : []),
  ];
}

/** A pile cap's row: the cap and its piles proposed, or as adopted on these same piles, read by `analyseCap`. */
export function capRow(d: FootingDemand, c: FootingContext, adopted: FootingAdopted | undefined, fmt: Fmt, code: FootingRowCode): FootingRow | null {
  if (d.piles?.invalid) return null;
  const own = adopted?.piles && d.piles && Math.abs(adopted.piles.diameter - d.piles.diameter) < 1e-9 && Math.abs(adopted.piles.length - d.piles.length) < 1e-9 ? adopted : undefined;
  const prop = own ? null : proposeCap(d, c, code);
  const a = (own ?? prop?.adopted) as CapAdopted | undefined;
  if (!a) return null;
  const r = analyseCap(d, c, a, code);
  const edge = capEdge(d, r, a);
  const v = [...verifications(r, a, c, code, fmt), ...strapPullChecks(edge?.straps ?? [], fmt)];
  const status: RowStatus = v.every((l) => l.ok) ? 'ok' : 'fail';
  const k = r.result;
  const ratios = [...k.punching.map((p) => ratioOf(p.vu, p.phiVc)), ...k.shear.map((s) => ratioOf(s.vu, s.phiVc)), ratioOf(Math.max(...k.piles.map((p) => p.service)), k.capacity), ratioOf(k.section.pu, k.section.phiPn), ...(k.stm ? [ratioOf(k.stm.strut.stress, k.stm.strut.capacity)] : []), ratioOf(r.x.mu, r.x.phiMn), ratioOf(r.y.mu, r.y.phiMn)];
  const cover = capCover(c.cover);
  return {
    family: 'footing', key: d.key, name: d.carried ? `${d.name} + ${d.carried.name}` : d.name, level: d.level, demand: d,
    B: a.B, L: a.L, h: a.h, ex: a.ex, ey: a.ey, cover, proposed: prop?.adopted ?? a, adopted: a, isAdopted: !!own,
    sizing: { mode: c.sizing, reached: prop?.reached ?? !!adopted, from: d.footing?.piles && c.sizing !== 'full' ? 'model' : 'loads' },
    bearing: null, layers: r.layers, x: r.x, y: r.y,
    punching: r.columnPunching, dowels: rowDowels(r.dowels), ...(r.bearing.length > 1 ? { secondDowels: rowDowels(r.bearing[1]!.dowels) } : {}),
    utilization: governingOf(ratios), verifications: v,
    combos: { headers: ['N', planSymbol('M', 'x'), planSymbol('M', 'y'), 'R max'], rows: r.byCombo.map((q) => { const act = d.combos.find((x) => x.combo === q.combo)!; const R = Math.max(...q.R); return { combo: q.combo, values: [fmt(act.N, 1), fmt(planMoment('x', act.Mx), 1), fmt(planMoment('y', act.My), 1), fmt(R, 0)], ratio: ratioOf(R, k.section.phiPn), ok: R <= k.section.phiPn + 1e-6 && (Math.min(...q.R) >= 0 || pullHolds(k.tension)) }; }) },
    status, generous: false, steps: steps(r, a, fmt, prop ? prop.reached : null, edge),
    founding: foundingOf(d, a.h), pedestal: pedestalOf(d, a.h), pedestalSection: pedestalSectionOf(d, a.h, c), cap: k, ...(edge ? { edge } : {}),
  };
}

export { PILE_EMBED };
