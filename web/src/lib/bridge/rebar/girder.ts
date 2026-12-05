/**
 * A precast pretensioned girder's own reinforcement, CIRSOC 802 / AASHTO LRFD 2012:
 *
 *   stirrups by zones     the spacing each shear section needs (5.8.3.4.3 with its Vci, Vcw and Vp),
 *                         within 5.8.2.5 and 5.8.2.7, from the girder's checks; their legs run up
 *                         into the deck as the interface shear asks (5.8.4)
 *   anchorage zone        splitting steel within h/4 of each end resisting 4 % of the force before
 *                         transfer at 140 MPa (5.10.10.1)
 *   confinement           Ø10 hoops at 150 mm over 1.5·h enclosing the bottom flange's strands (5.10.10.2)
 *   end bars              the bottom bars the longitudinal reinforcement check counted (5.8.3.5)
 *   top bars              the transfer tension carried at 0.5·fy ≤ 207 MPa (Table 5.9.4.1.2-1)
 *   skin                  each face over de/2 where de > 900 mm (5.7.3.4)
 */
import type { GirderCheck } from '../checks';
import type { IDims } from '../girders';
import { totalStrandArea } from '../prestress';
import type { DesignSpec, PrestressSpec } from '../spec';
import { barArea, barCount, development, roundSpacing } from './rc';
import { hoop, spreadCount, straight, uStirrup } from './bars';
import type { RebarBar, RebarCheck, RebarElement, Where } from './types';

export interface GirderInput {
  key: string; where: Where;
  dims: IDims;
  prestress: PrestressSpec; design: DesignSpec;
  /** The slab and the haunch the stirrups reach into, m. */
  slab: number; haunch: number;
  fc: number;
  /** Past the bearings' centres at each end, m. */
  overhang: number;
  check: GirderCheck;
}

/** Clear cover of a precast girder's bars, m (5.12.3: precast, 25 to 40 mm). */
const COVER = 0.035;

export function girderRebar(o: GirderInput): RebarElement {
  const d = o.dims, ds = o.design, c = o.check, fy = ds.fy;
  const L = c.length, Lg = L + 2 * o.overhang;
  const legs = Math.max(2, ds.stirrupLegs), dia = ds.stirrupBar;
  const checks: RebarCheck[] = [];
  const bars: RebarBar[] = [];
  const notes: string[] = [];

  const pi = c.losses ? c.losses.fpbt * totalStrandArea(o.prestress) * 1000 : 0;
  const burstAs = (0.04 * pi) / 1000 / 140;
  const burstZone = d.h / 4;
  const uLegs = 2 * Math.ceil(legs / 2);
  let burstDia = dia, burstS = 0.05, burstPlaced = 0;
  for (const bd of [dia, 16, 20, 25].filter((x) => x >= dia)) {
    const n = Math.max(2, Math.ceil(burstAs / (uLegs * barArea(bd)) - 1e-9));
    burstDia = bd; burstS = Math.max(0.05, Math.floor((burstZone / n) * 200) / 200); burstPlaced = placedOver(burstZone, burstS);
    if (burstPlaced * uLegs * barArea(bd) >= burstAs - 1e-12) break;
  }
  const burstGiven = burstPlaced * uLegs * barArea(burstDia);
  checks.push({ key: 'bursting', clause: '5.10.10.1', demand: burstAs * 1e6, capacity: burstGiven * 1e6, unit: 'mm²', ratio: burstAs / burstGiven });

  const need = c.stirrups ?? [];
  const sAt = (n: (typeof need)[number]) => Math.min(n.smax, n.least, n.vu / 0.9 > n.vcp ? n.perSpacing / (n.vu / 0.9 - n.vcp) : Infinity, 0.6);
  const zones = zonesOf(need.map((n) => ({ u: n.x + o.overhang, s: sAt(n) })), Lg, burstZone, burstS, (u) => {
    const x = u - o.overhang;
    const near = need.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a), need[0] ?? { x: 0, vu: 0, vcp: 0, perSpacing: 0, smax: 0.6, least: 0.6 });
    return sAt(near);
  });
  for (const z of zones) {
    if (z.why === 'shear') checks.push({ key: 'stirrupZone', clause: '5.8.2.5, 5.8.2.7, 5.8.3.4.3', demand: z.spacing * 1000, capacity: z.need * 1000, unit: 'mm', ratio: z.spacing / z.need });
  }

  const ht = d.h + o.haunch + o.slab / 2 - COVER;
  const w = Math.max(0.05, d.bw - 2 * COVER - dia / 1000);
  const stirrup = uStirrup(w, ht, dia);
  const shearCount = zones.filter((z) => z.why === 'shear').reduce((n, z) => n + z.count, 0);
  const burstCount = zones.filter((z) => z.why === 'bursting').reduce((n, z) => n + z.count, 0);
  bars.push({ role: 'stirrup', kind: 'stirrup', dia, count: shearCount * (uLegs / 2), shape: stirrup });
  if (burstCount) bars.push({ role: 'bursting', kind: 'stirrup', dia: burstDia, count: burstCount * (uLegs / 2), spacing: burstS, shape: uStirrup(w, ht, burstDia) });

  const hb = d.tb + d.bottomTaper[1];
  const confined = 1.5 * d.h, confS = 0.15;
  const confN = 2 * spreadCount(confined, confS);
  bars.push({ role: 'confinement', kind: 'hoop', dia: 10, count: confN, spacing: confS, shape: hoop(d.bb - 2 * COVER - 0.01, Math.max(0.05, hb - 2 * COVER), 10) });
  checks.push({ key: 'confinement', clause: '5.10.10.2', demand: confS * 1000, capacity: 150, unit: 'mm', ratio: 1 });

  const endAs = (ds.endSteel ?? 8) * 1e-4;
  if (endAs > 0) {
    const n = barCount(endAs, 16, 2);
    const len = Math.min(Lg / 2, o.overhang + (ds.bearingLength ?? 0.3) + development(16, fy, o.fc));
    bars.push({ role: 'endBottom', kind: 'support', dia: 16, count: 2 * n, shape: straight(len - COVER, 16, fy, o.fc) });
  }

  const tTop = Math.max(0, ...c.stations.map((s) => s.transfer.top));
  let topAs = 0;
  if (tTop > 0) {
    const worst = c.stations.reduce((a, b) => (b.transfer.top > a.transfer.top ? b : a));
    const depth = (d.h * worst.transfer.top) / Math.max(1e-9, worst.transfer.top - worst.transfer.bot);
    const tension = 0.5 * worst.transfer.top * Math.min(depth, d.h) * d.bt;
    topAs = tension / Math.min(0.5 * fy, 207);
  }
  const topN = barCount(topAs, 16, 4);
  bars.push({ role: 'topFlange', kind: 'continuous', dia: 16, count: topN, shape: straight(Lg - 2 * COVER, 16, fy, o.fc) });
  checks.push({ key: 'transferTop', clause: 'Tabla 5.9.4.1.2-1', demand: topAs * 1e6, capacity: topN * barArea(16) * 1e6, unit: 'mm²', ratio: topAs / (topN * barArea(16)) });

  const de = d.h - 0.1;
  if (de > 0.9) {
    const sk = Math.min(de / 6, 0.3), per = Math.ceil(de / 2 / sk - 1e-9);
    const need = 0.001 * (de * 1000 - 760) * (de / 2) * 1e-3;
    const skinDia = per * barArea(10) >= need ? 10 : 12;
    bars.push({ role: 'skin', kind: 'continuous', dia: skinDia, count: 2 * per, spacing: sk, shape: straight(Lg - 2 * COVER, skinDia, fy, o.fc) });
    checks.push({ key: 'skin', clause: '5.7.3.4', demand: need * 1e6, capacity: per * barArea(skinDia) * 1e6, unit: 'mm²', ratio: need / (per * barArea(skinDia)) });
  }
  if (!need.length) notes.push('bridge.rebar.note.noShear');
  return {
    key: o.key, kind: 'girder', family: 'beam', where: o.where, section: { b: d.bb, h: d.h }, length: Lg,
    checks, bars, notes,
    zones: zones.map((z) => ({ from: z.from, to: z.to, spacing: z.spacing, dia: z.why === 'bursting' ? burstDia : dia, legs, why: z.why })),
  };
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
  const startZ: Zone = { from: 0, to: burst, spacing: burstS, need: burstS, count: 0, why: 'bursting' };
  const endZ: Zone = { from: Lg - burst, to: Lg, spacing: burstS, need: burstS, count: 0, why: 'bursting' };
  const left = half(burst, mid), right = half(Lg - burst, mid).map((z) => ({ ...z, from: Math.min(z.from, z.to), to: Math.max(z.from, z.to) })).reverse();
  const all = [startZ, ...left, ...right, endZ];
  for (const z of all) z.count = placedOver(Math.abs(z.to - z.from), z.spacing);
  return all;
}

/** Stirrups a zone `length` long holds at `spacing`. */
const placedOver = (length: number, spacing: number) => Math.max(1, Math.round(length / spacing));
