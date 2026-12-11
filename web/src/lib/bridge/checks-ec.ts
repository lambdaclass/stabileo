/**
 * The checks of a pretensioned girder made composite with its deck, EN 1992-1-1:2004 and
 * EN 1992-2:2005 with the recommended values, at every station, from the analysis's effects (LM1
 * over the influence surfaces, characteristic and frequent) and the strands' stresses:
 *
 *   strand stresses      5.10.2.1 (σp,max ≤ min(0.80·fpk, 0.90·fp0,1k)), 5.10.3(2) (σpm0 ≤
 *                        min(0.75·fpk, 0.85·fp0,1k)), 7.2(5) (characteristic ≤ 0.75·fpk)
 *   losses               relaxation before release (3.3.2(7), 24 h), elastic shortening (5.10.5.2),
 *                        creep, shrinkage and relaxation by (5.46) of 5.10.6 with φ and εcs of
 *                        Annex B (cement class N, released at 1 day, the girder's notional size)
 *   at release           0.6·fck(t) (5.10.2.2(5)); tension against fctm(t) (7.1(2)); the strands
 *                        transferred over lpt1 = 0.8·lpt (8.10.2.2)
 *   service              0.45·fck quasi-permanent (7.2(3)), 0.6·fck characteristic (EN 1992-2
 *                        7.2(102)); Table 7.101N: XD/XS (severe) decompression under the frequent
 *                        combination; XC (moderate) decompression under the quasi-permanent and the
 *                        section uncracked (σ ≤ fctm) under the frequent, so wk 0.2 mm holds
 *   flexure              6.1 by strain compatibility (εcu3 0.0035, λ 0.8, η 1.0, fcd = 0.85·fck/1.5,
 *                        fpd = fp0,1k/1.15 on a horizontal branch), each strand's stress limited
 *                        where it is not yet anchored (8.10.2.3: lpt2 = 1.2·lpt, fbpd = 1.2·fctd)
 *   robustness           EN 1992-2 6.1(109)b and (110): where the characteristic combination puts the
 *                        bottom in tension, Ap·Δσp·zs ≥ Mrep = fctm·W with Δσp = min(0.4·fpk, 500 MPa),
 *                        the strands counting while below 0.6·fpk
 *   negative flexure     the deck's bars over continuous piers (6.1)
 *   shear                6.2.2 (uncracked (6.4) or cracked (6.2a)) and 6.2.3 (variable strut, cotθ
 *                        within 1 and 2.5, αcw from σcp), the strands' inclined component Vtd added
 *                        (6.2.1(1)); first section at d from the bearing (6.2.1(8))
 *   interface            6.2.5 rough surface, c 0.40 and μ 0.7, β 1 (EN 1992-2 6.2.5(105) takes c as
 *                        zero only for fatigue and dynamic verifications)
 *   longitudinal steel   6.2.3(7): MEd/z + ½·VEd·cotθ against the anchored strands; at a simple end
 *                        9.2.1.4(2) with the end bars
 *   stirrups             9.2.2(5) ρw,min = 0.08·√fck/fyk, 9.2.2(6) sl,max = 0.75·d
 *
 * There is no live load deflection limit in EN 1990 A2 for road bridges, and no load rating.
 * Tension positive; kN, kN·m, MPa.
 */
import type { Resp, SpanDeflection, StationResult } from './analysis';
import { LIVE_LOAD } from './codes';
import { EP, creepAt, creepShrinkage, ecm, fctd, fctm, fp01k, nu1, relaxation, transmissionLength } from './ec2';
import { firstMomentAbove, perimeter, soffitBlock } from './girders';
import { prestressStress, strandAt, transferCamber, type Losses } from './prestress';
import { STRAND_AREA, girderEnd, type PrestressSpec } from './spec';
import { compositeProps, type CheckKey, type CheckRow, type CompositeProps, type GirderCheck, type PrecastGirder, type StationCheck, type StirrupNeed } from './checks';

const GC = 1.5, GS = 1.15, ECU = 0.0035;

const sum = (st: StationResult, r: Resp, keys: Array<'DC1' | 'DC2' | 'DC3' | 'DW'>) => keys.reduce((n, k) => n + (st.dead[k][r] ?? 0), 0);
const env = (st: StationResult, r: Resp) => st.ll[r] ?? { max: 0, min: 0 };

/** EC losses of a pretensioned girder over `L`, its self-weight `w` (kN/m), with the quasi-permanent stress at the strands at midspan `sigmaQP` (compression positive, MPa) reading the strands after release. */
export function lossesEC(p: PrestressSpec, g: PrecastGirder['g'], outline: PrecastGirder['outline'], fck: number, fci: number, w: number, L: number, sigmaQP: (fpt: number) => number): Losses & { lpt: number; phi: number; eps: number } {
  const fpk = p.fpu, smax = p.jack * fpk;
  const relax0 = relaxation(smax, fpk, 24);
  const mid = strandAt(p, L, L / 2);
  const e = g.yb - mid.yps, n = EP / ecm(fci), k = 1 / g.a + (e * e) / g.ix, mg = (w * L * L) / 8;
  const before = smax - relax0;
  const el = Math.max(0, (n * (mid.aps * before * k - ((mg / 1000) * e) / g.ix)) / (1 + n * mid.aps * k));
  const fpt = before - el;
  const h0 = ((2 * g.a) / Math.max(1e-9, perimeter(outline))) * 1000;
  const cs = creepShrinkage(fck, p.humidity, h0, 1);
  const ne = EP / ecm(fck);
  const dpr = relaxation(fpt, fpk, 500000);
  const lt = Math.max(0, (cs.eps * EP + 0.8 * dpr + ne * cs.phi * Math.max(0, sigmaQP(fpt))) / (1 + ne * (mid.aps / g.a) * (1 + (g.a / g.ix) * e * e) * (1 + 0.8 * cs.phi)));
  return { fpbt: smax, es: relax0 + el, lt, fpt, fpe: fpt - lt, fpy: fp01k(fpk), lpt: transmissionLength(p.strand, fpt, fci), phi: cs.phi, eps: cs.eps };
}

/** The stress a strand can carry `u` from the girder's end at the ultimate limit state, MPa: the effective prestress built up over lpt2, then bond at fbpd up to fpd (8.10.2.3(4)). */
const anchoredStress = (u: number, fpe: number, fpd: number, lpt2: number, db: number, fbpd: number) =>
  u < lpt2 ? (fpe * Math.max(0, u)) / lpt2 : Math.min(fpd, fpe + ((u - lpt2) * fbpd) / (0.19 * db));

export function checkPrecastGirderEC(spec: PrecastGirder, sts: StationResult[], at: { line: number; span: number; t: number }, defl?: { span: SpanDeflection; pedestrians: boolean }): GirderCheck {
  const p = spec.prestress, g = spec.g, fck = spec.fc, fci = spec.fci, fckD = spec.fcDeck, fy = spec.design.fy;
  const fpk = p.fpu, fpd = fp01k(fpk) / GS, db = p.strand / 1000;
  const s0 = sts[0]!.s, L = sts[sts.length - 1]!.s - s0;
  const w = 25 * g.a;
  const cp = compositeProps(g, spec.width, spec.slab, spec.haunch, ecm(fckD) / ecm(fck));
  const midSt = sts.reduce((a, b) => (Math.abs(b.s - s0 - L / 2) < Math.abs(a.s - s0 - L / 2) ? b : a));
  const midStrands = strandAt(p, L, L / 2), eMid = g.yb - midStrands.yps;
  const sigmaQP = (fpt: number) => {
    const P = midStrands.aps * fpt, onGirder = sum(midSt, 'm', ['DC1', 'DC2']) / 1000, onComposite = sum(midSt, 'm', ['DC3', 'DW']) / 1000;
    return P / g.a + (P * eMid * eMid) / g.ix - (onGirder * eMid) / g.ix - (onComposite * (cp.yb - midStrands.yps)) / cp.ix;
  };
  const ls = lossesEC(p, g, spec.outline, fck, fci, w, L, sigmaQP);
  const lpt1 = 0.8 * ls.lpt, lpt2 = 1.2 * ls.lpt;
  const fbpd = 1.2 * fctd(Math.min(fck, 60));
  const f = LIVE_LOAD.eurocode.factors.strengthI;
  const uls = (dc: number, dw: number, ll: number, side: 1 | -1) => (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw + f.ll * ll;
  const severe = p.corrosion === 'severe';
  const lim = { transferComp: -0.6 * fci, transferTension: fctm(fci), perm: -0.45 * fck, total: -0.6 * fck, deck: -0.6 * fckD, tension: severe ? 0 : fctm(fck) };
  const rows: CheckRow[] = [];
  const worst = (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => {
    const ratio = capacity === 0 ? (demand <= 1e-9 ? 0 : Infinity) : demand / capacity;
    const prev = rows.find((r) => r.key === key);
    if (!prev) rows.push({ key, demand, capacity, ratio, s, unit });
    else if (ratio > prev.ratio) Object.assign(prev, { demand, capacity, ratio, s });
  };
  worst('strandJack', ls.fpbt, Math.min(0.8 * fpk, 0.9 * fp01k(fpk)), s0, 'MPa');
  worst('strandTransfer', ls.fpt, Math.min(0.75 * fpk, 0.85 * fp01k(fpk)), s0, 'MPa');
  const ne = EP / ecm(fck);
  const robust: Array<{ s: number; mrep: number; zs: number; strands: number; need: number }> = [];

  const stations: StationCheck[] = sts.map((st) => {
    const x = st.s - s0, u = Math.min(x, L - x);
    const sx = strandAt(p, L, x, ls.lpt);
    const pt = prestressStress(strandAt(p, L, x, lpt1), g, ls.fpt), pe = prestressStress(sx, g, ls.fpe);
    const tr = { top: pt.top + (st.dead.DC1.st ?? 0), bot: pt.bot + (st.dead.DC1.sb ?? 0) };
    const all = ['DC1', 'DC2', 'DC3', 'DW'] as const;
    const perm = { top: pe.top + sum(st, 'st', [...all]), bot: pe.bot + sum(st, 'sb', [...all]) };
    const deckPerm = sum(st, 'sd', [...all]);
    const total = {
      topMin: perm.top + Math.min(0, env(st, 'st').min), botMin: perm.bot + Math.min(0, env(st, 'sb').min),
      botMax: perm.bot + Math.max(0, env(st, 'sb').max), deckMin: deckPerm + Math.min(0, env(st, 'sd').min),
    };
    const frequent = perm.bot + Math.max(0, env(st, 'sb').freqMax ?? env(st, 'sb').max);
    worst('transferComp', Math.min(tr.top, tr.bot), lim.transferComp, st.s, 'MPa');
    worst('transferTension', Math.max(tr.top, tr.bot, 0), lim.transferTension, st.s, 'MPa');
    worst('servicePerm', Math.min(perm.top, perm.bot), lim.perm, st.s, 'MPa');
    worst('serviceTotal', Math.min(total.topMin, total.botMin), lim.total, st.s, 'MPa');
    worst('deckTotal', total.deckMin, lim.deck, st.s, 'MPa');
    if (severe) worst('decompression', Math.max(frequent, 0), 0, st.s, 'MPa');
    else {
      worst('decompression', Math.max(perm.bot, 0), 0, st.s, 'MPa');
      worst('crackFrequent', Math.max(frequent, 0), lim.tension, st.s, 'MPa');
    }
    const atStrands = cp.yb > 0 ? (Math.max(0, env(st, 'sb').max) * (cp.yb - sx.yps)) / cp.yb : 0;
    const sigmaChar = ls.fpe + ne * Math.max(0, atStrands);
    if (sx.aps > 0) worst('strandService', sigmaChar, 0.75 * fpk, st.s, 'MPa');

    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: uls(dcM, dwM, Math.max(0, env(st, 'm').max), 1), neg: uls(dcM, dwM, Math.min(0, env(st, 'm').min), -1) };
    const flex = flexureEC(spec, cp, x, L, ls.fpe, fpd, lpt2, db, fbpd, ls.lpt);
    if (mu.pos > 0 && u > 1e-6) worst('flexure', mu.pos, flex.mr, st.s, 'kNm');
    if (total.botMax > 0 && sx.bonded > 0) {
      const mrep = fctm(fck) * cp.sbot, zs = 0.9 * (cp.h - sx.yps);
      const active = sigmaChar < 0.6 * fpk ? sx.bonded : 0;
      const need = Math.max(0, mrep / zs - active * Math.min(0.4 * fpk, 500)) / fy;
      robust.push({ s: st.s, mrep, zs, strands: active * Math.min(0.4 * fpk, 500), need });
    }
    let mrNeg: number | null = null;
    if (mu.neg < -1) {
      mrNeg = negativeEC(spec, cp.h);
      worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');
    }
    return { s: st.s, x, pe: pe.force * 1000, e: pe.e, transfer: tr, perm, total, serviceIII: frequent, mu, mr: { pos: flex.mr, neg: mrNeg }, vu: null, vr: null };
  });

  const bar = (Math.PI * 0.016 ** 2) / 4, most = Math.max(0, ...robust.map((r) => r.need));
  const bottomSteel = most > 0 ? Math.ceil(most / bar - 1e-9) * bar : 0;
  for (const r of robust) worst('robustness', r.mrep * 1000, (r.strands + bottomSteel * fy) * r.zs * 1000, r.s, 'kNm');
  const shear = shearEC(spec, cp, sts, L, s0, ls.fpe, fpd, lpt2, db, fbpd, uls);
  const end = girderEnd(spec.design);
  for (const [c, simple, x] of [[shear[0], spec.simpleStart, 0], [shear[shear.length - 1], spec.simpleEnd, L]] as const) {
    if (!c || !simple) continue;
    const uEnd = end.overhang + end.bearing / 2;
    const bonded = (STRAND_AREA[String(p.strand)] ?? 140e-6) * p.rows.reduce((n, r) => n + r.count - (uEnd < r.debondLength ? r.debondCount : 0), 0);
    const capacity = (bonded * anchoredStress(uEnd, ls.fpe, fpd, lpt2, db, fbpd) + end.steel * 1e-4 * (fy / GS)) * 1000;
    worst('longSteel', (c.vu * c.cot) / 2, capacity, s0 + x, 'kN');
  }
  for (const c of shear) {
    const near = stations.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a));
    if (Math.abs(near.x - c.x) < 1e-6) { near.vu = c.vu; near.vr = c.vr; }
    worst('shear', c.vu, c.vr, s0 + c.x, 'kN');
    worst('interfaceShear', c.interface.demand, c.interface.capacity, s0 + c.x, 'kN/m');
    worst('longSteel', c.longitudinal.demand, c.longitudinal.capacity, s0 + c.x, 'kN');
    worst('minStirrups', c.minAv.demand, c.minAv.capacity, s0 + c.x, 'mm²');
    worst('stirrupSpacing', c.spacing.demand, c.spacing.capacity, s0 + c.x, 'mm');
  }

  const cam = transferCamber(p, g, fci, ls.fpt, w, L, ecm(fci));
  const dd = defl?.span.dead;
  return {
    code: 'eurocode', kind: 'girder', prestressed: true, line: at.line, span: at.span, t: at.t, length: L, losses: ls,
    camber: cambersEC(cam, ls, fck, p.humidity, ((2 * g.a) / Math.max(1e-9, perimeter(spec.outline))) * 1000, dd ? { slab: dd.DC2 ?? 0, superimposed: (dd.DC3 ?? 0) + (dd.DW ?? 0) } : null),
    stations, rows, limits: lim, rating: null, stirrups: shear.map((c) => c.need), ...(bottomSteel > 0 ? { bottomSteel } : {}),
  };
}

/** The girder's age when it is erected and the slab cast on it, days; the PCI erection multipliers assume 30 to 60 days. */
const ERECTION_DAYS = 60;

/**
 * Midspan camber, upward positive, m, each part grown by its creep φ(t, t0) of EN 1992-1-1 Annex B:
 * the prestress less its long-term loss with the ageing coefficient 0.8 of (5.46), the loss taken to
 * develop as the creep does; the self-weight from transfer (one day); the slab, cast at erection,
 * and the loads on the finished deck from then on.
 */
function cambersEC(cam: { prestress: number; weight: number }, ls: { lt: number; fpt: number }, fck: number, rh: number, h0: number, later: { slab: number; superimposed: number } | null): { transfer: number; erection: number; final?: number } {
  const phiE = creepAt(fck, rh, h0, 1, ERECTION_DAYS), phiF = creepAt(fck, rh, h0, 1, Infinity), phiLate = creepAt(fck, rh, h0, ERECTION_DAYS, Infinity);
  const lost = ls.fpt > 0 ? ls.lt / ls.fpt : 0;
  const grown = (phi: number, loss: number) => cam.prestress * (1 + phi - loss * (1 + 0.8 * phi)) + cam.weight * (1 + phi);
  return {
    transfer: cam.prestress + cam.weight,
    erection: grown(phiE, phiF > 0 ? (lost * phiE) / phiF : 0),
    ...(later ? { final: grown(phiF, lost) - (later.slab + later.superimposed) * (1 + phiLate) } : {}),
  };
}

/** MRd of the composite section at x by strain compatibility, kN·m, and the strands' anchored stress there, MPa. */
function flexureEC(spec: PrecastGirder, cp: CompositeProps, x: number, L: number, fpe: number, fpd: number, lpt2: number, db: number, fbpd: number, lpt: number): { mr: number; fpx: number } {
  const p = spec.prestress;
  const sx = strandAt(p, L, x, lpt);
  const cap = anchoredStress(Math.min(x, L - x), fpe, fpd, lpt2, db, fbpd);
  if (sx.bonded <= 0 || cap <= 0) return { mr: 0, fpx: 0 };
  const b = spec.width, hf = spec.slab, bt = spec.bt;
  const fcdD = (0.85 * spec.fcDeck) / GC, fcdG = (0.85 * spec.fc) / GC;
  const dp = cp.h - sx.yps;
  const at = (xn: number) => {
    const a = Math.min(cp.h, 0.8 * xn);
    const c1 = fcdD * b * Math.min(a, hf), c2 = a > hf ? fcdG * bt * (a - hf) : 0;
    const eps = fpe / EP + (ECU * (dp - xn)) / xn;
    const t = sx.bonded * Math.max(0, Math.min(EP * eps, fpd, cap));
    return { c1, c2, a, t };
  };
  let lo = 1e-4, hi = cp.h;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2, r = at(mid);
    if (r.c1 + r.c2 > r.t) hi = mid; else lo = mid;
  }
  const r = at((lo + hi) / 2);
  const mr = r.c1 * (dp - Math.min(r.a, hf) / 2) + r.c2 * (dp - hf - (r.a - hf) / 2);
  return { mr: Math.max(0, mr) * 1000, fpx: cap };
}

/** MRd over a continuous pier from the deck's bars, the girder's bottom flange in compression, kN·m. */
function negativeEC(spec: PrecastGirder, h: number): number {
  const as = spec.design.deckSteelNeg * 1e-4 * spec.width, fyd = spec.design.fy / GS, fcd = (0.85 * spec.fc) / GC;
  const block = soffitBlock(spec.outline, (as * fyd) / fcd);
  return block ? as * fyd * (h - 0.07 - block.centroid) * 1000 : 0;
}

interface ShearPointEC {
  x: number; vu: number; vr: number; cot: number;
  interface: { demand: number; capacity: number };
  longitudinal: { demand: number; capacity: number };
  minAv: { demand: number; capacity: number };
  spacing: { demand: number; capacity: number };
  need: StirrupNeed;
}

function shearEC(spec: PrecastGirder, cp: CompositeProps, sts: StationResult[], L: number, s0: number, fpe: number, fpd: number, lpt2: number, db: number, fbpd: number, uls: (dc: number, dw: number, ll: number, side: 1 | -1) => number): ShearPointEC[] {
  const p = spec.prestress, g = spec.g, ds = spec.design, fck = spec.fc, bw = g.bw;
  const fcd = (0.85 * fck) / GC, fyd = ds.fy / GS;
  const av = (ds.stirrupLegs * Math.PI * (ds.stirrupBar / 1000) ** 2) / 4, s = ds.stirrupSpacing;
  const S = firstMomentAbove(spec.outline, g.yb);
  const xs = sts.map((st) => st.s - s0);
  const interp = (fn: (st: StationResult) => number, x: number) => {
    let i = xs.findIndex((_, k) => k < xs.length - 1 && x <= xs[k + 1]!);
    if (i < 0) i = xs.length - 2;
    const u = (x - xs[i]!) / Math.max(1e-9, xs[i + 1]! - xs[i]!);
    return fn(sts[i]!) * (1 - u) + fn(sts[i + 1]!) * u;
  };
  const dAt = (x: number) => cp.h - strandAt(p, L, x).yps;
  const points = [dAt(0), ...xs.filter((x) => x > dAt(0) && x < L - dAt(L)), L - dAt(L)];
  const fcdI = (0.85 * Math.min(spec.fcDeck, fck)) / GC, fctdI = fctd(Math.min(spec.fcDeck, fck)), nuI = nu1(Math.min(spec.fcDeck, fck));
  const out: ShearPointEC[] = [];
  for (const x of points) {
    const u = Math.min(x, L - x);
    const vdc = interp((st) => sum(st, 'v', ['DC1', 'DC2', 'DC3']), x), vdw = interp((st) => sum(st, 'v', ['DW']), x);
    const llMax = interp((st) => env(st, 'v').max, x), llMin = interp((st) => env(st, 'v').min, x);
    const ved = Math.max(Math.abs(uls(vdc, vdw, llMax, 1)), Math.abs(uls(vdc, vdw, llMin, -1))) / 1000;
    const mdc = interp((st) => sum(st, 'm', ['DC1', 'DC2', 'DC3']), x), mdw = interp((st) => sum(st, 'm', ['DW']), x);
    const med = Math.max(0, uls(mdc, mdw, interp((st) => env(st, 'm').max, x), 1)) / 1000;
    const sx = strandAt(p, L, x, lpt2 / 1.2);
    const P = sx.aps * fpe, vtd = P * sx.slope;
    const d = dAt(x), z = 0.9 * d;
    const scp = Math.min(P / g.a, 0.2 * fcd);
    const onGirder = interp((st) => sum(st, 'm', ['DC1', 'DC2']), x) / 1000;
    const pe = prestressStress(sx, g, fpe);
    const bottom = pe.bot + (onGirder * g.yb) / g.ix + (Math.max(0, med - onGirder) * cp.yb) / cp.ix;
    let vrdc: number;
    if (bottom < (0.7 * fctm(fck)) / GC && S > 0) {
      const al = Math.min(1, u / lpt2), ft = fctd(fck);
      vrdc = ((g.ix * bw) / S) * Math.sqrt(ft * ft + al * scp * ft);
    } else {
      const dmm = d * 1000, k = Math.min(2, 1 + Math.sqrt(200 / dmm)), rho = Math.min(0.02, sx.bonded / (bw * d));
      vrdc = Math.max((0.18 / GC) * k * (100 * rho * fck) ** (1 / 3) + 0.15 * scp, 0.035 * k ** 1.5 * Math.sqrt(fck) + 0.15 * scp) * bw * d;
    }
    const acw = scp <= 0 ? 1 : scp <= 0.25 * fcd ? 1 + scp / fcd : scp <= 0.5 * fcd ? 1.25 : 2.5 * (1 - scp / fcd);
    const vmax = (cot: number) => (acw * bw * z * nu1(fck) * fcd) / (cot + 1 / cot);
    const vred = Math.max(0, ved - vtd);
    let cot = 2.5;
    while (cot > 1 && vmax(cot) < vred) cot -= 0.05;
    cot = Math.max(1, cot);
    const vrds = (av / s) * z * fyd * cot;
    const vr = Math.max(vrdc, Math.min(vrds, vmax(cot))) + vtd;
    const bi = spec.bt;
    const vedi = ved / (z * bi);
    const vrdi = Math.min(0.4 * fctdI + (av / (s * bi)) * fyd * 0.7, 0.5 * nuI * fcdI);
    const anchored = anchoredStress(u, fpe, fpd, lpt2, db, fbpd);
    const rhoMin = (0.08 * Math.sqrt(fck)) / ds.fy;
    out.push({
      x, vu: ved * 1000, vr: vr * 1000, cot,
      interface: { demand: vedi * bi * 1000, capacity: vrdi * bi * 1000 },
      longitudinal: { demand: (med / z + 0.5 * ved * cot) * 1000, capacity: sx.bonded * anchored * 1000 },
      minAv: { demand: rhoMin * s * bw * 1e6, capacity: av * 1e6 },
      spacing: { demand: s * 1000, capacity: 0.75 * d * 1000 },
      need: {
        x, vu: ved * 1000, vcp: (ved <= vrdc ? ved : vtd) * 1000, perSpacing: av * z * fyd * cot * 1000, smax: 0.75 * d, least: av / (rhoMin * bw), phi: 1,
        iface: ved / z > 0.4 * fctdI * bi ? (av * fyd * 0.7) / (ved / z - 0.4 * fctdI * bi) : Infinity,
      },
    });
  }
  return out;
}

