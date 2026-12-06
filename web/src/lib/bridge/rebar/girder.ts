/**
 * A precast pretensioned girder's own reinforcement:
 *
 *   stirrups by zones     the spacing each shear section needs, from the girder's checks (AASHTO
 *                         5.8.3.4.3 with Vci, Vcw and Vp within 5.8.2.5 and 5.8.2.7; EN 1992-1-1
 *                         6.2.3 with the strands' inclined component, within 9.2.2) and the deck's
 *                         interface (5.8.4; 6.2.5), their legs running up into the deck; a larger bar
 *                         or two more legs where the girder's would come closer than 100 mm
 *   splitting at the end  AASHTO 5.10.10.1: within h/4 of each end, 4 % of the force before transfer
 *                         at 140 MPa. EN 1992-1-1: the tie of a partial discontinuity (6.5.3, (6.58)),
 *                         T = ¼·(1 − a/h)·γP·P0 with γP,unfav 1.2 for local effects (2.4.2.2(3)), a
 *                         the strands' depth, at fyd, over h from each end
 *   confinement           AASHTO 5.10.10.2: Ø10 hoops at 150 mm over 1.5·h enclosing the bottom
 *                         flange's strands
 *   end bars              the bottom bars the longitudinal reinforcement check counted
 *   robustness bars       EN 1992-2 6.1(110): As,min along the bottom flange where the strands do not cover Mrep
 *   top bars              the tension at transfer: AASHTO at 0.5·fy ≤ 207 MPa (Table 5.9.4.1.2-1);
 *                         EN 1992-1-1 at 200 MPa, Ø16 for wk 0.2 mm (Table 7.2N)
 *   skin                  AASHTO 5.7.3.4 where de > 900 mm; EN 1992-1-1 7.3.3(3) where h ≥ 1 m
 */
import type { GirderCheck } from '../checks';
import type { IDims } from '../girders';
import { totalStrandArea } from '../prestress';
import type { BridgeCode, DesignSpec, PrestressSpec } from '../spec';
import { barArea, barCount, roundSpacing } from './rc';
import { barsOf, spreadCount } from './bars';
import { rcRules } from './rules';
import type { RebarBar, RebarCheck, RebarElement, Where } from './types';

export interface GirderInput {
  key: string; where: Where;
  code: BridgeCode;
  dims: IDims;
  prestress: PrestressSpec; design: DesignSpec;
  /** The slab and the haunch the stirrups reach into, m. */
  slab: number; haunch: number;
  fc: number;
  /** Past the bearings' centres at each end, m. */
  overhang: number;
  check: GirderCheck;
}

/** Clear cover of a precast girder's bars, m (AASHTO 5.12.3: precast, 25 to 40 mm; EN 1992-1-1 4.4.1 with Δcdev 0 under precast control, 4.4.1.3(3)). */
const COVER = 0.035;

export function girderRebar(o: GirderInput): RebarElement {
  const d = o.dims, ds = o.design, c = o.check, fy = ds.fy, R = rcRules(o.code), B = barsOf(R, fy, o.fc), ec = o.code === 'eurocode';
  const L = c.length, Lg = L + 2 * o.overhang;
  const legs = Math.max(2, ds.stirrupLegs), dia = ds.stirrupBar;
  const checks: RebarCheck[] = [];
  const bars: RebarBar[] = [];
  const notes: string[] = [];

  const need = c.stirrups ?? [];
  const sFor = (n: (typeof need)[number], k: number) => Math.min(n.smax, k * n.least, k * n.iface, n.vu / n.phi > n.vcp ? (k * n.perSpacing) / (n.vu / n.phi - n.vcp) : Infinity, 0.6);
  const av0 = legs * barArea(dia);
  const choices: Array<[number, number]> = ([[dia, legs], [16, legs], [dia, legs + 2], [16, legs + 2], [20, legs + 2]] as Array<[number, number]>)
    .filter(([dd]) => dd >= dia).sort((p, q) => p[1] * barArea(p[0]) - q[1] * barArea(q[0]));
  const [stirrupDia, sLegs] = choices.find(([dd, ll]) => need.every((n) => sFor(n, (ll * barArea(dd)) / av0) >= 0.1 - 1e-9)) ?? choices[choices.length - 1]!;
  const scale = (sLegs * barArea(stirrupDia)) / av0;
  const sAt = (n: (typeof need)[number]) => sFor(n, scale);
  const uLegs = 2 * Math.ceil(sLegs / 2);
  const p0 = c.losses ? (ec ? c.losses.fpt : c.losses.fpbt) * totalStrandArea(o.prestress) * 1000 : 0;
  const a = Math.min(d.h, Math.max(0.1, 2 * ypsOf(o.prestress)));
  const burstAs = ec ? (0.25 * (1 - a / d.h) * 1.2 * p0) / 1000 / (fy / 1.15) : (0.04 * p0) / 1000 / 140;
  const burstZone = ec ? d.h : d.h / 4;
  const points = need.map((n) => ({ u: n.x + o.overhang, s: sAt(n) }));
  const sAtU = (u: number) => {
    const x = u - o.overhang;
    const near = need.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p), need[0] ?? { x: 0, vu: 0, vcp: 0, perSpacing: 0, smax: 0.6, least: 0.6, phi: 1, iface: Infinity });
    return sAt(near);
  };
  const burstTo = Math.min(burstZone, Lg / 2);
  const endNeed = Math.min(0.6, ...[0, burstTo, Lg - burstTo, Lg].map(sAtU), ...points.filter((p) => p.u <= burstTo + 1e-9 || p.u >= Lg - burstTo - 1e-9).map((p) => p.s));
  const endCap = roundSpacing(endNeed, 0.05);
  let burstDia = stirrupDia, burstS = 0.05, burstPlaced = 0;
  for (const bd of [stirrupDia, 16, 20, 25].filter((x) => x >= stirrupDia)) {
    const n = Math.max(2, Math.ceil(burstAs / (uLegs * barArea(bd)) - 1e-9));
    burstDia = bd; burstS = Math.max(0.05, Math.min(endCap, Math.floor((burstZone / n) * 200) / 200)); burstPlaced = within(burstZone, burstS);
    if (burstPlaced * uLegs * barArea(bd) >= burstAs - 1e-12) break;
  }
  const burstGiven = burstPlaced * uLegs * barArea(burstDia);
  checks.push({ key: 'bursting', clause: R.cite('bursting'), demand: burstAs * 1e6, capacity: burstGiven * 1e6, unit: 'mm²', ratio: burstAs / burstGiven });

  const zones = zonesOf(points, Lg, burstZone, burstS, sAtU);
  for (const z of zones) {
    const zoneNeed = z.why === 'shear' ? z.need : endNeed;
    checks.push({ key: 'stirrupZone', clause: R.cite('stirrupZone'), demand: z.spacing * 1000, capacity: zoneNeed * 1000, unit: 'mm', ratio: z.spacing / zoneNeed });
  }

  const ht = d.h + o.haunch + o.slab / 2 - COVER;
  const w = Math.max(0.05, d.bw - 2 * COVER - stirrupDia / 1000);
  const shearCount = zones.filter((z) => z.why === 'shear').reduce((n, z) => n + z.count, 0);
  const burstCount = zones.filter((z) => z.why === 'bursting').reduce((n, z) => n + z.count, 0);
  bars.push({ role: 'stirrup', kind: 'stirrup', dia: stirrupDia, count: shearCount * (uLegs / 2), shape: B.uStirrup(w, ht, stirrupDia) });
  if (burstCount) bars.push({ role: 'bursting', kind: 'stirrup', dia: burstDia, count: burstCount * (uLegs / 2), spacing: burstS, shape: B.uStirrup(w, ht, burstDia) });

  if (!ec) {
    const hb = d.tb + d.bottomTaper[1];
    const confined = 1.5 * d.h, confS = 0.15;
    const confN = 2 * spreadCount(confined, confS);
    bars.push({ role: 'confinement', kind: 'hoop', dia: 10, count: confN, spacing: confS, shape: B.hoop(d.bb - 2 * COVER - 0.01, Math.max(0.05, hb - 2 * COVER), 10) });
    checks.push({ key: 'confinement', clause: R.cite('confinement'), demand: confS * 1000, capacity: 150, unit: 'mm', ratio: 1 });
  }

  const endAs = (ds.endSteel ?? 8) * 1e-4;
  if (endAs > 0) {
    const n = barCount(endAs, 16, 2);
    const len = Math.min(Lg / 2, o.overhang + (ds.bearingLength ?? 0.3) + R.development(16, fy, o.fc));
    bars.push({ role: 'endBottom', kind: 'support', dia: 16, count: 2 * n, shape: B.straight(len - COVER, 16) });
  }

  if (c.bottomSteel) {
    const n = barCount(c.bottomSteel, 16, 2);
    bars.push({ role: 'robustness', kind: 'continuous', dia: 16, count: n, shape: B.straight(Lg - 2 * COVER, 16) });
    checks.push({ key: 'robustness', clause: R.cite('robustness'), demand: c.bottomSteel * 1e6, capacity: n * barArea(16) * 1e6, unit: 'mm²', ratio: c.bottomSteel / (n * barArea(16)) });
  }

  const tTop = Math.max(0, ...c.stations.map((s) => s.transfer.top));
  let topAs = 0;
  if (tTop > 0) {
    const worst = c.stations.reduce((p, q) => (q.transfer.top > p.transfer.top ? q : p));
    const depth = (d.h * worst.transfer.top) / Math.max(1e-9, worst.transfer.top - worst.transfer.bot);
    const tension = 0.5 * worst.transfer.top * Math.min(depth, d.h) * d.bt;
    topAs = tension / (ec ? 200 : Math.min(0.5 * fy, 207));
  }
  const topN = barCount(topAs, 16, 4);
  bars.push({ role: 'topFlange', kind: 'continuous', dia: 16, count: topN, shape: B.straight(Lg - 2 * COVER, 16, true) });
  checks.push({ key: 'transferTop', clause: R.cite('transferTop'), demand: topAs * 1e6, capacity: topN * barArea(16) * 1e6, unit: 'mm²', ratio: topAs / (topN * barArea(16)) });

  const de = d.h - 0.1;
  const skin = R.skin(d.bw, d.h, de, o.fc, fy, false);
  if (skin && skin.perMetre > 0) {
    const want = skin.perMetre * (de / 2);
    let sk = Math.min(skin.smax, 0.3), per = Math.ceil(de / 2 / sk - 1e-9), skinDia = 10;
    for (let i = 0; i < 40; i++) {
      const fit = [10, 12, 16, 20].find((x) => per * barArea(x) >= want);
      if (fit) { skinDia = fit; break; }
      sk = Math.max(0.1, sk - 0.025); per = Math.ceil(de / 2 / sk - 1e-9); skinDia = 20;
    }
    bars.push({ role: 'skin', kind: 'continuous', dia: skinDia, count: 2 * per, spacing: sk, shape: B.straight(Lg - 2 * COVER, skinDia) });
    checks.push({ key: 'skin', clause: R.cite('skin'), demand: want * 1e6, capacity: per * barArea(skinDia) * 1e6, unit: 'mm²', ratio: want / (per * barArea(skinDia)) });
  }
  if (!need.length) notes.push('bridge.rebar.note.noShear');
  return {
    key: o.key, kind: 'girder', family: 'beam', where: o.where, section: { b: d.bb, h: d.h }, length: Lg,
    checks, bars, notes,
    zones: zones.map((z) => ({ from: z.from, to: z.to, spacing: z.spacing, dia: z.why === 'bursting' ? burstDia : stirrupDia, legs: uLegs, why: z.why })),
  };
}

/** The height of the strands' centroid at the girder's end, m: where the splitting tie's `a` is measured from. */
function ypsOf(p: PrestressSpec): number {
  const rows = p.rows.reduce((n, r) => n + r.count, 0), hc = p.harped.count;
  const total = rows + hc;
  if (!total) return 0.05;
  return (p.rows.reduce((n, r) => n + r.count * r.y, 0) + hc * p.harped.yEnd) / total;
}

interface Zone { from: number; to: number; spacing: number; need: number; count: number; why: 'bursting' | 'shear' }

/**
 * Stirrup zones over a girder of `Lg`: the anchorage zone at each end, then zones whose spacing
 * is the least each part of the girder needs, rounded down to 25 mm and merged until there are no
 * more than four on each half.
 */
function zonesOf(points: Array<{ u: number; s: number }>, Lg: number, burst: number, burstS: number, sAt: (u: number) => number): Zone[] {
  const half = (from: number, to: number): Zone[] => {
    const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.25));
    const cells: Zone[] = [];
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const inside = points.filter((p) => p.u >= lo - 1e-9 && p.u <= hi + 1e-9).map((p) => p.s);
      const need = Math.min(sAt((a + b) / 2), sAt(a), sAt(b), ...inside);
      const spacing = Math.min(0.6, roundSpacing(need, 0.05));
      const last = cells[cells.length - 1];
      if (last && Math.abs(last.spacing - spacing) < 1e-9) { last.to = b; last.need = Math.min(last.need, need); }
      else cells.push({ from: a, to: b, spacing, need, count: 0, why: 'shear' });
    }
    while (cells.length > 4) {
      let k = 0;
      for (let i = 1; i < cells.length; i++) if (Math.abs(cells[i]!.to - cells[i]!.from) < Math.abs(cells[k]!.to - cells[k]!.from)) k = i;
      const other = k === 0 ? 1 : k === cells.length - 1 ? k - 1 : cells[k - 1]!.spacing < cells[k + 1]!.spacing ? k - 1 : k + 1;
      const a = cells[Math.min(k, other)]!, b = cells[Math.max(k, other)]!;
      const merged: Zone = { from: a.from, to: b.to, spacing: Math.min(a.spacing, b.spacing), need: Math.min(a.need, b.need), count: 0, why: 'shear' };
      cells.splice(Math.min(k, other), 2, merged);
    }
    return cells;
  };
  const mid = Lg / 2;
  const burstTo = Math.min(burst, mid);
  const startZ: Zone = { from: 0, to: burstTo, spacing: burstS, need: burstS, count: 0, why: 'bursting' };
  const endZ: Zone = { from: Lg - burstTo, to: Lg, spacing: burstS, need: burstS, count: 0, why: 'bursting' };
  const left = half(burstTo, mid), right = half(Lg - burstTo, mid).map((z) => ({ ...z, from: Math.min(z.from, z.to), to: Math.max(z.from, z.to) })).reverse();
  const all = [startZ, ...left, ...right, endZ];
  for (const z of all) z.count = spaces(Math.abs(z.to - z.from), z.spacing);
  endZ.count += 1;
  return all;
}

/** The stirrups a zone `length` long takes at no more than `spacing`, one per space; the girder's last one closes its end zone. */
const spaces = (length: number, spacing: number) => Math.max(1, Math.ceil(length / spacing - 1e-9));
/** The stirrups at `spacing` that lie within `length` of the girder's end. */
const within = (length: number, spacing: number) => Math.max(1, Math.floor(length / spacing + 1e-9));
