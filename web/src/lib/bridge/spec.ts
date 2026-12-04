/**
 * A bridge as the engineer describes it: the axis, the spans and what stands under each support,
 * the deck section, the strands of the precast girders, the loads and the design data. The
 * analysis model is generated from it (`generate.ts`) and it travels with the project in the
 * model's `bridge` group (`apply.ts`).
 */
import { planFromVertices, type Alignment, type PlanVertex } from './alignment';
import { DEFAULT_CUSTOM_I, GIRDER_CATALOG, boxProps, iProps, strandSlots, type BoxDims, type IDims } from './girders';
import { defaultProfile, defaultTendons, type TendonSpec } from './tendons';

export type BridgeCode = 'cirsoc801' | 'aashto';
export type DeckType = 'girders' | 'slab' | 'box';
export type BearingKind = 'fixed' | 'guided' | 'free' | 'elastomeric';

export interface PierSpec { height: number; columns: number; columnB: number; columnH: number; capDepth: number; capWidth: number }

export interface SupportSpec {
  kind: 'abutment' | 'pier';
  /** Angle of the support line to the normal of the axis, degrees. */
  skew: number;
  bearing: BearingKind;
  /** Piers: the deck runs continuous over it (girders made continuous at the composite stage). */
  continuous: boolean;
  pier: PierSpec;
  /** Shear stiffness of one elastomeric bearing, kN/m. */
  bearingK: number;
}

export interface DeckSpec {
  type: DeckType;
  /** Out to out, m. */
  width: number;
  barrierLeft: number; barrierRight: number;
  sidewalkLeft: number; sidewalkRight: number;
  /** Deck slab thickness; for a slab bridge, its depth. */
  slab: number;
  haunch: number;
  girderCount: number;
  girderSpacing: number;
  /** A catalogue name (`GIRDER_CATALOG`) or 'custom'. */
  girderType: string;
  custom: IDims;
  box: Omit<BoxDims, 'top'>;
  /** Cross-beams inside each span, besides those over the supports. */
  diaphragms: number;
  diaphragmThickness: number;
  fcGirder: number; fciGirder: number; fcDeck: number;
}

export interface StrandRow { y: number; count: number; debondCount: number; debondLength: number }

export interface PrestressSpec {
  /** Strand diameter, mm: 12.7 or 15.2. */
  strand: number;
  fpu: number;
  /** Stress before transfer over fpu (CIRSOC 802 Tabla 5.9.3-1: up to 0.75 for low relaxation). */
  jack: number;
  rows: StrandRow[];
  harped: { count: number; yEnd: number; yHold: number; hold: number };
  humidity: number;
  corrosion: 'moderate' | 'severe';
  /** Bonded reinforcement in the top flange sized for the transfer tension (CIRSOC 802 Tabla 5.9.4.1.2-1). */
  topSteel: boolean;
}

export interface LoadSpec {
  /** Wearing surface thickness, m (22 kN/m³). */
  wearing: number;
  /** Weight of each barrier, kN/m. */
  barrier: number;
  /** Utilities and other superimposed dead load, kN/m². */
  utilities: number;
  /** Pedestrian load on sidewalks, kN/m² (CIRSOC 801 3.6.1.6: 3.6). */
  pedestrian: number;
  /** Average daily truck traffic in one direction (CIRSOC 801 C3.6.1.1.2 reduction). */
  adtt: number;
  /** Climate for the temperature range (CIRSOC 801 Tabla 3.12.2.1-1) and the temperature the deck is set at, °C. */
  climate: 'moderate' | 'cold';
  setTemp: number;
  /** Braking on every design lane (3.6.4). */
  braking: boolean;
}

export interface DesignSpec {
  /** Stirrups: legs, bar diameter (mm) and spacing (m). */
  stirrupLegs: number; stirrupBar: number; stirrupSpacing: number;
  fy: number;
  /** Deck longitudinal steel over continuous piers, cm² per metre of width. */
  deckSteelNeg: number;
  /** Slab and box decks without tendons: longitudinal steel at the bottom and the top, cm² per metre of width. */
  slabSteelBottom: number; slabSteelTop: number;
}

export interface BridgeSpec {
  version: 1;
  code: BridgeCode;
  alignment: Alignment;
  spans: number[];
  supports: SupportSpec[];
  deck: DeckSpec;
  prestress: PrestressSpec;
  loads: LoadSpec;
  design: DesignSpec;
  /** Post-tensioning of a slab or box deck; none on girder decks. */
  tendons: TendonSpec;
  /** Elements along each span. */
  perSpan: number;
}

export const STRAND_AREA: Readonly<Record<string, number>> = Object.freeze({ '12.7': 98.7e-6, '15.2': 140e-6 });

const pier = (): PierSpec => ({ height: 6, columns: 2, columnB: 1, columnH: 1, capDepth: 1.2, capWidth: 1.4 });
const support = (kind: SupportSpec['kind'], bearing: BearingKind): SupportSpec => ({ kind, skew: 0, bearing, continuous: true, pier: pier(), bearingK: 2000 });

export function defaultBridgeSpec(): BridgeSpec {
  const spec: BridgeSpec = {
    version: 1,
    code: 'cirsoc801',
    alignment: { x0: 0, y0: 0, bearing: 0, chainage: 0, plan: [{ kind: 'tangent', length: 60 }], profile: [{ s: 0, z: 0, curve: 0 }, { s: 60, z: 0, curve: 0 }], vertices: [{ x: 0, y: 0, r: 0 }, { x: 60, y: 0, r: 0 }] },
    spans: [30, 30],
    supports: [support('abutment', 'free'), support('pier', 'fixed'), support('abutment', 'free')],
    deck: {
      type: 'girders', width: 11, barrierLeft: 0.45, barrierRight: 0.45, sidewalkLeft: 0, sidewalkRight: 0,
      slab: 0.2, haunch: 0.05, girderCount: 5, girderSpacing: 2.4, girderType: 'AASHTO IV', custom: { ...DEFAULT_CUSTOM_I },
      box: { h: 2, bottom: 5, tTop: 0.25, tBottom: 0.22, tWeb: 0.45, tTip: 0.2 },
      diaphragms: 1, diaphragmThickness: 0.25, fcGirder: 45, fciGirder: 35, fcDeck: 30,
    },
    prestress: {
      strand: 15.2, fpu: 1860, jack: 0.75,
      rows: [{ y: 0.05, count: 12, debondCount: 2, debondLength: 3 }, { y: 0.1, count: 10, debondCount: 2, debondLength: 3 }],
      harped: { count: 6, yEnd: 1.15, yHold: 0.15, hold: 0.4 },
      humidity: 70, corrosion: 'moderate', topSteel: true,
    },
    loads: { wearing: 0.05, barrier: 7.5, utilities: 0, pedestrian: 3.6, adtt: 5000, climate: 'moderate', setTemp: 15, braking: true },
    design: { stirrupLegs: 2, stirrupBar: 12, stirrupSpacing: 0.2, fy: 420, deckSteelNeg: 60, slabSteelBottom: 40, slabSteelTop: 30 },
    tendons: { count: 0, strands: 12, strand: 15.2, fpu: 1860, jack: 0.75, mu: 0.2, k: 0.0007, set: 6, ends: 'both', longTerm: 140, profile: [] },
    perSpan: 10,
  };
  spec.tendons = defaultTendons(spec, deckDepth(spec.deck), deckCentroid(spec.deck));
  return spec;
}

/** The strands kept inside another girder: rows only where it has slots, no more than fit, the harped group below its top. */
export function fitStrands(s: BridgeSpec): void {
  const g = girderDims(s.deck), slots = strandSlots(g), p = s.prestress;
  p.rows = p.rows.flatMap((r) => {
    const slot = slots.find((x) => Math.abs(x.y - r.y) < 1e-6);
    if (!slot) return [];
    const count = Math.min(r.count, slot.max);
    return count > 0 ? [{ ...r, count, debondCount: Math.min(r.debondCount, count) }] : [];
  });
  p.harped.yEnd = Math.min(p.harped.yEnd, Math.round((g.h - 0.1) * 100) / 100);
  p.harped.yHold = Math.min(p.harped.yHold, p.harped.yEnd - 0.05);
}

/** Draw the plan through `vertices`: the tangents, arcs, start point and bearing follow from them. */
export function setPlanVertices(s: BridgeSpec, vertices: PlanVertex[]): void {
  s.alignment.vertices = vertices.map((v) => ({ ...v }));
  Object.assign(s.alignment, planFromVertices(vertices));
}

/** A plan of one straight leg stretched or shrunk to the bridge's length; any other plan is left as drawn. */
export function fitStraightPlan(s: BridgeSpec): void {
  const v = s.alignment.vertices;
  const L = totalLength(s);
  if (v && v.length === 2) {
    const d = Math.atan2(v[1]!.y - v[0]!.y, v[1]!.x - v[0]!.x);
    setPlanVertices(s, [v[0]!, { x: v[0]!.x + L * Math.cos(d), y: v[0]!.y + L * Math.sin(d), r: 0 }]);
  } else if (!v && s.alignment.plan.length === 1 && s.alignment.plan[0]!.kind === 'tangent') s.alignment.plan[0]!.length = L;
}

/** Depth of a slab or box deck and the height of its centroid above the soffit. */
export function deckDepth(d: DeckSpec): number { return d.type === 'box' ? d.box.h : d.slab; }
export function deckCentroid(d: DeckSpec): number { return d.type === 'box' ? boxProps({ ...d.box, top: d.width }).yb : d.slab / 2; }

/** A tendon profile fitted to the spans and the deck as they stand now. */
export function refitTendons(s: BridgeSpec): void {
  s.tendons.profile = defaultProfile(s, deckDepth(s.deck), deckCentroid(s.deck));
}

export function girderDims(d: DeckSpec): IDims {
  return d.girderType === 'custom' ? d.custom : GIRDER_CATALOG[d.girderType] ?? d.custom;
}

/** The roadway between the barriers and sidewalks, m, and its left edge measured from the axis. */
export function roadway(d: DeckSpec): { width: number; left: number; right: number } {
  const left = d.width / 2 - d.barrierLeft - d.sidewalkLeft, right = -d.width / 2 + d.barrierRight + d.sidewalkRight;
  return { width: left - right, left, right };
}

/** Design lanes: the whole part of w/3.6, two half-width lanes from 6.0 to 7.2 m (CIRSOC 801 3.6.1.1.1). */
export function designLanes(roadwayWidth: number): number {
  if (roadwayWidth >= 6 && roadwayWidth <= 7.2) return 2;
  return Math.max(roadwayWidth >= 3 ? 1 : 0, Math.floor(roadwayWidth / 3.6));
}

/** Offsets of the girders from the axis, left positive, from the leftmost. */
export function girderOffsets(d: DeckSpec): number[] {
  const n = Math.max(1, Math.round(d.girderCount));
  const first = ((n - 1) * d.girderSpacing) / 2;
  return Array.from({ length: n }, (_, i) => first - i * d.girderSpacing);
}

export const totalLength = (s: BridgeSpec) => s.spans.reduce((n, l) => n + l, 0);

export interface SpecIssue { key: string; params?: Record<string, string | number> }

/** What keeps the spec from making a bridge, each as an i18n key under `bridge.issue`. */
export function specIssues(s: BridgeSpec): SpecIssue[] {
  const out: SpecIssue[] = [];
  const d = s.deck;
  if (s.spans.length === 0) out.push({ key: 'noSpans' });
  s.spans.forEach((l, i) => { if (!(l >= 3 && l <= 250)) out.push({ key: 'spanLength', params: { n: i + 1 } }); });
  if (s.supports.length !== s.spans.length + 1) out.push({ key: 'supportCount' });
  if (s.alignment.profile.some((q, i) => i > 0 && !(q.s >= s.alignment.profile[i - 1]!.s + 2))) out.push({ key: 'profileOrder' });
  s.supports.forEach((sp, i) => {
    if (!(Math.abs(sp.skew) < 60)) out.push({ key: 'skew', params: { n: i + 1 } });
    if (sp.kind === 'pier' && !(sp.pier.height > 0.5 && sp.pier.columns >= 1 && sp.pier.columnB > 0 && sp.pier.columnH > 0)) out.push({ key: 'pier', params: { n: i + 1 } });
  });
  if (s.supports[0]?.kind === 'pier' || s.supports.at(-1)?.kind === 'pier') out.push({ key: 'endsAreAbutments' });
  const holds = (i: number) => s.supports[i]?.bearing === 'fixed' || s.supports[i]?.bearing === 'elastomeric';
  let unit: number[] = [];
  s.spans.forEach((_, i) => {
    unit.push(i);
    const joint = d.type === 'girders' || i === s.spans.length - 1 || !s.supports[i + 1]?.continuous;
    if (!joint) return;
    if (!unit.some((k) => holds(k) || holds(k + 1))) out.push({ key: 'noFixedBearing', params: { n: unit[0]! + 1 } });
    unit = [];
  });
  const road = roadway(d);
  if (!(road.width >= 3)) out.push({ key: 'roadway' });
  if (!(d.width > 0 && d.slab > 0.1 && d.slab < 2)) out.push({ key: 'deckSection' });
  if (d.type === 'girders') {
    if (!(d.girderCount >= 2 && d.girderCount <= 20)) out.push({ key: 'girderCount' });
    const overhang = d.width / 2 - ((d.girderCount - 1) * d.girderSpacing) / 2;
    if (!(d.girderSpacing > 0.5) || overhang < 0.2) out.push({ key: 'girderFit' });
    else if (overhang > 0.5 * d.girderSpacing + 1.5) out.push({ key: 'overhang' });
    const g = girderDims(d);
    if (!(g.h > 0.3 && g.bw > 0.05 && g.bt >= g.bw && g.bb >= g.bw && g.tb + g.bottomTaper[1] + g.tt + g.topTaper.reduce((n, t) => n + t[1], 0) < g.h)) out.push({ key: 'girderShape' });
    else out.push(...strandIssues(s.prestress, g));
    if (!(d.fciGirder > 0 && d.fciGirder <= d.fcGirder)) out.push({ key: 'fci' });
  }
  const b = d.box;
  if (d.type === 'box' && !(b.h > 0.8 && b.bottom > 1 && b.bottom < d.width && b.tWeb > 0.15 && 2 * b.tWeb < b.bottom - 0.3
    && b.tTop > 0.1 && b.tBottom > 0.1 && b.tTip > 0.1 && b.tTop + b.tBottom < b.h - 0.3)) out.push({ key: 'boxShape' });
  const st = s.design;
  if (!(st.stirrupSpacing >= 0.05 && st.stirrupLegs >= 1 && st.stirrupBar > 0)) out.push({ key: 'stirrups' });
  if (!(s.perSpan >= 4 && s.perSpan <= 40)) out.push({ key: 'mesh' });
  if (d.type !== 'girders' && s.tendons.count > 0) out.push(...tendonIssues(s));
  return out;
}

function tendonIssues(s: BridgeSpec): SpecIssue[] {
  const t = s.tendons, out: SpecIssue[] = [];
  const h = deckDepth(s.deck), L = totalLength(s);
  const p = t.profile;
  if (p.length < 2 || p[0]!.kind !== 'end' || p[p.length - 1]!.kind !== 'end' || p.some((q, i) => i > 0 && q.s <= p[i - 1]!.s) || Math.abs(p[0]!.s) > 1e-6 || Math.abs(p[p.length - 1]!.s - L) > 1e-6) out.push({ key: 'tendonProfile' });
  if (p.some((q) => !(q.y > 0 && q.y < h))) out.push({ key: 'tendonInside' });
  if (!(t.jack > 0.5 && t.jack <= 0.81)) out.push({ key: 'tendonJack' });
  if (!(t.strands >= 1 && t.mu >= 0 && t.k >= 0 && t.set >= 0 && t.longTerm >= 0)) out.push({ key: 'tendonData' });
  return out;
}

function strandIssues(p: PrestressSpec, g: IDims): SpecIssue[] {
  const out: SpecIssue[] = [];
  const slots = strandSlots(g);
  for (const r of p.rows) {
    const slot = slots.find((x) => Math.abs(x.y - r.y) < 1e-6);
    if (!slot) out.push({ key: 'strandRow', params: { y: Math.round(r.y * 1000) } });
    else if (r.count > slot.max) out.push({ key: 'strandRowFull', params: { y: Math.round(r.y * 1000), max: slot.max } });
    if (r.debondCount > r.count) out.push({ key: 'debond', params: { y: Math.round(r.y * 1000) } });
  }
  const h = p.harped;
  if (h.count > 0 && !(h.yEnd > h.yHold && h.yEnd < g.h - 0.05 && h.hold > 0.05 && h.hold < 0.5)) out.push({ key: 'harped' });
  if (!STRAND_AREA[String(p.strand)]) out.push({ key: 'strand' });
  if (!(p.jack > 0.5 && p.jack <= 0.75)) out.push({ key: 'jack' });
  if (p.rows.reduce((n, r) => n + r.count, 0) + h.count === 0) out.push({ key: 'noStrands' });
  return out;
}

export function girderProps(d: DeckSpec) { return iProps(girderDims(d)); }
