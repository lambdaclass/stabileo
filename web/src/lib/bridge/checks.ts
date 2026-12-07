/**
 * The checks of a pretensioned girder made composite with its deck, CIRSOC 802-2019 (AASHTO LRFD
 * 2012), at every station of every girder, from the analysis's effects (`analysis.ts`) and the
 * strands' stresses (`prestress.ts`):
 *
 *   strand stresses           5.9.3 (Tabla 5.9.3-1)
 *   stresses at transfer      5.9.4.1 (0.60 f'ci; Tabla 5.9.4.1.2-1)
 *   service compression       5.9.4.2.1, Service I (0.45 f'c permanent, 0.60 f'c total)
 *   service tension           5.9.4.2.2, Service III (Tabla 5.9.4.2.2-1)
 *   flexural strength         5.7.3.1.1 and 5.7.3.2, Strength I, strands developed per 5.11.4
 *   minimum reinforcement     5.7.3.3.2
 *   negative flexure          the deck's bars over continuous piers
 *   shear                     5.8.3.4.3 (Vci, Vcw), at dv from the bearings and along the span
 *
 * Tension positive throughout; forces kN, moments kN·m, stresses MPa.
 */
import type { BridgeResults, Resp, SpanDeflection, StationResult } from './analysis';
import { LIVE_LOAD, concreteModulus, reinforcedWeight } from './codes';
import { iOutline, soffitBlock, type Pt, type SectionProps } from './girders';
import { losses, prestressStress, strandAt, transferCamber, type Losses } from './prestress';
import { STRAND_AREA, girderDims, girderEnd, girderProps, type BridgeCode, type BridgeSpec, type DesignSpec, type PrestressSpec } from './spec';
import type { Envelope } from './live-load';
import { checkPrecastGirderEC } from './checks-ec';

export type CheckKey =
  | 'strandJack' | 'strandTransfer' | 'strandService' | 'transferComp' | 'transferTension' | 'decompression' | 'crackFrequent' | 'robustness'
  | 'servicePerm' | 'serviceTotal' | 'deckTotal' | 'serviceTension'
  | 'flexure' | 'minSteel' | 'flexureNeg' | 'shear'
  | 'interfaceShear' | 'longSteel' | 'minStirrups' | 'stirrupSpacing' | 'liveDeflection';

export interface CheckRow { key: CheckKey; demand: number; capacity: number; ratio: number; s: number; unit: 'MPa' | 'kNm' | 'kN' | 'kN/m' | 'mm' | 'mm²' }

export interface StationCheck {
  s: number; x: number;
  pe: number; e: number;
  transfer: { top: number; bot: number };
  perm: { top: number; bot: number };
  total: { topMin: number; botMin: number; botMax: number; deckMin: number };
  serviceIII: number;
  mu: { pos: number; neg: number };
  mr: { pos: number; neg: number | null };
  vu: number | null; vr: number | null;
}

/**
 * Design load rating (AASHTO Manual for Bridge Evaluation 6A.4.2): RF = (φRn − γDC·DC − γDW·DW) /
 * (γLL·(LL + IM)) with γDC 1.25 and γDW 1.50, at the inventory (γLL 1.75) and operating (1.35)
 * levels, the smallest over flexure and shear along the member.
 */
export interface Rating { inventory: number; operating: number; governs: 'flexure' | 'shear'; s: number }

/** Sections where the live load is under a tenth of its largest effect of the same kind are not rated: there the factor measures nothing. */
export class RatingTracker {
  private rows: Array<{ capacity: number; dc: number; dw: number; ll: number; governs: Rating['governs']; s: number }> = [];
  add(capacity: number, dc: number, dw: number, ll: number, governs: Rating['governs'], s: number): void {
    if (ll > 1e-6 && Number.isFinite(capacity)) this.rows.push({ capacity, dc, dw, ll, governs, s });
  }
  get(): Rating | null {
    let best: Rating | null = null;
    for (const kind of ['flexure', 'shear'] as const) {
      const rows = this.rows.filter((r) => r.governs === kind);
      const top = Math.max(0, ...rows.map((r) => r.ll));
      for (const r of rows) {
        if (r.ll < 0.1 * top) continue;
        const inventory = (r.capacity - 1.25 * r.dc - 1.5 * r.dw) / (1.75 * r.ll);
        if (!best || inventory < best.inventory) best = { inventory, operating: (inventory * 1.75) / 1.35, governs: kind, s: r.s };
      }
    }
    return best;
  }
}

export interface GirderCheck {
  /** The code it was checked by. */
  code: BridgeCode;
  /** A precast girder over one span, or a post-tensioned deck line along the whole bridge (span −1). */
  kind: 'girder' | 'strip' | 'spine';
  /** Prestressed (pretensioned girder or post-tensioned deck); a reinforced concrete deck line has no stress checks. */
  prestressed: boolean;
  line: number; span: number; t: number; length: number;
  losses: Losses | null;
  /**
   * Midspan camber, upward positive, m: at transfer, at erection and in the long term with the
   * deck (PCI multipliers with a composite topping, the slab's and the superimposed loads'
   * deflections from the analysis).
   */
  camber: { transfer: number; erection: number; final?: number } | null;
  stations: StationCheck[];
  rows: CheckRow[];
  limits: { transferComp: number; transferTension: number; perm: number; total: number; deck: number; tension: number };
  rating: Rating | null;
  /** Along a precast girder, from its first bearing: what its stirrups have to give at each shear section. */
  stirrups?: StirrupNeed[];
  /** Bars along the bottom flange the girder needs for its robustness, m² (EN 1992-2 6.1(109)b, (110)); the schedule places them. */
  bottomSteel?: number;
}

/** The check that governs a girder: the most demanding one, the strand stress before transfer only past its limit since it sits there by design. */
export function governing(rows: CheckRow[]): { key: string; ratio: number } {
  return rows
    .filter((r) => r.key !== 'strandJack' || r.ratio > 1 + 1e-9)
    .reduce((a, b) => (b.ratio > a.ratio ? b : a), { ratio: 0, key: rows[0]?.key ?? 'strandJack' });
}

/** ok up to 0.9, near up to 1, fail past it. */
export function ratioStatus(ratio: number, key?: string): 'ok' | 'near' | 'fail' {
  return ratio > 1 + 1e-9 ? 'fail' : ratio > 0.9 && key !== 'strandJack' ? 'near' : 'ok';
}

export interface CompositeProps { a: number; yb: number; ix: number; sbot: number; stopGirder: number; h: number }

/** The girder with its deck strip of width `b` transformed by n = Ec,deck / Ec,girder. */
export function compositeProps(g: SectionProps, b: number, slab: number, haunch: number, n: number): CompositeProps {
  const ad = b * n * slab, yd = g.h + haunch + slab / 2;
  const a = g.a + ad, yb = (g.a * g.yb + ad * yd) / a;
  const ix = g.ix + g.a * (yb - g.yb) ** 2 + (b * n * slab ** 3) / 12 + ad * (yd - yb) ** 2;
  return { a, yb, ix, sbot: ix / yb, stopGirder: ix / (g.h - yb), h: g.h + haunch + slab };
}

const beta1 = (fc: number) => Math.max(0.65, Math.min(0.85, 0.85 - (0.05 * (fc - 28)) / 7));

/**
 * A pretensioned girder over one span, whatever drew it: the girder's section and its flange
 * widths, the deck strip it carries (width `width`, transformed by the concretes' moduli), the
 * strands and the design data, and whether each end sits on a simple support (5.8.3.5-2 there).
 */
export interface PrecastGirder {
  code: BridgeCode;
  g: SectionProps; bt: number; bb: number;
  /** The girder's outline, for its notional size (EN 1992-1-1 3.1.4(5)) and its first moment of area ((6.4)). */
  outline: Pt[];
  fc: number; fci: number; fcDeck: number;
  slab: number; haunch: number; width: number;
  prestress: PrestressSpec; design: DesignSpec;
  simpleStart: boolean; simpleEnd: boolean;
}

/** γDC and γDW on the side that adds to the live load; Strength I. */
function strength(spec: { code: BridgeCode }, dc: number, dw: number, ll: number, side: 1 | -1): number {
  const f = LIVE_LOAD[spec.code].factors.strengthI;
  return (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw + f.ll * ll;
}

const sum = (st: StationResult, r: Resp, keys: Array<'DC1' | 'DC2' | 'DC3' | 'DW'>) => keys.reduce((n, k) => n + (st.dead[k][r] ?? 0), 0);
const env = (st: StationResult, r: Resp): Envelope => st.ll[r] ?? { max: 0, min: 0 };

export function checkGirders(spec: BridgeSpec, res: BridgeResults, strandsOf: (line: number, span: number) => PrestressSpec | undefined = () => undefined): GirderCheck[] {
  const out: GirderCheck[] = [];
  res.lines.forEach((line, li) => {
    if (line.kind !== 'girder') return;
    spec.spans.forEach((_, k) => {
      const sts = line.stations.filter((s) => s.span === k);
      if (sts.length < 2) return;
      const simple = (j: number) => j === 0 || j === spec.spans.length || !spec.supports[j]!.continuous;
      const span = line.deflections.find((d) => d.span === k);
      out.push(checkPrecastGirder(bridgeGirder(spec, line.width, simple(k), simple(k + 1), strandsOf(li, k)), sts, { line: li, span: k, t: line.t }, span ? { span, pedestrians: withPedestrians(spec) } : undefined));
    });
  });
  return out;
}

/** Pedestrians share the bridge: the deflection limit is span/1000. */
export function withPedestrians(spec: BridgeSpec): boolean {
  return spec.loads.pedestrian > 0 && (spec.deck.sidewalkLeft > 0 || spec.deck.sidewalkRight > 0);
}

/** A girder of the bridge's deck, with the strands of the spec. */
export function bridgeGirder(spec: BridgeSpec, width: number, simpleStart: boolean, simpleEnd: boolean, prestress: PrestressSpec = spec.prestress): PrecastGirder {
  const d = spec.deck, gd = girderDims(d);
  return {
    code: spec.code, g: girderProps(d), bt: gd.bt, bb: gd.bb, outline: iOutline(gd),
    fc: d.fcGirder, fci: d.fciGirder, fcDeck: d.fcDeck, slab: d.slab, haunch: d.haunch, width,
    prestress, design: spec.design, simpleStart, simpleEnd,
  };
}

/** Every check of one girder, at its stations; `sts` from its first bearing to its last. */
/**
 * The live load's deflection against span/800 (span/1000 where pedestrians use the bridge), CIRSOC
 * 801 / AASHTO 2.5.2.6.2, the worst span; mm.
 */
export function deflectionRow(defs: readonly SpanDeflection[], pedestrians: boolean): CheckRow | null {
  let row: CheckRow | null = null;
  for (const d of defs) {
    const demand = d.live * 1000, capacity = (d.length / (pedestrians ? 1000 : 800)) * 1000, ratio = demand / capacity;
    if (!row || ratio > row.ratio) row = { key: 'liveDeflection', demand, capacity, ratio, s: d.s, unit: 'mm' };
  }
  return row;
}

/** Long-term camber at midspan from the camber at transfer, the slab cast on the girder and the loads on the composite deck (PCI 4.8.4, composite topping), m. */
export function finalCamber(cam: { prestress: number; weight: number }, slab: number, superimposed: number): number {
  return 2.2 * cam.prestress + 2.4 * cam.weight - 2.3 * slab - 3.0 * superimposed;
}

export function checkPrecastGirder(spec: PrecastGirder, sts: StationResult[], at: { line: number; span: number; t: number }, defl?: { span: SpanDeflection; pedestrians: boolean }): GirderCheck {
  if (spec.code === 'eurocode') return checkPrecastGirderEC(spec, sts, at, defl);
  const p = spec.prestress, g = spec.g, gd = { bt: spec.bt, bb: spec.bb };
  const fc = spec.fc, fci = spec.fci, fcd = spec.fcDeck;
  const li = at.line, span = at.span;
  const line = { width: spec.width, t: at.t };
  const s0 = sts[0]!.s, L = sts[sts.length - 1]!.s - s0;
  const w = reinforcedWeight(fc) * g.a;
  const ls = losses(p, g, fci, (w * L * L) / 8, L);
  const nDeck = concreteModulus(fcd) / concreteModulus(fc);
  const cp = compositeProps(g, line.width, spec.slab, spec.haunch, nDeck);
  const code = LIVE_LOAD[spec.code];
  const sIII = code.factors.serviceIII;
  const lim = {
    transferComp: -0.6 * fci,
    transferTension: p.topSteel ? 0.63 * Math.sqrt(fci) : Math.min(0.25 * Math.sqrt(fci), 1.38),
    perm: -0.45 * fc, total: -0.6 * fc, deck: -0.6 * fcd,
    tension: (p.corrosion === 'severe' ? 0.25 : 0.5) * Math.sqrt(fc),
  };
  const rows: CheckRow[] = [];
  const worst = (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => {
    const ratio = capacity === 0 ? (demand === 0 ? 0 : Infinity) : demand / capacity;
    const prev = rows.find((r) => r.key === key);
    if (!prev) rows.push({ key, demand, capacity, ratio, s, unit });
    else if (ratio > prev.ratio) Object.assign(prev, { demand, capacity, ratio, s });
  };
  worst('strandJack', ls.fpbt, 0.75 * p.fpu, s0, 'MPa');
  worst('strandService', ls.fpe, 0.8 * ls.fpy, s0, 'MPa');

  const db = p.strand / 1000, kappa = g.h > 0.6 ? 1.6 : 1.0;
  const rating = new RatingTracker();
  const stations: StationCheck[] = sts.map((st) => {
    const x = st.s - s0;
    const sx = strandAt(p, L, x);
    const pt = prestressStress(sx, g, ls.fpt), pe = prestressStress(sx, g, ls.fpe);
    const tr = { top: pt.top + (st.dead.DC1.st ?? 0), bot: pt.bot + (st.dead.DC1.sb ?? 0) };
    const all = ['DC1', 'DC2', 'DC3', 'DW'] as const;
    const perm = { top: pe.top + sum(st, 'st', [...all]), bot: pe.bot + sum(st, 'sb', [...all]) };
    const deckPerm = sum(st, 'sd', [...all]);
    const total = {
      topMin: perm.top + Math.min(0, env(st, 'st').min), botMin: perm.bot + Math.min(0, env(st, 'sb').min),
      botMax: perm.bot + Math.max(0, env(st, 'sb').max), deckMin: deckPerm + Math.min(0, env(st, 'sd').min),
    };
    const serviceIII = perm.bot + sIII * Math.max(0, env(st, 'sb').max);
    worst('transferComp', Math.min(tr.top, tr.bot), lim.transferComp, st.s, 'MPa');
    worst('transferTension', Math.max(tr.top, tr.bot, 0), lim.transferTension, st.s, 'MPa');
    worst('servicePerm', Math.min(perm.top, perm.bot), lim.perm, st.s, 'MPa');
    worst('serviceTotal', Math.min(total.topMin, total.botMin), lim.total, st.s, 'MPa');
    worst('deckTotal', total.deckMin, lim.deck, st.s, 'MPa');
    worst('serviceTension', Math.max(serviceIII, 0), lim.tension, st.s, 'MPa');

    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: strength(spec, dcM, dwM, Math.max(0, env(st, 'm').max), 1), neg: strength(spec, dcM, dwM, Math.min(0, env(st, 'm').min), -1) };
    const flex = positiveStrength(spec, gd.bt, cp, line.width, x, L, ls, db, kappa);
    const inside = Math.min(x, L - x) >= 60 * db;
    if (mu.pos > 0 && inside) worst('flexure', mu.pos, flex.mr, st.s, 'kNm');
    if (inside) rating.add(flex.mr, dcM, dwM, Math.max(0, env(st, 'm').max), 'flexure', st.s);
    const mdnc = sum(st, 'm', ['DC1', 'DC2']);
    const fcpe = -pe.bot;
    const mcr = (1.6 * 0.63 * Math.sqrt(fc) + 1.1 * fcpe) * cp.sbot * 1000 - mdnc * (cp.sbot / (g.ix / g.yb) - 1);
    if (mu.pos > 0 && inside) worst('minSteel', Math.min(1.33 * mu.pos, mcr), flex.mr, st.s, 'kNm');
    let mrNeg: number | null = null;
    if (mu.neg < -1) {
      mrNeg = negativeStrength(spec, cp.h, line.width);
      worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');
      rating.add(mrNeg, -dcM, -dwM, Math.max(0, -env(st, 'm').min), 'flexure', st.s);
    }
    return { s: st.s, x, pe: pe.force * 1000, e: pe.e, transfer: tr, perm, total, serviceIII, mu, mr: { pos: flex.mr, neg: mrNeg }, vu: null, vr: null };
  });

  const developed = (x: number) => positiveStrength(spec, gd.bt, cp, line.width, x, L, ls, db, kappa).fpx;
  const shear = shearChecks(spec, g, gd.bt, cp, sts, L, s0, ls, developed);
  const end = girderEnd(spec.design);
  const atEdge = endTension(spec, ls, db, kappa, end, developed(L / 2));
  for (const [c, simple, x] of [[shear[0], spec.simpleStart, 0], [shear[shear.length - 1], spec.simpleEnd, L]] as const) {
    if (!c || !simple) continue;
    worst('longSteel', atEdge.demand(c.end), atEdge.capacity, s0 + x, 'kN');
  }
  for (const c of shear) {
    rating.add(c.vr, c.dc, c.dw, c.ll, 'shear', s0 + c.x);
    const near = stations.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a));
    if (Math.abs(near.x - c.x) < 1e-6) { near.vu = c.vu; near.vr = c.vr; }
    worst('shear', c.vu, c.vr, s0 + c.x, 'kN');
    worst('interfaceShear', c.interface.demand, c.interface.capacity, s0 + c.x, 'kN/m');
    worst('longSteel', c.longitudinal.demand, c.longitudinal.capacity, s0 + c.x, 'kN');
    worst('minStirrups', c.minAv.demand, c.minAv.capacity, s0 + c.x, 'mm²');
    worst('stirrupSpacing', c.spacing.demand, c.spacing.capacity, s0 + c.x, 'mm');
  }

  const cam = transferCamber(p, g, fci, ls.fpt, w, L);
  const dr = defl ? deflectionRow([defl.span], defl.pedestrians) : null;
  if (dr) rows.push(dr);
  const dd = defl?.span.dead;
  return {
    code: spec.code, kind: 'girder', prestressed: true, line: li, span, t: line.t, length: L, losses: ls,
    camber: {
      transfer: cam.prestress + cam.weight, erection: 1.8 * cam.prestress + 1.85 * cam.weight,
      ...(dd ? { final: finalCamber(cam, dd.DC2 ?? 0, (dd.DC3 ?? 0) + (dd.DW ?? 0)) } : {}),
    },
    stations, rows, limits: lim, rating: rating.get(), stirrups: shear.map((c) => c.need),
  };
}

/**
 * 5.8.3.5-2 at the inside edge of a simple end's bearing: the bottom rows' bonded strands (the harped
 * ones run high there), at the stress they
 * have reached that far from the girder's end, and the end bars, against (Vu/φ − 0.5Vs − Vp)·cot θ
 * with the shear at dv. kN.
 */
function endTension(spec: PrecastGirder, ls: Losses, db: number, kappa: number, end: { overhang: number; bearing: number; steel: number }, fps: number) {
  const p = spec.prestress, u = end.overhang + end.bearing / 2, lt = 60 * db;
  const bonded = (STRAND_AREA[String(p.strand)] ?? 140e-6) * p.rows.reduce((n, r) => n + r.count - (u < r.debondLength ? r.debondCount : 0), 0);
  const ld = (kappa * (fps - (2 / 3) * ls.fpe) * db) / 6.895;
  const fpx = u < lt ? (ls.fpe * u) / lt : u < ld ? ls.fpe + ((u - lt) / Math.max(1e-9, ld - lt)) * (fps - ls.fpe) : fps;
  return {
    capacity: (bonded * fpx + end.steel * 1e-4 * spec.design.fy) * 1000,
    demand: (c: ShearPoint['end']) => Math.max(0, c.vu / 0.9 - 0.5 * c.vs - c.vp) * c.cot * 1000,
  };
}

/** φMn of the composite section at x, kN·m, with the strands' stress limited where they are not yet developed. */
function positiveStrength(spec: PrecastGirder, bt: number, cp: CompositeProps, b: number, x: number, L: number, ls: Losses, db: number, kappa: number): { mr: number; fpx: number } {
  const p = spec.prestress;
  const sx = strandAt(p, L, x);
  if (sx.bonded <= 0) return { mr: 0, fpx: 0 };
  const fpu = p.fpu, k = 2 * (1.04 - ls.fpy / fpu), fcd = spec.fcDeck, hf = spec.slab;
  const dp = cp.h - sx.yps;
  const b1 = beta1(fcd);
  let c = (sx.bonded * fpu) / (0.85 * fcd * b1 * b + (k * sx.bonded * fpu) / dp);
  if (b1 * c > hf) c = (sx.bonded * fpu - 0.85 * fcd * (b - bt) * hf) / (0.85 * fcd * b1 * bt + (k * sx.bonded * fpu) / dp);
  const fps = fpu * (1 - (k * c) / dp);
  const lt = 60 * db, ld = (kappa * (fps - (2 / 3) * ls.fpe) * db) / 6.895;
  const u = Math.min(x, L - x);
  const f = u < lt ? (ls.fpe * u) / lt : u < ld ? ls.fpe + ((u - lt) / Math.max(1e-9, ld - lt)) * (fps - ls.fpe) : fps;
  const T = sx.bonded * f;
  let a = T / (0.85 * fcd * b);
  let mn: number;
  if (a <= hf) mn = T * (dp - a / 2);
  else {
    const Cf = 0.85 * fcd * (b - bt) * hf;
    a = Math.max(0, (T - Cf) / (0.85 * fcd * bt));
    mn = (T - Cf) * (dp - a / 2) + Cf * (dp - hf / 2);
  }
  const cc = a / b1;
  const phi = Math.max(0.75, Math.min(1, 0.583 + 0.25 * (dp / Math.max(cc, 1e-9) - 1)));
  return { mr: phi * mn * 1000, fpx: f };
}

/** φMn over a continuous pier from the deck's bars, the girder's soffit in compression over its own outline (5.7.2.2), kN·m. */
function negativeStrength(spec: PrecastGirder, h: number, b: number): number {
  const As = spec.design.deckSteelNeg * 1e-4 * b, fy = spec.design.fy, fc = spec.fc;
  const block = soffitBlock(spec.outline, (As * fy) / (0.85 * fc));
  return block ? 0.9 * As * fy * (h - 0.06 - block.centroid) * 1000 : 0;
}

/**
 * A shear section and what reads it: φVn (5.8.3.4.3); the horizontal shear across the deck's
 * interface, cast against the girder's roughened top (5.8.4: c = 1.9 MPa, μ = 1.0, K1 = 0.3,
 * K2 = 12.4 MPa, every stirrup leg carried into the deck, no clamping load counted); the bonded
 * strands' tension against what flexure and shear ask of them (5.8.3.5); the least stirrups
 * (5.8.2.5) and their largest spacing (5.8.2.7). Forces in kN, per metre along the interface.
 */
interface ShearPoint {
  x: number; vu: number; vr: number; dc: number; dw: number; ll: number;
  interface: { demand: number; capacity: number };
  longitudinal: { demand: number; capacity: number };
  minAv: { demand: number; capacity: number };
  spacing: { demand: number; capacity: number };
  /** At this section, MN: what 5.8.3.5-2 takes from dv to the bearing. */
  end: { vu: number; vs: number; vp: number; cot: number };
  /** What the stirrups have to give here: Vu, the concrete's share min(Vci, Vcw) (Vcw holding Vp), Av·fy·dv·cotθ (kN·m: Vs = it / s), and the largest spacing 5.8.2.7 and 5.8.2.5 allow, m. */
  need: StirrupNeed;
}

/**
 * Vn by 5.8.3.3 with Vc from 5.8.3.4.3: the lesser of Vci and Vcw (which already holds Vp), plus Vs,
 * within 0.25·f'c·bv·dv; Vp is not added again, the simplified method takes it as zero there. MN.
 */
export function nominalShear(vci: number, vcw: number, vs: number, fc: number, bv: number, dv: number): number {
  return Math.min(Math.min(vci, vcw) + vs, 0.25 * fc * bv * dv);
}

/**
 * What a shear section asks of its stirrups: Vu, kN; what the concrete and the prestress carry, kN;
 * Av·fy·z·cotθ, kN·m (Vs = it / s); the largest spacing, m, the code's and the one the deck's
 * interface needs with the stirrups' legs crossing it; and φ on Vn (1 where the factors are on the materials).
 */
export interface StirrupNeed { x: number; vu: number; vcp: number; perSpacing: number; smax: number; least: number; phi: number; iface: number }

/** Vu against φVn (5.8.3.4.3) at dv from each bearing and at every station between. */
function shearChecks(spec: PrecastGirder, g: SectionProps, bvi: number, cp: CompositeProps, sts: StationResult[], L: number, s0: number, ls: Losses, developed: (x: number) => number): ShearPoint[] {
  const p = spec.prestress, ds = spec.design, fc = spec.fc, bv = g.bw;
  const av = (ds.stirrupLegs * Math.PI * (ds.stirrupBar / 1000) ** 2) / 4;
  const xs = sts.map((s) => s.s - s0);
  const interp = (f: (s: StationResult) => number, x: number) => {
    let i = xs.findIndex((_, k) => k < xs.length - 1 && x <= xs[k + 1]!);
    if (i < 0) i = xs.length - 2;
    const u = (x - xs[i]!) / Math.max(1e-9, xs[i + 1]! - xs[i]!);
    return f(sts[i]!) * (1 - u) + f(sts[i + 1]!) * u;
  };
  const out: ShearPoint[] = [];
  const dvAt = (x: number) => Math.max(0.9 * (cp.h - strandAt(p, L, x).yps), 0.72 * cp.h);
  const points = [dvAt(0), ...xs.filter((x) => x > dvAt(0) && x < L - dvAt(L)), L - dvAt(L)];
  for (const x of points) {
    const vdc = interp((s) => sum(s, 'v', ['DC1', 'DC2', 'DC3']), x), vdw = interp((s) => sum(s, 'v', ['DW']), x);
    const llMax = interp((s) => env(s, 'v').max, x), llMin = interp((s) => env(s, 'v').min, x);
    const vu = Math.max(Math.abs(strength(spec, vdc, vdw, llMax, 1)), Math.abs(strength(spec, vdc, vdw, llMin, -1))) / 1000;
    const mdead = interp((s) => sum(s, 'm', ['DC1', 'DC2', 'DC3', 'DW']), x);
    const mu = Math.max(Math.abs(strength(spec, interp((s) => sum(s, 'm', ['DC1', 'DC2', 'DC3']), x), interp((s) => sum(s, 'm', ['DW']), x), interp((s) => env(s, 'm').max, x), 1)), 1e-6) / 1000;
    const mdnc = interp((s) => sum(s, 'm', ['DC1', 'DC2']), x) / 1000;
    const sx = strandAt(p, L, x);
    const pe = prestressStress(sx, g, ls.fpe);
    const P = pe.force, e = pe.e;
    const dv = dvAt(x);
    const ycg = Math.min(cp.yb, g.h);
    const fpc = P / g.a - (P * e * (ycg - g.yb)) / g.ix + (mdnc * (ycg - g.yb)) / g.ix;
    const fcpe = -pe.bot;
    const mcre = cp.sbot * (0.53 * Math.sqrt(fc) + fcpe - mdnc / (g.ix / g.yb));
    const vd = Math.abs(vdc + vdw) / 1000, vi = Math.max(0, vu - vd), mmax = Math.max(1e-6, mu - Math.abs(mdead) / 1000);
    const rc = Math.sqrt(fc) * bv * dv;
    const vci = Math.max(0.053 * rc + vd + (vi * Math.max(0, mcre)) / mmax, 0.158 * rc);
    const vp = P * sx.slope;
    const vcw = (0.158 * Math.sqrt(fc) + 0.3 * fpc) * bv * dv + vp;
    const cot = vci < vcw ? 1 : Math.min(1.8, 1 + (3 * fpc) / Math.sqrt(fc));
    const vs = (av * ds.fy * dv * cot) / ds.stirrupSpacing;
    const vn = nominalShear(vci, vcw, vs, fc, bv, dv);
    const same = Math.sign(vdc + vdw + (llMax + llMin) / 2) || 1;
    const vni = Math.min(1.9 * bvi + (av * ds.fy) / ds.stirrupSpacing, 0.3 * Math.min(spec.fcDeck, fc) * bvi, 12.4 * bvi);
    const vsEff = Math.min(vs, vu / 0.9);
    const muPos = Math.max(0, strength(spec, interp((s) => sum(s, 'm', ['DC1', 'DC2', 'DC3']), x), interp((s) => sum(s, 'm', ['DW']), x), interp((s) => env(s, 'm').max, x), 1)) / 1000;
    const tension = muPos / dv + Math.max(0, Math.abs(vu / 0.9 - vp) - 0.5 * vsEff) * cot;
    const vstress = Math.abs(vu - 0.9 * vp) / (0.9 * bv * dv);
    const smax = vstress < 0.125 * fc ? Math.min(0.8 * dv, 0.6) : Math.min(0.4 * dv, 0.3);
    out.push({
      x, vu: vu * 1000, vr: 0.9 * vn * 1000, dc: same * vdc, dw: same * vdw, ll: Math.max(same * llMax, same * llMin),
      interface: { demand: (vu / dv) * 1000, capacity: 0.9 * vni * 1000 },
      longitudinal: { demand: tension * 1000, capacity: sx.bonded * developed(x) * 1000 },
      minAv: { demand: ((0.083 * Math.sqrt(fc) * bv * ds.stirrupSpacing) / ds.fy) * 1e6, capacity: av * 1e6 },
      spacing: { demand: ds.stirrupSpacing * 1000, capacity: smax * 1000 },
      end: { vu, vs: vsEff, vp, cot },
      need: { x, vu: vu * 1000, vcp: Math.min(vci, vcw) * 1000, perSpacing: av * ds.fy * dv * cot * 1000, smax, least: (av * ds.fy) / (0.083 * Math.sqrt(fc) * bv), phi: 0.9,
        iface: vu / (0.9 * dv) > 1.9 * bvi ? (av * ds.fy) / (vu / (0.9 * dv) - 1.9 * bvi) : Infinity },
    });
  }
  return out;
}
