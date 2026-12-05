/**
 * The bearings and what they stand on, from the bearings' reactions, horizontal forces and
 * movements the bridge's analysis gives:
 *
 *   bearing schedule        each bearing's service and factored vertical loads, its horizontal
 *                           force and its movement (uniform temperature by 1.2 and the deck's
 *                           shrinkage, with braking), as a manufacturer is asked for them
 *   elastomeric bearings    steel-reinforced pads by Method A (14.7.6): σs ≤ 7.0 MPa and ≤ 1.0·G·S,
 *                           hrt ≥ 2·Δs (14.7.6.3.4), total height ≤ the plan's least side / 3
 *                           (14.7.6.3.6); their shear stiffness against the one the model used
 *   pedestals               the concrete block under each bearing, its bearing resistance
 *                           φ·0.85·f'c·A1·m with φ 0.70 (5.7.5, 5.5.4.2), hoops and dowels
 *   seat width              N = (200 + 0.0017·L + 0.0067·H)(1 + 0.000125·S²) mm (4.7.4.4)
 */
import type { BridgeResults } from '../analysis';
import { CONCRETE_ALPHA, temperatureRange } from '../codes';
import { girderDims, type BridgeSpec, type RebarSpec } from '../spec';
import { development } from './rc';
import { hoop, straight } from './bars';
import type { RebarCheck, RebarElement } from './types';

export interface BearingRow {
  support: number; line: number; kind: BridgeSpec['supports'][number]['bearing'];
  /** Bearings at this line and support, and per bearing: service vertical load (permanent, with the live load's largest and least), Strength I vertical, horizontal force under Strength I, kN; movement, mm. */
  count: number;
  permanent: number; serviceMax: number; serviceMin: number; strength: number; horizontal: number; movement: number;
  /** A steel-reinforced elastomeric pad, when the bearing is one. */
  /** The bearing members, to select them. */
  members: number[];
  pad?: { L: number; W: number; layers: number; hri: number; shims: number; height: number; S: number; stress: number; allow: number; stiffness: number; modelStiffness: number };
  checks: RebarCheck[];
}

const HRI = 0.012, SHIM = 0.003;

export function bearingSchedule(spec: BridgeSpec, res: BridgeResults, r: RebarSpec): BearingRow[] {
  const range = temperatureRange(spec.loads.climate, spec.loads.setTemp);
  const G = r.elastomerG;
  return res.bearings.map((b): BearingRow => {
    const n = Math.max(1, b.members.length), sp = spec.supports[b.support]!;
    const permanent = (b.dead + b.dw) / n;
    const serviceMax = permanent + Math.max(0, b.ll.max) / n, serviceMin = permanent + Math.min(0, b.ll.min) / n;
    const strength = (1.25 * b.dead + 1.5 * b.dw + 1.75 * Math.max(0, b.ll.max)) / n;
    const horizontal = (1.75 * b.br.h + 0.5 * b.tu.h * Math.max(range.rise, range.fall)) / n;
    const fromFixed = b.tu.move / CONCRETE_ALPHA;
  const movement = (Math.max(GAMMA_TU * b.tu.move * range.rise, GAMMA_TU * b.tu.move * range.fall + SHRINKAGE * fromFixed) + b.br.move) * 1000;
    const row: BearingRow = { support: b.support, line: b.line, kind: sp.bearing, count: n, members: b.members, permanent, serviceMax, serviceMin, strength, horizontal, movement, checks: [] };
    if (serviceMin < 0) row.checks.push({ key: 'uplift', clause: '14.8.1', demand: -serviceMin, capacity: 0, unit: 'kN', ratio: Infinity });
    if (sp.bearing === 'elastomeric') {
      row.pad = padFor(spec, serviceMax, movement / 1000, G, sp.bearingK, row.checks);
      row.horizontal = Math.max(row.horizontal, row.pad.stiffness * (movement / 1000));
    } else if (sp.bearing !== 'fixed') {
      row.horizontal = Math.max(row.horizontal, SLIDING_FRICTION * permanent);
    }
    return row;
  }).sort((a, b) => a.support - b.support || a.line - b.line);
}

/** γTU for deformations under Service I (Table 3.4.1-1); and the shrinkage strain of 5.4.2.3.1 after a year of drying, which shortens the deck towards its fixed point as a fall in temperature does. */
const GAMMA_TU = 1.2, SHRINKAGE = 0.0005;

/** Friction of a sliding (PTFE on stainless steel) bearing the substructure takes, 14.7.2.5. */
const SLIDING_FRICTION = 0.06;

function padFor(spec: BridgeSpec, load: number, shear: number, G: number, modelK: number, checks: RebarCheck[]): NonNullable<BearingRow['pad']> {
  const W = spec.deck.type === 'girders' ? Math.min(0.6, Math.max(0.2, girderDims(spec.deck).bb - 0.05)) : spec.deck.type === 'box' ? 0.6 : 0.4;
  let L = 0.15, S = 0, stress = 0, allow = 0;
  for (; L <= 0.8 + 1e-9; L += 0.025) {
    S = (L * W) / (2 * HRI * (L + W));
    stress = load / 1000 / (L * W);
    allow = Math.min(7.0, G * S);
    if (stress <= allow) break;
  }
  L = Math.min(L, 0.8);
  const layers = Math.max(2, Math.ceil((2 * shear) / HRI - 1e-9));
  const hrt = layers * HRI, height = hrt + (layers + 1) * SHIM;
  const stiffness = (G * 1000 * L * W) / hrt;
  checks.push(
    { key: 'padStress', clause: '14.7.6.3.2', demand: stress, capacity: allow, unit: 'MPa', ratio: stress / allow },
    { key: 'padShear', clause: '14.7.6.3.4', demand: 2 * shear * 1000, capacity: hrt * 1000, unit: 'mm', ratio: (2 * shear) / hrt },
    { key: 'padStability', clause: '14.7.6.3.6', demand: height * 1000, capacity: (Math.min(L, W) / 3) * 1000, unit: 'mm', ratio: height / (Math.min(L, W) / 3) },
    { key: 'padStiffness', clause: '14.6.3.1', demand: stiffness, capacity: modelK, unit: '', ratio: Math.abs(stiffness / Math.max(1e-9, modelK) - 1) > 0.25 ? 1.01 : 0.5 },
  );
  return { L, W, layers, hri: HRI, shims: layers + 1, height, S, stress, allow, stiffness, modelStiffness: modelK };
}

/** The pedestal under each bearing: the bearing's plan plus 75 mm round it, 0.20 m tall, its bearing resistance, hoops and dowels. */
export function pedestalRebar(spec: BridgeSpec, rows: BearingRow[], r: RebarSpec): RebarElement[] {
  const fc = spec.deck.fcDeck, fy = spec.design.fy, h = 0.2;
  return rows.map((row) => {
    const plan = row.pad ? { L: row.pad.L, W: row.pad.W } : (() => {
      let a = 0.3;
      while (a < 1.5 && 0.7 * 0.85 * fc * a * a * Math.min(2, (a + 0.15) / a) * 1000 < row.strength) a += 0.025;
      return { L: a, W: a };
    })();
    const A1 = plan.L * plan.W, B = plan.W + 0.15, Lp = plan.L + 0.15, A2 = B * Lp;
    const m = Math.min(2, Math.sqrt(A2 / A1));
    const pr = 0.7 * 0.85 * fc * A1 * m * 1000;
    const verticals = 4 + 2 * Math.max(0, Math.floor((Lp - 2 * r.coverSub) / 0.15) - 1) + 2 * Math.max(0, Math.floor((B - 2 * r.coverSub) / 0.15) - 1);
    const hoops = Math.max(3, Math.floor((h - r.coverSub) / 0.075) + 1);
    const checks: RebarCheck[] = [{ key: 'pedestalBearing', clause: '5.7.5', demand: row.strength, capacity: pr, unit: 'kN', ratio: row.strength / pr }];
    return {
      key: `pedestal:${row.support}:${row.line}`, kind: 'pedestal' as const, family: 'column' as const, where: { support: row.support, line: row.line }, section: { b: B, h: Lp }, length: h,
      checks,
      bars: [
        { role: 'pedestalDowel', kind: 'dowel' as const, dia: 12, count: verticals * row.count, shape: straight(h - r.coverSub + development(12, fy, fc), 12, fy, fc) },
        { role: 'pedestalHoop', kind: 'hoop' as const, dia: 10, count: hoops * row.count, spacing: 0.075, shape: hoop(Lp - 2 * r.coverSub, B - 2 * r.coverSub, 10) },
      ],
      notes: [], members: row.members,
    };
  });
}

/** The seat width each support needs, and for a pier the one its cap gives each girder end. */
export function seatWidths(spec: BridgeSpec): Array<{ support: number; required: number; provided: number | null; check: RebarCheck | null }> {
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
    return { support: k, required, provided, check: provided === null ? null : { key: 'seatWidth', clause: '4.7.4.4', demand: required * 1000, capacity: provided * 1000, unit: 'mm', ratio: required / provided } };
  });
}
