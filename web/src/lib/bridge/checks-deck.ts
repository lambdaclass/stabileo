/**
 * The checks of a post-tensioned deck, CIRSOC 802-2019, along each design line (the box, or each
 * strip of a slab), from the analysis with the tendons in it:
 *
 *   stresses at transfer      5.9.4.1 (prestress and self-weight; f'ci = 0.8 f'c at stressing)
 *   service compression       5.9.4.2.1, Service I
 *   service tension           5.9.4.2.2, Service III, at the fibre each region precompresses
 *   flexure                   5.7.3.1.1 with bonded tendons, positive and over the piers, Strength I
 *                             with the secondary moment at γ = 1.0 (M2 = M_PS + P·e)
 *   shear                     5.8.3.4.1 (β = 2, θ = 45°) with the tendons' vertical component
 *
 * Tension positive; kN, kN·m, MPa.
 */
import type { BridgeResults, LineResult, Resp, StationResult } from './analysis';
import { LIVE_LOAD, concreteOf } from './codes';
import { boxProps, rectProps, type SectionProps } from './girders';
import { RatingTracker, deflectionRow, withPedestrians, type CheckKey, type CheckRow, type GirderCheck, type StationCheck } from './checks';
import { deckCentroid, deckDepth, rebarOf, type BridgeSpec } from './spec';
import { tendonArea, tendonForce, tendonHeight } from './tendons';
import { checkLineEC, checkReinforcedLineEC } from './checks-deck-ec';

const ALL = ['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT'] as const;
const sum = (st: StationResult, r: Resp, keys: readonly (typeof ALL[number])[]) => keys.reduce((n, k) => n + (st.dead[k]?.[r] ?? 0), 0);
const env = (st: StationResult, r: Resp) => st.ll[r] ?? { max: 0, min: 0 };
/** A box's webs: at least the least stirrups (5.8.2.5) and no farther apart than 5.8.2.7 lets them be, from the shear stress. vu, vp in kN. */
function stirrupChecks(worst: (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => void, spec: BridgeSpec, fc: number, bv: number, dv: number, av: number, vu: number, vp: number, s: number): void {
  const ds = spec.design;
  worst('minStirrups', ((0.083 * Math.sqrt(fc) * bv * ds.stirrupSpacing) / ds.fy) * 1e6, av * 1e6, s, 'mm²');
  const stress = Math.abs(vu - 0.9 * vp) / 1000 / (0.9 * bv * dv);
  worst('stirrupSpacing', ds.stirrupSpacing * 1000, (stress < 0.125 * fc ? Math.min(0.8 * dv, 0.6) : Math.min(0.4 * dv, 0.3)) * 1000, s, 'mm');
}

/**
 * A value read at a station, or for a station on a support at dv into its span (5.8.3.2), between it and the next station of the same span.
 */
export function shearSection(line: LineResult, i: number, dv: number) {
  const st = line.stations[i]!;
  const j = st.x === 0 ? i + 1 : st.x === 1 ? i - 1 : -1;
  const next = j >= 0 ? line.stations[j] : undefined;
  if (!next || next.span !== st.span) return (f: (s: StationResult) => number) => f(st);
  const u = Math.min(1, dv / Math.max(1e-9, Math.abs(next.s - st.s)));
  return (f: (s: StationResult) => number) => f(st) * (1 - u) + f(next) * u;
}

const beta1 = (fc: number) => Math.max(0.65, Math.min(0.85, 0.85 - (0.05 * (fc - 28)) / 7));

export function checkDeckLines(spec: BridgeSpec, res: BridgeResults): GirderCheck[] {
  if (spec.deck.type === 'girders') return [];
  if (spec.code === 'eurocode') return res.lines.map((line, li) => (spec.tendons.count > 0 ? checkLineEC(spec, line, li) : checkReinforcedLineEC(spec, line, li)));
  return res.lines.map((line, li) => {
    const c = spec.tendons.count > 0 ? checkLine(spec, line, li) : checkReinforcedLine(spec, line, li);
    const dr = deflectionRow(line.deflections, withPedestrians(spec));
    if (dr) c.rows.push(dr);
    return c;
  });
}

/** The tendon force at transfer and after all losses at each station of a line, in each stretch between deck joints. */
export function forcesAlong(spec: BridgeSpec, line: LineResult, share: number, props: SectionProps): { transfer: number[]; final: number[] } {
  const t = spec.tendons, d = spec.deck, yc = deckCentroid(d);
  const L = spec.spans.reduce((n, l) => n + l, 0);
  let mean = 0;
  for (let i = 0; i <= 50; i++) mean += tendonHeight(t.profile, (L * i) / 50) / 51;
  const e = yc - mean;
  const per = (1 / props.a + (e * e) / props.ix) / 1000;
  const eci = concreteOf(spec.code).modulus(0.8 * d.fcDeck);
  const transfer: number[] = [], final: number[] = [];
  let start = 0;
  const st = line.stations;
  for (let i = 1; i <= st.length; i++) {
    const joint = i < st.length && st[i]!.x === 0 && st[i]!.span > 0 && !spec.supports[st[i]!.span]!.continuous;
    if (i === st.length || joint) {
      const ss = st.slice(start, i).map((s) => s.s);
      const unique = ss.filter((x, k) => k === 0 || x !== ss[k - 1]);
      const f = tendonForce(t, unique, per, eci);
      let k = -1;
      for (let j = 0; j < ss.length; j++) {
        if (j === 0 || ss[j] !== ss[j - 1]) k++;
        transfer.push(f.transfer[k]! * share); final.push(f.final[k]! * share);
      }
      start = i;
    }
  }
  return { transfer, final };
}

function checkLine(spec: BridgeSpec, line: LineResult, li: number): GirderCheck {
  const d = spec.deck, t = spec.tendons, box = d.type === 'box';
  const fc = d.fcDeck, fci = 0.8 * fc;
  const g = box ? boxProps({ ...d.box, top: d.width }) : rectProps(line.width, d.slab);
  const share = box ? 1 : line.width / d.width;
  const depth = deckBarDepths(spec);
  const yc = deckCentroid(d), h = deckDepth(d);
  const aps = tendonArea(t) * share;
  const code = LIVE_LOAD[spec.code], f = code.factors.strengthI;
  const P = forcesAlong(spec, line, share, box ? g : rectProps(d.width, d.slab));
  const lim = {
    transferComp: -0.6 * fci, transferTension: 0.63 * Math.sqrt(fci),
    perm: -0.45 * fc, total: -0.6 * fc, deck: -0.6 * fc, tension: 0.5 * Math.sqrt(fc),
  };
  const rows: CheckRow[] = [];
  const worst = (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => {
    const ratio = capacity === 0 ? (demand === 0 ? 0 : Infinity) : demand / capacity;
    const prev = rows.find((r) => r.key === key);
    if (!prev) rows.push({ key, demand, capacity, ratio, s, unit });
    else if (ratio > prev.ratio) Object.assign(prev, { demand, capacity, ratio, s });
  };
  const factor = (dc: number, dw: number, side: 1 | -1) => (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw;
  const fpy = 0.9 * t.fpu, k = 2 * (1.04 - fpy / t.fpu);
  const av = (spec.design.stirrupLegs * Math.PI * (spec.design.stirrupBar / 1000) ** 2) / 4;
  const bv = box ? 2 * d.box.tWeb : line.width;
  const asBottom = spec.design.slabSteelBottom * 1e-4 * (box ? d.box.bottom : line.width), asTop = spec.design.slabSteelTop * 1e-4 * (box ? d.width : line.width);

  /** φMn with the bonded tendons at dp and the mild bars `as` at ds, both from the compressed face (5.7.3.1.1-3/4, 5.7.3.2.2). */
  const strength = (dp: number, b: number, hf: number, bw: number, as: number, ds: number): number => {
    const ap = dp > 0 ? aps : 0;
    if (ap <= 0 && as <= 0) return 0;
    const fy = spec.design.fy, b1 = beta1(fc), kk = ap > 0 ? (k * ap * t.fpu) / dp : 0;
    let c = (ap * t.fpu + as * fy) / (0.85 * fc * b1 * b + kk);
    let a = b1 * c, mn: number;
    const fps = () => (ap > 0 ? t.fpu * (1 - (k * c) / dp) : 0);
    if (a <= hf) mn = ap * fps() * (dp - a / 2) + as * fy * (ds - a / 2);
    else {
      const Cf = 0.85 * fc * (b - bw) * hf;
      c = (ap * t.fpu + as * fy - Cf) / (0.85 * fc * b1 * bw + kk);
      a = b1 * c;
      mn = ap * fps() * (dp - a / 2) + as * fy * (ds - a / 2) - Cf * (a / 2 - hf / 2);
    }
    dp = Math.max(dp, ds);
    const phi = Math.max(0.75, Math.min(1, 0.583 + 0.25 * (dp / Math.max(c, 1e-9) - 1)));
    return phi * mn * 1000;
  };

  const rating = new RatingTracker();
  const stations: StationCheck[] = line.stations.map((st, i) => {
    const yt = tendonHeight(t.profile, st.s), e = yc - yt;
    const tr = { top: sum(st, 'st', ['DC1', 'PS']), bot: sum(st, 'sb', ['DC1', 'PS']) };
    const perm = { top: sum(st, 'st', ALL), bot: sum(st, 'sb', ALL) };
    const total = {
      topMin: perm.top + Math.min(0, env(st, 'st').min), botMin: perm.bot + Math.min(0, env(st, 'sb').min),
      botMax: perm.bot + Math.max(0, env(st, 'sb').max), deckMin: perm.top + Math.min(0, env(st, 'st').min),
    };
    const sIII = code.factors.serviceIII;
    const serviceIII = perm.bot + sIII * Math.max(0, env(st, 'sb').max);
    const topIII = perm.top + sIII * Math.max(0, env(st, 'st').max);
    worst('transferComp', Math.min(tr.top, tr.bot), lim.transferComp, st.s, 'MPa');
    worst('transferTension', Math.max(tr.top, tr.bot, 0), lim.transferTension, st.s, 'MPa');
    worst('servicePerm', Math.min(perm.top, perm.bot), lim.perm, st.s, 'MPa');
    worst('serviceTotal', Math.min(total.topMin, total.botMin), lim.total, st.s, 'MPa');
    worst('serviceTension', Math.max(serviceIII, topIII, 0), lim.tension, st.s, 'MPa');

    const m2 = sum(st, 'm', ['PS', 'PSLT']) + P.final[i]! * e;
    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: factor(dcM, dwM, 1) + m2 + f.ll * Math.max(0, env(st, 'm').max), neg: factor(dcM, dwM, -1) + m2 + f.ll * Math.min(0, env(st, 'm').min) };
    const mrPos = box ? strength(h - yt, d.width, d.box.tTop, bv, asBottom, depth.bottom) : strength(h - yt, line.width, h, line.width, asBottom, depth.bottom);
    const mrNeg = box ? strength(yt, d.box.bottom, d.box.tBottom, bv, asTop, depth.top) : strength(yt, line.width, h, line.width, asTop, depth.top);
    if (mu.pos > 0) worst('flexure', mu.pos, mrPos, st.s, 'kNm');
    rating.add(mrPos - m2, dcM, dwM, Math.max(0, env(st, 'm').max), 'flexure', st.s);
    rating.add(mrNeg + m2, -dcM, -dwM, Math.max(0, -env(st, 'm').min), 'flexure', st.s);
    if (mu.neg < 0) worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');

    const dp = Math.max(h - yt, yt), dv = Math.max(0.9 * dp, 0.72 * h);
    const at = shearSection(line, i, dv);
    const vdc = at((s) => sum(s, 'v', ['DC1', 'DC2', 'DC3'])), vdw = at((s) => sum(s, 'v', ['DW']));
    const llMax = at((s) => env(s, 'v').max), llMin = at((s) => env(s, 'v').min);
    const vu = Math.max(Math.abs(factor(vdc, vdw, 1) + f.ll * llMax), Math.abs(factor(vdc, vdw, -1) + f.ll * llMin));
    const side = st.x === 1 ? -1 : 1;
    const slope = Math.abs(tendonHeight(t.profile, st.s + side * 0.1) - tendonHeight(t.profile, st.s)) / 0.1;
    const vp = (P.final[i]! / 1000) * Math.sin(Math.atan(slope));
    const vc = 0.083 * 2 * Math.sqrt(fc) * bv * dv;
    const vs = box ? (av * spec.design.fy * dv) / spec.design.stirrupSpacing : 0;
    const vr = 0.9 * Math.min(vc + vs + vp, 0.25 * fc * bv * dv + vp) * 1000;
    worst('shear', vu, vr, st.s, 'kN');
    if (box) stirrupChecks(worst, spec, fc, bv, dv, av, vu, vp * 1000, st.s);
    const same = Math.sign(vdc + vdw) || 1;
    rating.add(vr, same * vdc, same * vdw, Math.max(same * llMax, same * llMin), 'shear', st.s);
    return { s: st.s, x: st.s, pe: P.final[i]!, e, transfer: tr, perm, total, serviceIII, mu, mr: { pos: mrPos, neg: mrNeg }, vu, vr };
  });

  const length = (line.stations.at(-1)?.s ?? 0) - (line.stations[0]?.s ?? 0);
  return { code: spec.code, kind: line.kind, prestressed: true, line: li, span: -1, t: line.t, length, losses: null, camber: null, stations, rows, limits: lim, rating: rating.get() };
}

/** The depth of the deck's top and bottom bars from the opposite face, m: the covers and the deck bar of the Rebar step. */
export function deckBarDepths(spec: BridgeSpec): { top: number; bottom: number } {
  const h = deckDepth(spec.deck), r = rebarOf(spec), half = r.deckBar / 2000;
  return { top: h - r.coverTop - half, bottom: h - r.coverBottom - half };
}

/**
 * A reinforced concrete slab or box line: flexure both ways with the stated bars (CIRSOC 802
 * 5.7.3.2, φ = 0.90, the bars at the covers of the Rebar step) and shear with β = 2 (5.8.3.4.1), Strength I.
 */
function checkReinforcedLine(spec: BridgeSpec, line: LineResult, li: number): GirderCheck {
  const d = spec.deck, box = d.type === 'box', ds = spec.design, fc = d.fcDeck;
  const f = LIVE_LOAD[spec.code].factors.strengthI;
  const h = deckDepth(d);
  const bot = (ds.slabSteelBottom * 1e-4) * (box ? d.box.bottom : line.width), top = (ds.slabSteelTop * 1e-4) * (box ? d.width : line.width);
  const depth = deckBarDepths(spec);
  const rc = (As: number, b: number, dd: number) => {
    if (As <= 0) return 0;
    const a = (As * ds.fy) / (0.85 * fc * b);
    return 0.9 * As * ds.fy * (dd - a / 2) * 1000;
  };
  const mrPos = rc(bot, box ? d.width : line.width, depth.bottom), mrNeg = rc(top, box ? d.box.bottom : line.width, depth.top);
  const bv = box ? 2 * d.box.tWeb : line.width, dv = Math.max(0.9 * Math.min(depth.top, depth.bottom), 0.72 * h);
  const av = (ds.stirrupLegs * Math.PI * (ds.stirrupBar / 1000) ** 2) / 4;
  const vr = 0.9 * Math.min(0.083 * 2 * Math.sqrt(fc) * bv * dv + (box ? (av * ds.fy * dv) / ds.stirrupSpacing : 0), 0.25 * fc * bv * dv) * 1000;
  const rows: CheckRow[] = [];
  const worst = (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => {
    const ratio = capacity === 0 ? (demand === 0 ? 0 : Infinity) : demand / capacity;
    const prev = rows.find((r) => r.key === key);
    if (!prev) rows.push({ key, demand, capacity, ratio, s, unit });
    else if (ratio > prev.ratio) Object.assign(prev, { demand, capacity, ratio, s });
  };
  const factor = (dc: number, dw: number, side: 1 | -1) => (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw;
  const rating = new RatingTracker();
  const zero = { top: 0, bot: 0 };
  const stations: StationCheck[] = line.stations.map((st, i) => {
    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: factor(dcM, dwM, 1) + f.ll * Math.max(0, env(st, 'm').max), neg: factor(dcM, dwM, -1) + f.ll * Math.min(0, env(st, 'm').min) };
    if (mu.pos > 0) worst('flexure', mu.pos, mrPos, st.s, 'kNm');
    if (mu.neg < 0) worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');
    rating.add(mrPos, dcM, dwM, Math.max(0, env(st, 'm').max), 'flexure', st.s);
    rating.add(mrNeg, -dcM, -dwM, Math.max(0, -env(st, 'm').min), 'flexure', st.s);
    const at = shearSection(line, i, dv);
    const vdc = at((x) => sum(x, 'v', ['DC1', 'DC2', 'DC3'])), vdw = at((x) => sum(x, 'v', ['DW']));
    const llMax = at((x) => env(x, 'v').max), llMin = at((x) => env(x, 'v').min);
    const vu = Math.max(Math.abs(factor(vdc, vdw, 1) + f.ll * llMax), Math.abs(factor(vdc, vdw, -1) + f.ll * llMin));
    worst('shear', vu, vr, st.s, 'kN');
    if (box) stirrupChecks(worst, spec, fc, bv, dv, av, vu, 0, st.s);
    const same = Math.sign(vdc + vdw) || 1;
    rating.add(vr, same * vdc, same * vdw, Math.max(same * llMax, same * llMin), 'shear', st.s);
    return { s: st.s, x: st.s, pe: 0, e: 0, transfer: zero, perm: zero, total: { topMin: 0, botMin: 0, botMax: 0, deckMin: 0 }, serviceIII: 0, mu, mr: { pos: mrPos, neg: mrNeg }, vu, vr };
  });
  const length = (line.stations.at(-1)?.s ?? 0) - (line.stations[0]?.s ?? 0);
  const lim = { transferComp: 0, transferTension: 0, perm: 0, total: 0, deck: 0, tension: 0 };
  return { code: spec.code, kind: line.kind, prestressed: false, line: li, span: -1, t: line.t, length, losses: null, camber: null, stations, rows, limits: lim, rating: rating.get() };
}
