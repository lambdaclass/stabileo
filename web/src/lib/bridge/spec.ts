/**
 * A bridge as the engineer describes it: the axis, the spans and what stands under each support,
 * the deck section, the strands of the precast girders, the loads and the design data. The
 * analysis model is generated from it (`generate.ts`) and it travels with the project in the
 * model's `bridge` group (`apply.ts`).
 */
import { groundAt, planArcs, planFromVertices, profileAt, type Alignment, type PlanVertex } from './alignment';
import { DEFAULT_CUSTOM_I, GIRDER_CATALOG, boxProps, iProps, strandSlots, type BoxDims, type IDims } from './girders';
import { defaultProfile, defaultTendons, type TendonSpec } from './tendons';

/** CIRSOC 801/802 (Argentina, adopting AASHTO LRFD 2012), AASHTO LRFD 2012, or the Eurocodes (EN 1990 A2, EN 1991-2, EN 1992-1-1 and 1992-2, recommended values). */
export type BridgeCode = 'cirsoc801' | 'aashto' | 'eurocode';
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
  /** Lanes fixed where they are striped; empty or absent, the design lanes go wherever they load most. */
  lanes?: LaneDef[];
}

/** A lane by its centre, measured to the left of the axis, and its width, m. */
export interface LaneDef { center: number; width: number }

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
  /** Shade air temperatures at the site, °C, the Eurocode's thermal actions start from (EN 1991-1-5 6.1.3.2); absent, `DEFAULT_SHADE`. */
  shade?: { min: number; max: number };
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
  /** Precast girders at a simple end: how far the girder runs past the bearing's centre, the bearing's length along it (m), and the bars in its bottom flange there (cm²). */
  endOverhang?: number; bearingLength?: number; endSteel?: number;
}

/** A girder end's data, the defaults where a spec written before them has none. */
export function girderEnd(d: DesignSpec): { overhang: number; bearing: number; steel: number } {
  return { overhang: d.endOverhang ?? 0.25, bearing: d.bearingLength ?? 0.3, steel: d.endSteel ?? 8 };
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
  /** The reinforcement's covers and bars; absent in a bridge written before them. */
  rebar?: Partial<RebarSpec>;
}

/** What the reinforcement schedules are drawn with. */
export interface RebarSpec {
  /** Clear covers, m (5.12.3): the deck's top (wearing surface) and bottom, the substructure's. */
  coverTop: number; coverBottom: number; coverSub: number;
  /** Bar diameters, mm: the deck's, the caps' main bars, the columns' longitudinal bars and their ties. */
  deckBar: number; capBar: number; columnBar: number; tieBar: number;
  /** Shear modulus of the elastomer, MPa (14.7.6.2: 0.6 to 1.3). */
  elastomerG: number;
}

export const DEFAULT_REBAR: Readonly<RebarSpec> = Object.freeze({ coverTop: 0.06, coverBottom: 0.025, coverSub: 0.05, deckBar: 16, capBar: 25, columnBar: 25, tieBar: 12, elastomerG: 0.9 });

export function rebarOf(s: BridgeSpec): RebarSpec { return { ...DEFAULT_REBAR, ...(s.rebar ?? {}) }; }

/** Stirrups each deck starts with: a precast girder's web (and a slab's, which only rated shear reads), or the two webs of a box (legs counted over both). */
export const DEFAULT_STIRRUPS: Readonly<Record<'girders' | 'box', Pick<DesignSpec, 'stirrupLegs' | 'stirrupBar' | 'stirrupSpacing'>>> = {
  girders: { stirrupLegs: 2, stirrupBar: 12, stirrupSpacing: 0.2 },
  box: { stirrupLegs: 4, stirrupBar: 16, stirrupSpacing: 0.15 },
};

/** Change the deck type, and the stirrups with it while they are the old type's defaults. */
export function setDeckType(s: BridgeSpec, type: DeckType): void {
  const from = s.deck.type, d = s.design;
  const was = DEFAULT_STIRRUPS[from === 'box' ? 'box' : 'girders'], next = DEFAULT_STIRRUPS[type === 'box' ? 'box' : 'girders'];
  if (d.stirrupLegs === was.stirrupLegs && d.stirrupBar === was.stirrupBar && d.stirrupSpacing === was.stirrupSpacing) Object.assign(d, next);
  s.deck.type = type;
}

/** Height of a bearing between the soffit and its seat, m. */
export const BEARING_H = 0.1;
/** Largest plan angle a span of precast girders may turn through: they are cast straight and the deck follows the curve over them. */
export const MAX_GIRDER_TURN = 12;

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
      box: { h: 2, bottom: 6, tTop: 0.3, tBottom: 0.22, tWeb: 0.45, tTip: 0.2 },
      diaphragms: 1, diaphragmThickness: 0.25, fcGirder: 45, fciGirder: 35, fcDeck: 30,
    },
    prestress: {
      strand: 15.2, fpu: 1860, jack: 0.75,
      rows: [{ y: 0.05, count: 12, debondCount: 2, debondLength: 3 }, { y: 0.1, count: 10, debondCount: 2, debondLength: 3 }],
      harped: { count: 6, yEnd: 1.15, yHold: 0.15, hold: 0.4 },
      humidity: 70, corrosion: 'moderate', topSteel: true,
    },
    loads: { wearing: 0.05, barrier: 7.5, utilities: 0, pedestrian: 3.6, adtt: 5000, climate: 'moderate', setTemp: 15, braking: true },
    design: { stirrupLegs: 2, stirrupBar: 12, stirrupSpacing: 0.2, fy: 420, deckSteelNeg: 60, slabSteelBottom: 40, slabSteelTop: 30, endOverhang: 0.25, bearingLength: 0.3, endSteel: 8 },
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

/** Distance along the axis of each support. */
export function supportStations(s: BridgeSpec): number[] {
  const out = [0];
  for (const l of s.spans) out.push(out[out.length - 1]! + l);
  return out;
}

/** Depth from the top of the deck to its soffit. */
export function soffitDepth(d: DeckSpec): number {
  return d.type === 'girders' ? d.slab + d.haunch + girderDims(d).h : d.type === 'box' ? d.box.h : d.slab;
}

/** Each support's column height under the cap at the axis: as typed, or down to the ground when there is one; null for abutments. */
export function pierHeights(s: BridgeSpec): Array<number | null> {
  const at = supportStations(s), depth = soffitDepth(s.deck);
  return s.supports.map((sp, k) => {
    if (sp.kind !== 'pier') return null;
    const g = groundAt(s.alignment, at[k]!);
    return g === null ? sp.pier.height : profileAt(s.alignment, at[k]!) - depth - BEARING_H - sp.pier.capDepth - g;
  });
}

/** The angle the plan turns through along each span, degrees. */
export function spanTurns(s: BridgeSpec): number[] {
  const at = supportStations(s), arcs = planArcs(s.alignment);
  return s.spans.map((_, k) => arcs.reduce((n, a) => n + Math.max(0, Math.min(at[k + 1]!, a.s + a.length) - Math.max(at[k]!, a.s)) / Math.abs(a.radius), 0) * (180 / Math.PI));
}

/** The lanes across the roadway, left edge and right edge (t), as the analysis loads them; by the code they are drawn from the left. */
export function laneBands(d: DeckSpec): { fixed: boolean; bands: Array<{ left: number; right: number }> } {
  if (d.lanes && d.lanes.length > 0) return { fixed: true, bands: d.lanes.map((l) => ({ left: l.center + l.width / 2, right: l.center - l.width / 2 })) };
  const road = roadway(d), n = designLanes(road.width), w = n > 0 ? Math.min(3.6, road.width / n) : 0;
  return { fixed: false, bands: Array.from({ length: n }, (_, i) => ({ left: road.left - i * w, right: road.left - (i + 1) * w })) };
}

/** Lanes striped evenly across the roadway, as many as the code's design lanes. */
export function evenLanes(d: DeckSpec): LaneDef[] {
  const road = roadway(d), n = Math.max(1, designLanes(road.width)), w = road.width / n;
  return Array.from({ length: n }, (_, i) => ({ center: Math.round((road.left - (i + 0.5) * w) * 1000) / 1000, width: Math.round(w * 1000) / 1000 }));
}

export interface SpecIssue { key: string; params?: Record<string, string | number> }

/** What keeps the spec from making a bridge, each as an i18n key under `bridge.issue`. */
export function specIssues(s: BridgeSpec): SpecIssue[] {
  const out: SpecIssue[] = [];
  const d = s.deck;
  if (s.spans.length === 0) out.push({ key: 'noSpans' });
  s.spans.forEach((l, i) => { if (!(l >= 3 && l <= 250)) out.push({ key: 'spanLength', params: { n: i + 1 } }); });
  if (s.supports.length !== s.spans.length + 1) out.push({ key: 'supportCount' });
  if (s.alignment.profile.some((q, i) => i > 0 && !(q.s >= s.alignment.profile[i - 1]!.s + 2))) out.push({ key: 'profileOrder' });
  const ground = s.alignment.ground;
  if (ground && ground.some((q, i) => i > 0 && !(q.s >= ground[i - 1]!.s + 2))) out.push({ key: 'groundOrder' });
  const heights = pierHeights(s);
  s.supports.forEach((sp, i) => {
    if (!(Math.abs(sp.skew) < 60)) out.push({ key: 'skew', params: { n: i + 1 } });
    if (sp.kind !== 'pier') return;
    if (ground && ground.length > 0 && !(heights[i]! > 0.5)) out.push({ key: 'pierGround', params: { n: i + 1, h: Number((heights[i] ?? 0).toFixed(2)) } });
    else if (!(heights[i]! > 0.5 && sp.pier.columns >= 1 && sp.pier.columnB > 0 && sp.pier.columnH > 0)) out.push({ key: 'pier', params: { n: i + 1 } });
  });
  const tight = planArcs(s.alignment).reduce((m, a) => Math.min(m, Math.abs(a.radius)), Infinity);
  if (tight < d.width) out.push({ key: 'radius', params: { r: Number(tight.toFixed(1)), w: d.width } });
  else if (d.type === 'girders') spanTurns(s).forEach((deg, k) => { if (deg > MAX_GIRDER_TURN) out.push({ key: 'curvedSpan', params: { n: k + 1, deg: Number(deg.toFixed(1)), max: MAX_GIRDER_TURN } }); });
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
  else if (d.lanes && d.lanes.length > 0) {
    const bands = laneBands(d).bands.sort((a, b) => b.left - a.left);
    const bad = bands.some((b, i) => !(b.left - b.right >= 3 - 1e-6) || b.left > road.left + 1e-6 || b.right < road.right - 1e-6 || (i > 0 && b.left > bands[i - 1]!.right + 1e-6));
    if (bad) out.push({ key: 'lanes' });
  }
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
  const end = girderEnd(st);
  if (d.type === 'girders' && !(end.overhang >= 0 && end.overhang < 2 && end.bearing > 0 && end.bearing < 2 && end.steel >= 0)) out.push({ key: 'girderEnd' });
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
