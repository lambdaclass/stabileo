/**
 * What the precaster and the stressing crew are given:
 *
 *   strand schedule    per girder type: the rows with their strands, the sheathed ones and how far,
 *                      the harped group's ends and hold-down points, the force at the jack per
 *                      strand and in all, the elongation over the bed, the transfer length (AASHTO
 *                      60·db, 5.11.4.1; EN 1992-1-1 8.10.2.2), the concrete strength at release,
 *                      the losses and the cambers
 *   stressing record   for a post-tensioned deck: the tendons' profile above the soffit along the
 *                      bridge, their force after friction and set, at transfer and after all
 *                      losses, and each jack's elongation (5.9.5.2.2, friction μ·α + k·x)
 */
import type { GirderCheck } from '../checks';
import { STRAND_AREA, deckCentroid, totalLength, type BridgeCode, type BridgeSpec, type PrestressSpec } from '../spec';
import { concreteOf } from '../codes';
import { EP as EP_EC, transmissionLength } from '../ec2';
import { boxProps, rectProps } from '../girders';
import { jackElongation, tendonArea, tendonForce, tendonHeight } from '../tendons';

/** Strands' modulus, MPa: AASHTO 5.4.4.2; EN 1992-1-1 3.3.6(3). */
const epOf = (code: BridgeCode) => (code === 'eurocode' ? EP_EC : 197000);

export interface StrandSchedule {
  /** The girders (`key`s) it is for: girders with the same strands and length share one. */
  girders: string[];
  length: number;
  strand: number; area: number; count: number; aps: number;
  rows: Array<{ y: number; count: number; debonded: number; debondLength: number }>;
  harped: { count: number; yEnd: number; yHold: number; holdFromEnd: number } | null;
  jackStress: number; jackPerStrand: number; jackTotal: number;
  /** Over the girder's length; the bed's own length adds to it. */
  elongation: number;
  transferLength: number;
  fci: number; fc: number;
  losses: { es: number; lt: number; fpe: number } | null;
  camber: { transfer: number; erection: number; final?: number } | null;
}

/** `span` between the bearings and `overhang` past each: the hold-down points are set out from the girder's end. */
export function strandSchedule(key: string, p: PrestressSpec, span: number, overhang: number, check: GirderCheck, fci: number, fc: number, code: BridgeCode): StrandSchedule {
  const length = span + 2 * overhang;
  const area = STRAND_AREA[String(p.strand)] ?? 140e-6;
  const count = p.rows.reduce((n, r) => n + r.count, 0) + p.harped.count;
  const jackStress = p.jack * p.fpu;
  return {
    girders: [key], length, strand: p.strand, area, count, aps: count * area,
    rows: p.rows.map((r) => ({ y: r.y, count: r.count, debonded: r.debondCount, debondLength: r.debondLength })),
    harped: p.harped.count > 0 ? { count: p.harped.count, yEnd: p.harped.yEnd, yHold: p.harped.yHold, holdFromEnd: overhang + p.harped.hold * span } : null,
    jackStress, jackPerStrand: jackStress * area * 1000, jackTotal: jackStress * area * count * 1000,
    elongation: (jackStress * length) / epOf(code),
    transferLength: code === 'eurocode' ? transmissionLength(p.strand, check.losses?.fpt ?? jackStress, fci) : 60 * (p.strand / 1000),
    fci, fc,
    losses: check.losses ? { es: check.losses.es, lt: check.losses.lt, fpe: check.losses.fpe } : null,
    camber: check.camber,
  };
}

/** Schedules of girders alike merged into one, their girders listed. */
export function mergeStrandSchedules(all: StrandSchedule[]): StrandSchedule[] {
  const out = new Map<string, StrandSchedule>();
  for (const s of all) {
    const mm = (v: number | undefined) => (v === undefined ? null : Math.round(v * 1000));
    const sig = JSON.stringify({
      ...s, girders: [], length: Math.round(s.length * 100),
      losses: s.losses && { es: Math.round(s.losses.es), lt: Math.round(s.losses.lt), fpe: Math.round(s.losses.fpe) },
      camber: s.camber && { transfer: mm(s.camber.transfer), erection: mm(s.camber.erection), final: mm(s.camber.final) },
    });
    const hit = out.get(sig);
    if (hit) hit.girders.push(...s.girders);
    else out.set(sig, { ...s, girders: [...s.girders] });
  }
  return [...out.values()];
}

export interface StressingRecord {
  tendons: number; strands: number; strand: number; apsPerTendon: number;
  jackStress: number; jackForce: number;
  ends: 'start' | 'both';
  /** Each jack's elongation, m. */
  elongation: { start: number; end: number | null };
  setLength: number;
  /** Along the bridge: height of the tendons' centroid above the soffit, m, and the force per tendon, kN. */
  stations: Array<{ s: number; height: number; stressed: number; transfer: number; final: number }>;
}

export function stressingRecord(spec: BridgeSpec): StressingRecord | null {
  const t = spec.tendons, d = spec.deck;
  if (d.type === 'girders' || t.count <= 0) return null;
  const L = totalLength(spec);
  const s: number[] = [];
  let x0 = 0;
  for (const l of spec.spans) { for (let i = 0; i < 10; i++) s.push(x0 + (l * i) / 10); x0 += l; }
  s.push(L);
  const props = d.type === 'box' ? boxProps({ ...d.box, top: d.width }) : rectProps(d.width, d.slab);
  const yc = deckCentroid(d);
  let mean = 0;
  for (let i = 0; i <= 50; i++) mean += tendonHeight(t.profile, (L * i) / 50) / 51;
  const e = yc - mean;
  const f = tendonForce(t, s, (1 / props.a + (e * e) / props.ix) / 1000, concreteOf(spec.code).modulus(0.8 * d.fcDeck));
  const n = Math.max(1, t.count), aps = tendonArea(t) / n;
  return {
    tendons: t.count, strands: t.strands, strand: t.strand, apsPerTendon: aps,
    jackStress: t.jack * t.fpu, jackForce: t.jack * t.fpu * aps * 1000,
    ends: t.ends, elongation: jackElongation(t, s), setLength: f.setLength,
    stations: s.map((x, i) => ({ s: x, height: tendonHeight(t.profile, x), stressed: f.stressed[i]! / n, transfer: f.transfer[i]! / n, final: f.final[i]! / n })),
  };
}

