/**
 * The bearings and what they stand on, from the bearings' reactions, horizontal forces and
 * movements the bridge's analysis gives:
 *
 *   bearing schedule        each bearing's service and factored vertical loads, its horizontal
 *                           force and its movement, as a manufacturer is asked for them.
 *                           AASHTO: Service I and Strength I, movement from uniform temperature by
 *                           γTU 1.2 (Table 3.4.1-1) with the deck's shrinkage at one year (5.4.2.3.1),
 *                           and braking. Eurocode: characteristic and (6.10) values, movement from
 *                           the bearings' temperature ranges (EN 1991-1-5 6.1.3.3 Note 2) with the
 *                           deck's final shrinkage (EN 1992-1-1 3.1.4, Annex B), characteristic, the
 *                           bearing standard applying its own factors
 *   elastomeric bearings    AASHTO only: steel-reinforced pads by Method A (14.7.6): σs ≤ 7.0 MPa
 *                           and ≤ 1.0·G·S, hrt ≥ 2·Δs (14.7.6.3.4), total height ≤ the plan's least
 *                           side / 3 (14.7.6.3.6); their shear stiffness against the one the model
 *                           used. EN 1337-3 is not covered: the Eurocode schedule gives the loads and
 *                           movements a manufacturer sizes the pad for
 *   pedestals               the concrete block under each bearing, its bearing resistance
 *                           (AASHTO 5.7.5: φ·0.85·f'c·A1·m, φ 0.70; EN 1992-1-1 6.7: A0·fcd·√(A1/A0)
 *                           ≤ 3·fcd·A0), hoops and dowels
 *   seat width              AASHTO 4.7.4.4: N = (200 + 0.0017·L + 0.0067·H)(1 + 0.000125·S²) mm;
 *                           none under the Eurocode, whose seat lengths are EN 1998-2's
 */
import type { BridgeResults } from '../analysis';
import { bridgeTemperature, concreteOf } from '../codes';
import { creepShrinkage } from '../ec2';
import { girderDims, type BridgeSpec, type RebarSpec } from '../spec';
import { barsOf } from './bars';
import { rcRules } from './rules';
import type { RebarCheck, RebarElement } from './types';

export interface BearingRow {
  support: number; line: number; kind: BridgeSpec['supports'][number]['bearing'];
  /** Bearings at this line and support, and per bearing: service vertical load (permanent, with the live load's largest and least), factored vertical, factored horizontal force, kN; movement, mm. */
  count: number;
  permanent: number; serviceMax: number; serviceMin: number; strength: number; horizontal: number; movement: number;
  /** The bearing members, to select them. */
  members: number[];
  /** A steel-reinforced elastomeric pad, when the bearing is one and the code's pads are covered. */
  pad?: { L: number; W: number; layers: number; hri: number; shims: number; height: number; S: number; stress: number; allow: number; stiffness: number; modelStiffness: number };
  checks: RebarCheck[];
}

const HRI = 0.012, SHIM = 0.003;

/** AASHTO: γTU for deformations under Service I (Table 3.4.1-1); and the shrinkage strain of 5.4.2.3.1 after a year of drying, which shortens the deck towards its fixed point as a fall in temperature does. */
const GAMMA_TU = 1.2, SHRINKAGE = 0.0005;

/** Friction of a sliding (PTFE on stainless steel) bearing the substructure takes, AASHTO 14.7.2.5. */
const SLIDING_FRICTION = 0.06;

export function bearingSchedule(spec: BridgeSpec, res: BridgeResults, r: RebarSpec): BearingRow[] {
  const t = bridgeTemperature(spec), ec = spec.code === 'eurocode', R = rcRules(spec.code);
  const alpha = concreteOf(spec.code).alpha;
  const h0 = (spec.deck.type === 'box' ? spec.deck.box.tTop : spec.deck.slab) * 1000;
  const shrink = ec ? creepShrinkage(spec.deck.fcDeck, 70, h0, 28).eps : SHRINKAGE;
  const G = r.elastomerG;
  return res.bearings.map((b): BearingRow => {
    const n = Math.max(1, b.members.length), sp = spec.supports[b.support]!;
    const permanent = (b.dead + b.dw) / n;
    const serviceMax = permanent + Math.max(0, b.ll.max) / n, serviceMin = permanent + Math.min(0, b.ll.min) / n;
    const fromFixed = b.tu.move / alpha;
    const strength = ec ? (1.35 * (b.dead + b.dw) + 1.35 * Math.max(0, b.ll.max)) / n : (1.25 * b.dead + 1.5 * b.dw + 1.75 * Math.max(0, b.ll.max)) / n;
    const tuH = b.tu.h * Math.max(t.rise, t.fall);
    const horizontal = (ec ? Math.max(1.35 * b.br.h + 1.5 * 0.6 * tuH, 1.5 * tuH) : 1.75 * b.br.h + 0.5 * tuH) / n;
    const movement = ec
      ? (Math.max(b.tu.move * t.bearingRise, b.tu.move * t.bearingFall + shrink * fromFixed) + b.br.move) * 1000
      : (Math.max(GAMMA_TU * b.tu.move * t.rise, GAMMA_TU * b.tu.move * t.fall + SHRINKAGE * fromFixed) + b.br.move) * 1000;
    const row: BearingRow = { support: b.support, line: b.line, kind: sp.bearing, count: n, members: b.members, permanent, serviceMax, serviceMin, strength, horizontal, movement, checks: [] };
    if (serviceMin < 0) row.checks.push({ key: 'uplift', clause: R.cite('uplift'), demand: -serviceMin, capacity: 0, unit: 'kN', ratio: Infinity });
    if (sp.bearing === 'elastomeric' && !ec) {
      row.pad = padFor(spec, serviceMax, movement / 1000, G, sp.bearingK, row.checks, R.cite('pad'));
      row.horizontal = Math.max(row.horizontal, row.pad.stiffness * (movement / 1000));
    } else if (sp.bearing !== 'fixed' && sp.bearing !== 'elastomeric' && !ec) {
      row.horizontal = Math.max(row.horizontal, SLIDING_FRICTION * permanent);
    }
    return row;
  }).sort((a, b) => a.support - b.support || a.line - b.line);
}

function padFor(spec: BridgeSpec, load: number, shear: number, G: number, modelK: number, checks: RebarCheck[], clause: string): NonNullable<BearingRow['pad']> {
  const W = spec.deck.type === 'girders' ? Math.min(0.6, Math.max(0.2, girderDims(spec.deck).bb - 0.05)) : spec.deck.type === 'box' ? 0.6 : 0.4;
  const layers = Math.max(2, Math.ceil((2 * shear) / HRI - 1e-9));
  const hrt = layers * HRI, height = hrt + (layers + 1) * SHIM;
  let L = 0.15, S = 0, stress = 0, allow = 0;
  for (; L <= 0.8 + 1e-9; L += 0.025) {
    S = (L * W) / (2 * HRI * (L + W));
    stress = load / 1000 / (L * W);
    allow = Math.min(7.0, G * S);
    if (stress <= allow && (height <= L / 3 || height > W / 3)) break;
  }
  L = Math.min(L, 0.8);
  const stiffness = (G * 1000 * L * W) / hrt;
  const art = (a: string) => clause.replace('14.7.6', a);
  checks.push(
    { key: 'padStress', clause: art('14.7.6.3.2'), demand: stress, capacity: allow, unit: 'MPa', ratio: stress / allow },
    { key: 'padShear', clause: art('14.7.6.3.4'), demand: 2 * shear * 1000, capacity: hrt * 1000, unit: 'mm', ratio: (2 * shear) / hrt },
    { key: 'padStability', clause: art('14.7.6.3.6'), demand: height * 1000, capacity: (Math.min(L, W) / 3) * 1000, unit: 'mm', ratio: height / (Math.min(L, W) / 3) },
    { key: 'padStiffness', clause: art('14.6.3.1'), demand: stiffness, capacity: modelK, unit: '', ratio: Math.abs(stiffness / Math.max(1e-9, modelK) - 1) > 0.25 ? 1.01 : 0.5 },
  );
  return { L, W, layers, hri: HRI, shims: layers + 1, height, S, stress, allow, stiffness, modelStiffness: modelK };
}

/** The pedestal under each bearing: the bearing's plan plus 75 mm round it, 0.20 m tall, its bearing resistance, hoops and dowels. */
export function pedestalRebar(spec: BridgeSpec, rows: BearingRow[], r: RebarSpec): RebarElement[] {
  const fc = spec.deck.fcDeck, fy = spec.design.fy, h = 0.2, R = rcRules(spec.code), B = barsOf(R, fy, fc);
  return rows.map((row) => {
    const plan = row.pad ? { L: row.pad.L, W: row.pad.W } : (() => {
      let a = 0.3;
      while (a < 1.5 && R.bearing(a * a, (a + 0.15) ** 2, fc) < row.strength) a += 0.025;
      return { L: a, W: a };
    })();
    const A1 = plan.L * plan.W, Bw = plan.W + 0.15, Lp = plan.L + 0.15, A2 = Bw * Lp;
    const pr = R.bearing(A1, A2, fc);
    const c = r.coverSub, alongL = Math.max(0, Math.floor((Lp - 2 * c) / 0.15) - 1), alongB = Math.max(0, Math.floor((Bw - 2 * c) / 0.15) - 1);
    const dots: Array<[number, number]> = [[c, c], [Bw - c, c], [c, Lp - c], [Bw - c, Lp - c]];
    for (let i = 1; i <= alongL; i++) { const y = c + ((Lp - 2 * c) * i) / (alongL + 1); dots.push([c, y], [Bw - c, y]); }
    for (let i = 1; i <= alongB; i++) { const x = c + ((Bw - 2 * c) * i) / (alongB + 1); dots.push([x, c], [x, Lp - c]); }
    const verticals = dots.length;
    const hoops = Math.max(3, Math.floor((h - r.coverSub) / 0.075) + 1);
    const checks: RebarCheck[] = [{ key: 'pedestalBearing', clause: R.cite('bearing'), demand: row.strength, capacity: pr, unit: 'kN', ratio: row.strength / pr }];
    const notes = R.code === 'eurocode' && row.kind === 'elastomeric' ? ['bridge.rebar.note.padEC'] : [];
    return {
      key: `pedestal:${row.support}:${row.line}`, kind: 'pedestal' as const, family: 'column' as const, where: { support: row.support, line: row.line }, section: { b: Bw, h: Lp }, length: h,
      checks,
      bars: [
        { role: 'pedestalDowel', kind: 'dowel' as const, dia: 12, count: verticals * row.count, shape: B.straight(h - r.coverSub + R.development(12, fy, fc), 12) },
        { role: 'pedestalHoop', kind: 'hoop' as const, dia: 10, count: hoops * row.count, spacing: 0.075, shape: B.hoop(Lp - 2 * r.coverSub, Bw - 2 * r.coverSub, 10) },
      ],
      notes, members: row.members, dots,
    };
  });
}

/** The seat width each support needs (AASHTO 4.7.4.4), and for a pier the one its cap gives each girder end; none under the Eurocode. */
export function seatWidths(spec: BridgeSpec): Array<{ support: number; required: number; provided: number | null; check: RebarCheck | null }> {
  if (spec.code === 'eurocode') return [];
  const R = rcRules(spec.code);
  const pierHeights = spec.supports.filter((s) => s.kind === 'pier').map((s) => s.pier.height);
  const avgH = pierHeights.length ? pierHeights.reduce((a, b) => a + b, 0) / pierHeights.length : 0;
  const last = spec.supports.length - 1;
  const joints = spec.supports.map((s, k) => k === 0 || k === last || !s.continuous).map((j, k) => (j ? k : -1)).filter((k) => k >= 0);
  const between = (a: number, b: number) => spec.spans.slice(a, b).reduce((x, y) => x + y, 0);
  const unitOf = (k: number) => {
    const before = [...joints].reverse().find((j) => j < k), after = joints.find((j) => j > k);
    if (joints.includes(k)) return Math.max(before === undefined ? 0 : between(before, k), after === undefined ? 0 : between(k, after));
    return between(before ?? 0, after ?? last);
  };
  return spec.supports.map((s, k) => {
    const L = unitOf(k) * 1000, H = (s.kind === 'pier' ? s.pier.height : avgH) * 1000;
    const required = ((200 + 0.0017 * L + 0.0067 * H) * (1 + 0.000125 * s.skew ** 2)) / 1000;
    const provided = s.kind === 'pier' && (spec.deck.type === 'girders' || !s.continuous) ? s.pier.capWidth / 2 - 0.125 : null;
    return { support: k, required, provided, check: provided === null ? null : { key: 'seatWidth', clause: R.cite('seat'), demand: required * 1000, capacity: provided * 1000, unit: 'mm', ratio: required / provided } };
  });
}
