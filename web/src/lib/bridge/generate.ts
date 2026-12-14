/**
 * The analysis model of a bridge spec, as a plan of keyed nodes, members, sections, materials,
 * supports and loads that `apply.ts` writes into the model. Pure.
 *
 * Girder decks are a two-level grillage: each girder at its centroid, the deck slab at its
 * mid-depth as a strip over each girder and transverse strips at every station, the two tied by
 * rigid links. Before the composite stage only the girders stand, so the girders alone carry
 * their weight and the slab's, and the composite section comes out of the analysis: a girder's
 * own forces give its fibre stresses, the strip's add for the composite moment. Slab decks are a
 * single-level grillage; box decks a spine with the deck's points tied to it rigidly.
 *
 * Every bearing is a member of its own between the bearing's top and its seat, so the deck
 * stands on the substructure with no constraint equations: fixed (a post pinned at the top),
 * free (a strut), guided (a post stiff across the girder only) or elastomeric (a post whose sway
 * stiffness is the pad's). Each girder or box sits on two of them side by side, which holds its
 * torsion before any diaphragm is cast.
 */
import { groundAt, offsetPoint, planAt } from './alignment';
import { LIVE_LOAD, brakingEurocode, brakingPerLane, concreteOf } from './codes';
import { notionalLanes } from './lm1';
import { tendonForce, tendonHeight, tendonWrenches } from './tendons';
import { boxOutline, boxProps, iOutline, rectProps, type Pt, type SectionProps } from './girders';
import { BEARING_H, deckCentroid, designLanes, girderDims, girderOffsets, girderProps, roadway, type BearingKind, type BridgeSpec } from './spec';

export type Role =
  | 'girder' | 'deckLong' | 'deckTrans' | 'link' | 'diaphragm' | 'continuity'
  | 'slabLong' | 'slabTrans' | 'spine' | 'outrigger'
  | 'leg' | 'bearing' | 'stub' | 'cap' | 'column';

export interface PlanNode { key: string; x: number; y: number; z: number }
export interface PlanElement {
  key: string; i: string; j: string; section: string; material: string; role: Role;
  type: 'frame' | 'truss';
  /** Moments released at end J (the bearing's top). */
  releaseJ?: boolean;
  /** Local y of a vertical member, so a guided bearing resists across the girder only. */
  localY?: [number, number, number];
  /** The support a cap, column or bearing stands at, or the span a diaphragm is in, with the girder gap it bridges. */
  at?: { support?: number; span?: number; gap?: number };
}
export interface PlanSection { key: string; name: string; props: SectionProps; b?: number; polygon?: Pt[]; holes?: Pt[][] }
export interface PlanMaterial { key: string; name: string; e: number; rho: number; fc?: number; alpha?: number }
export interface PlanSupport { node: string; fixed: true }
export type CaseKey = 'DC1' | 'DC2' | 'DC3' | 'DW' | 'PS' | 'PSLT' | 'TU' | 'BR';
export interface PlanLoad { case: CaseKey; element?: string; node?: string; q: number; wrench?: { f: [number, number, number]; m: [number, number, number] }; dt?: number }

export interface DeckColumn { t: number; nodes: string[]; s: number[] }

/** A point along a design line where the checks read forces: the member on its span side and that member's end there. */
export interface Station {
  s: number; span: number; x: number;
  node: string;
  member: string; end: 'start' | 'end';
  deck?: string;
}

export interface DesignLine { kind: 'girder' | 'strip' | 'spine'; t: number; width: number; stations: Station[] }
export interface BearingRef { support: number; line: number; member: string }

export interface BridgePlan {
  nodes: PlanNode[];
  elements: PlanElement[];
  sections: PlanSection[];
  materials: PlanMaterial[];
  supports: PlanSupport[];
  loads: PlanLoad[];
  /** Members standing before the composite stage; the rest join it. Every member for slab and box decks. */
  erected: string[];
  deck: DeckColumn[];
  lines: DesignLine[];
  bearings: BearingRef[];
  /** Station of each support along the axis. */
  supportS: number[];
}

const RIGID: SectionProps = { a: 1, yb: 0.5, yt: 0.5, ix: 1, iy: 1, j: 1, h: 1, bw: 1 };
const PIER_GAP = 0.25;
const RAD = Math.PI / 180;

class Builder {
  nodes = new Map<string, PlanNode>();
  elements: PlanElement[] = [];
  sections = new Map<string, PlanSection>();
  loads: PlanLoad[] = [];
  supports: PlanSupport[] = [];
  node(key: string, p: [number, number, number]): string {
    if (!this.nodes.has(key)) this.nodes.set(key, { key, x: p[0], y: p[1], z: p[2] });
    return key;
  }
  member(e: Omit<PlanElement, 'key' | 'type'> & { type?: 'frame' | 'truss' }): string {
    const key = `e${this.elements.length + 1}`;
    this.elements.push({ type: 'frame', ...e, key });
    return key;
  }
  section(key: string, name: string, props: SectionProps, extra: Partial<PlanSection> = {}): string {
    if (!this.sections.has(key)) this.sections.set(key, { key, name, props, ...extra });
    return key;
  }
  pos(key: string): [number, number, number] { const n = this.nodes.get(key)!; return [n.x, n.y, n.z]; }
}

interface Column { t: number; kind: 'edge' | 'girder' | 'strip'; trib: number }

function columnsOf(spec: BridgeSpec): Column[] {
  const d = spec.deck, W = d.width;
  if (d.type === 'girders') {
    const off = girderOffsets(d);
    const half = d.girderSpacing / 2;
    return [
      { t: W / 2, kind: 'edge', trib: 0 },
      ...off.map((t, i): Column => ({ t, kind: 'girder', trib: (i === 0 || i === off.length - 1) ? W / 2 - Math.abs(t) + half : d.girderSpacing })),
      { t: -W / 2, kind: 'edge', trib: 0 },
    ];
  }
  const n = Math.max(4, Math.round(W / (d.type === 'box' ? 1.5 : 1.2)));
  return Array.from({ length: n + 1 }, (_, i): Column => ({ t: W / 2 - (i * W) / n, kind: 'strip', trib: (i === 0 || i === n ? 0.5 : 1) * (W / n) }));
}

export function generateBridge(spec: BridgeSpec): BridgePlan {
  const b = new Builder();
  const d = spec.deck, al = spec.alignment, n = Math.round(spec.perSpan);
  const fcG = d.type === 'girders' ? d.fcGirder : d.fcDeck, cr = concreteOf(spec.code);
  const materials: PlanMaterial[] = [
    { key: 'girder', name: `H-${fcG}`, e: cr.modulus(fcG), rho: cr.weight(fcG), fc: fcG, alpha: cr.alpha },
    { key: 'deck', name: `H-${d.fcDeck}`, e: cr.modulus(d.fcDeck), rho: cr.weight(d.fcDeck), fc: d.fcDeck, alpha: cr.alpha },
    { key: 'rigid', name: 'Rigid link', e: cr.modulus(fcG), rho: 0, alpha: cr.alpha },
  ];
  const gamma = cr.weight(d.fcDeck), gammaG = cr.weight(fcG);
  const cols = columnsOf(spec);
  const supportS: number[] = [0];
  for (const l of spec.spans) supportS.push(supportS.at(-1)! + l);

  const gp = d.type === 'girders' ? girderProps(d) : null;
  const gd = d.type === 'girders' ? girderDims(d) : null;
  const bp = d.type === 'box' ? boxProps({ ...d.box, top: d.width }) : null;
  const deckDz = -d.slab / 2;
  const lineDz = gp ? -(d.slab + d.haunch + gp.yt) : bp ? -bp.yt : deckDz;
  const soffitDz = gp ? -(d.slab + d.haunch + gp.h) : bp ? -bp.h : -d.slab;

  if (gp && gd) b.section('girder', d.girderType === 'custom' ? 'Girder' : d.girderType, gp, { polygon: centred(iOutline(gd), gp) });
  if (bp) { const o = boxOutline({ ...d.box, top: d.width }); b.section('spine', 'Box girder', bp, { polygon: centred(o.outer, bp), holes: [centred(o.hole, bp)] }); }
  b.section('rigid', 'Rigid link', RIGID);

  const gapAt = (k: number) => (k > 0 && k < spec.spans.length && (d.type === 'girders' || !spec.supports[k]!.continuous) ? PIER_GAP : 0);
  const stationsOf = (t: number, k: number): number[] => {
    const s0 = supportS[k]! + t * Math.tan(spec.supports[k]!.skew * RAD) + gapAt(k);
    const s1 = supportS[k + 1]! + t * Math.tan(spec.supports[k + 1]!.skew * RAD) - gapAt(k + 1);
    return Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n);
  };
  const shared = (k: number) => gapAt(k) === 0 && k > 0 && k < spec.spans.length;
  const nodeKey = (prefix: string, c: number, k: number, i: number) => (i === 0 && shared(k) ? `${prefix}${c}:${k - 1}:${n}` : `${prefix}${c}:${k}:${i}`);

  const deck: DeckColumn[] = cols.map((col) => ({ t: col.t, nodes: [], s: [] }));
  const lines: DesignLine[] = [];
  const bearingTops: BearingTop[] = [];

  cols.forEach((col, c) => {
    const isLine = col.kind === 'girder' || col.kind === 'strip';
    const line: DesignLine | null = isLine ? { kind: col.kind === 'girder' ? 'girder' : 'strip', t: col.t, width: col.trib, stations: [] } : null;
    const slabMembers = col.kind === 'strip' && d.type === 'slab';
    if (slabMembers) b.section(`slab${c}`, `Slab ${col.trib.toFixed(2)} m`, rectProps(col.trib, d.slab), { b: col.trib });
    if (col.kind === 'girder') b.section(`strip${c}`, `Deck ${col.trib.toFixed(2)} m`, rectProps(col.trib, d.slab), { b: col.trib });
    spec.spans.forEach((_, k) => {
      const ss = stationsOf(col.t, k);
      const dk: string[] = [], ln: string[] = [];
      ss.forEach((s, i) => {
        const dn = b.node(nodeKey('d', c, k, i), offsetPoint(al, s, col.t, d.type === 'box' ? -d.box.tTop / 2 : deckDz));
        if (!(i === 0 && shared(k))) { deck[c]!.nodes.push(dn); deck[c]!.s.push(s); }
        dk.push(dn);
        if (col.kind === 'girder') ln.push(b.node(nodeKey('g', c, k, i), offsetPoint(al, s, col.t, lineDz)));
      });
      for (let i = 0; i < n; i++) {
        if (col.kind === 'girder') {
          const gm = b.member({ i: ln[i]!, j: ln[i + 1]!, section: 'girder', material: 'girder', role: 'girder' });
          const sm = b.member({ i: dk[i]!, j: dk[i + 1]!, section: `strip${c}`, material: 'deck', role: 'deckLong' });
          b.loads.push({ case: 'DC1', element: gm, q: gammaG * gp!.a }, { case: 'DC2', element: gm, q: gamma * (d.slab * col.trib + d.haunch * gd!.bt) });
          line!.stations.push({ s: ss[i]!, span: k, x: i / n, node: ln[i]!, member: gm, end: 'start', deck: sm });
          if (i === n - 1) line!.stations.push({ s: ss[n]!, span: k, x: 1, node: ln[n]!, member: gm, end: 'end', deck: sm });
        } else if (slabMembers) {
          const m = b.member({ i: dk[i]!, j: dk[i + 1]!, section: `slab${c}`, material: 'deck', role: 'slabLong' });
          b.loads.push({ case: 'DC1', element: m, q: gamma * d.slab * col.trib });
          line!.stations.push({ s: ss[i]!, span: k, x: i / n, node: dk[i]!, member: m, end: 'start' });
          if (i === n - 1) line!.stations.push({ s: ss[n]!, span: k, x: 1, node: dk[n]!, member: m, end: 'end' });
        }
      }
      if (col.kind === 'girder') ln.forEach((g, i) => b.member({ i: g, j: dk[i]!, section: 'rigid', material: 'rigid', role: 'link' }));
      if (k > 0 && !shared(k) && spec.supports[k]!.continuous && (col.kind === 'girder' || slabMembers)) {
        const prevD = `d${c}:${k - 1}:${n}`;
        b.member({ i: prevD, j: dk[0]!, section: col.kind === 'girder' ? `strip${c}` : `slab${c}`, material: 'deck', role: col.kind === 'girder' ? 'deckLong' : 'slabLong' });
        if (col.kind === 'girder') b.member({ i: `g${c}:${k - 1}:${n}`, j: ln[0]!, section: 'girder', material: 'girder', role: 'continuity' });
      }
      const ends: Array<[number, number]> = [[0, k], [n, k + 1]];
      for (const [i, sup] of ends) {
        if (col.kind === 'girder') bearingTops.push({ support: sup, line: c, top: ln[i]!, t: col.t, s: ss[i]!, width: gd!.bb });
        else if (slabMembers && !(i === 0 && shared(k))) bearingTops.push({ support: sup, line: c, top: dk[i]!, t: col.t, s: ss[i]!, width: 0 });
      }
    });
    if (line && line.stations.length) lines.push(line);
  });

  if (d.type === 'box') {
    const sl: DesignLine = { kind: 'spine', t: 0, width: d.width, stations: [] };
    spec.spans.forEach((_, k) => {
      const ss = stationsOf(0, k);
      const sp = ss.map((s, i) => b.node(nodeKey('s', 0, k, i), offsetPoint(al, s, 0, lineDz)));
      for (let i = 0; i < n; i++) {
        const m = b.member({ i: sp[i]!, j: sp[i + 1]!, section: 'spine', material: 'girder', role: 'spine' });
        b.loads.push({ case: 'DC1', element: m, q: gamma * bp!.a });
        sl.stations.push({ s: ss[i]!, span: k, x: i / n, node: sp[i]!, member: m, end: 'start' });
        if (i === n - 1) sl.stations.push({ s: ss[n]!, span: k, x: 1, node: sp[n]!, member: m, end: 'end' });
      }
      ss.forEach((_, i) => cols.forEach((__, c) => { if (!(i === 0 && shared(k))) b.member({ i: sp[i]!, j: nodeKey('d', c, k, i), section: 'rigid', material: 'rigid', role: 'outrigger' }); }));
      if (k > 0 && !shared(k) && spec.supports[k]!.continuous) b.member({ i: `s0:${k - 1}:${n}`, j: sp[0]!, section: 'spine', material: 'girder', role: 'spine' });
      const w = d.box.bottom - d.box.tWeb;
      if (!shared(k)) bearingTops.push({ support: k, line: 0, top: sp[0]!, t: 0, s: ss[0]!, width: w });
      bearingTops.push({ support: k + 1, line: 0, top: sp[n]!, t: 0, s: ss[n]!, width: w });
    });
    lines.push(sl);
  }

  transverse(b, spec, cols, n, shared, nodeKey, stationsOf);
  if (d.type === 'girders') diaphragms(b, spec, cols, n, gp!);
  const bearings = substructure(b, spec, bearingTops, soffitDz);
  deadLoads(b, spec, cols, deck);
  tendonLoads(b, spec, lines);
  thermalAndBraking(b, spec, deck);

  const erectedRoles = new Set<Role>(['girder', 'leg', 'bearing', 'stub', 'cap', 'column']);
  return {
    nodes: [...b.nodes.values()],
    elements: b.elements,
    sections: [...b.sections.values()],
    materials,
    supports: b.supports,
    loads: b.loads,
    erected: b.elements.filter((e) => d.type !== 'girders' || erectedRoles.has(e.role)).map((e) => e.key),
    deck,
    lines,
    bearings,
    supportS,
  };
}

function centred(p: Pt[], props: SectionProps): Pt[] {
  return p.map(([x, y]) => [x, y - props.yb]);
}

function transverse(
  b: Builder, spec: BridgeSpec, cols: Column[], n: number, shared: (k: number) => boolean,
  nodeKey: (p: string, c: number, k: number, i: number) => string, stationsOf: (t: number, k: number) => number[],
) {
  const d = spec.deck;
  if (d.type === 'box') return;
  spec.spans.forEach((_, k) => {
    const ds = (stationsOf(0, k).at(-1)! - stationsOf(0, k)[0]!) / n;
    const full = b.section(`trans${k}`, `Deck strip ${ds.toFixed(2)} m`, rectProps(ds, d.slab), { b: ds });
    const half = b.section(`transHalf${k}`, `Deck strip ${(ds / 2).toFixed(2)} m`, rectProps(ds / 2, d.slab), { b: ds / 2 });
    for (let i = 0; i <= n; i++) {
      if (i === 0 && shared(k)) continue;
      const end = (i === 0 || i === n) && !shared(i === 0 ? k : k + 1);
      for (let c = 0; c < cols.length - 1; c++) {
        b.member({ i: nodeKey('d', c, k, i), j: nodeKey('d', c + 1, k, i), section: end ? half : full, material: 'deck', role: d.type === 'slab' ? 'slabTrans' : 'deckTrans' });
      }
    }
  });
}

function diaphragms(b: Builder, spec: BridgeSpec, cols: Column[], n: number, gp: SectionProps) {
  const d = spec.deck;
  const depth = gp.h * 0.8;
  const sec = b.section('diaphragm', `Diaphragm ${d.diaphragmThickness.toFixed(2)} m`, rectProps(d.diaphragmThickness, depth), { b: d.diaphragmThickness });
  const gammaD = concreteOf(spec.code).weight(d.fcDeck);
  const girders = cols.map((c, i) => ({ c, i })).filter((x) => x.c.kind === 'girder');
  spec.spans.forEach((_, k) => {
    const at = new Set<number>([0, n]);
    for (let m = 1; m <= d.diaphragms; m++) at.add(Math.round((n * m) / (d.diaphragms + 1)));
    for (const i of at) {
      for (let g = 0; g < girders.length - 1; g++) {
        const a = `g${girders[g]!.i}:${k}:${i}`, c = `g${girders[g + 1]!.i}:${k}:${i}`;
        b.member({ i: a, j: c, section: sec, material: 'deck', role: 'diaphragm', at: { span: k, gap: g } });
        const w = gammaD * d.diaphragmThickness * depth * (d.girderSpacing - gp.bw);
        b.loads.push({ case: 'DC2', node: a, q: w / 2 }, { case: 'DC2', node: c, q: w / 2 });
      }
    }
  });
}

/** A bearing's foot farther than this from its line stands on its own point of the cap (a box's webs); nearer, on the line's (a girder's two feet). */
const FOOT_ON_CAP = 0.5;

/** Bearings, their seats and the piers under them. */
interface BearingTop { support: number; line: number; top: string; t: number; s: number; width: number }

function substructure(b: Builder, spec: BridgeSpec, tops: BearingTop[], soffitDz: number): BearingRef[] {
  const d = spec.deck, al = spec.alignment;
  const out: BearingRef[] = [];
  const pierCaps = new Map<number, Array<{ t: number; node: string }>>();
  const footsOf = (top: BearingTop): number[] => {
    if (!(top.width > 0)) return [0];
    const a = d.type === 'box' ? top.width / 2 : Math.max(0.15, top.width * 0.3);
    return [a, -a];
  };
  const capPoints = (top: BearingTop) => footsOf(top).map((f) => (Math.abs(f) > FOOT_ON_CAP ? top.t + f : top.t));
  const E = concreteOf(spec.code).modulus(d.type === 'girders' ? d.fcGirder : d.fcDeck);
  spec.supports.forEach((sp, k) => {
    if (sp.kind !== 'pier') return;
    const s = spec.spans.slice(0, k).reduce((a, l) => a + l, 0);
    const capDz = soffitDz - BEARING_H - sp.pier.capDepth / 2;
    const offs = [...new Map([...tops.filter((x) => x.support === k).flatMap((x) => capPoints(x)), ...columnOffsets(spec, sp.pier.columns)].map((t) => [t.toFixed(3), t])).values()].sort((p, q) => q - p);
    const skewS = (t: number) => s + t * Math.tan(sp.skew * RAD);
    const cap = offs.map((t) => ({ t, node: b.node(`cap${k}:${t.toFixed(3)}`, offsetPoint(al, skewS(t), t, capDz)) }));
    b.section(`cap${k}`, `Cap ${sp.pier.capWidth}×${sp.pier.capDepth}`, rectProps(sp.pier.capWidth, sp.pier.capDepth), { b: sp.pier.capWidth });
    b.section(`col${k}`, `Column ${sp.pier.columnB}×${sp.pier.columnH}`, rectProps(sp.pier.columnB, sp.pier.columnH), { b: sp.pier.columnB });
    for (let i = 0; i < cap.length - 1; i++) b.member({ i: cap[i]!.node, j: cap[i + 1]!.node, section: `cap${k}`, material: 'deck', role: 'cap', at: { support: k } });
    for (const t of columnOffsets(spec, sp.pier.columns)) {
      const top = cap.find((c) => c.t.toFixed(3) === t.toFixed(3))!.node;
      const foot = offsetPoint(al, skewS(t), t, capDz - sp.pier.capDepth / 2 - sp.pier.height);
      const ground = groundAt(al, skewS(t));
      const base = b.node(`base${k}:${t.toFixed(3)}`, ground === null ? foot : [foot[0], foot[1], ground]);
      b.member({ i: base, j: top, section: `col${k}`, material: 'deck', role: 'column', at: { support: k } });
      b.supports.push({ node: base, fixed: true });
    }
    pierCaps.set(k, cap);
  });

  const bearingSection = (kind: BearingKind, kShear: number): string => {
    const key = kind === 'elastomeric' ? `bearing-${Math.round(kShear)}` : `bearing-${kind}`;
    const soft = (kShear * BEARING_H ** 3) / (3 * E * 1000);
    const props: SectionProps = kind === 'elastomeric' ? { ...RIGID, ix: soft, iy: soft } : kind === 'guided' ? { ...RIGID, ix: 1e-9 } : RIGID;
    return b.section(key, `Bearing (${kind})`, props);
  };

  for (const top of tops) {
    const sp = spec.supports[top.support]!;
    const { t, s, width } = top;
    const topPos = b.pos(top.top);
    const heading = planAt(al, s).heading;
    const across: [number, number, number] = [-Math.sin(heading), Math.cos(heading), 0];
    const twin = width > 0;
    const feet = footsOf(top);
    feet.forEach((off, f) => {
      const footTop = twin
        ? b.node(`${top.top}:f${f}`, [topPos[0] + across[0] * off, topPos[1] + across[1] * off, offsetPoint(al, s, t, soffitDz)[2]])
        : top.top;
      if (twin) b.member({ i: top.top, j: footTop, section: 'rigid', material: 'rigid', role: 'leg' });
      const ft = b.pos(footTop);
      const seat = b.node(`${top.top}:seat${f}`, [ft[0], ft[1], (twin ? ft[2] : ft[2] - d.slab / 2) - BEARING_H]);
      const member = sp.bearing === 'free'
        ? b.member({ i: seat, j: footTop, section: 'rigid', material: 'rigid', role: 'bearing', type: 'truss', at: { support: top.support } })
        : b.member({ i: seat, j: footTop, section: bearingSection(sp.bearing, sp.bearingK), material: 'rigid', role: 'bearing', releaseJ: true, localY: across, at: { support: top.support } });
      out.push({ support: top.support, line: top.line, member });
      const cap = pierCaps.get(top.support);
      if (cap) {
        const ct = Math.abs(off) > FOOT_ON_CAP ? t + off : t;
        const c = cap.find((x) => Math.abs(x.t - ct) < 1e-9) ?? cap.reduce((p, q) => (Math.abs(q.t - ct) < Math.abs(p.t - ct) ? q : p));
        b.member({ i: c.node, j: seat, section: 'rigid', material: 'rigid', role: 'stub' });
      } else b.supports.push({ node: seat, fixed: true });
    });
  }
  return out;
}

function columnOffsets(spec: BridgeSpec, count: number): number[] {
  const n = Math.max(1, Math.round(count));
  if (n === 1) return [0];
  const d = spec.deck;
  const reach = d.type === 'girders' ? ((d.girderCount - 1) * d.girderSpacing) / 2 * 0.8 : d.type === 'box' ? d.box.bottom / 2 : d.width * 0.3;
  return Array.from({ length: n }, (_, i) => reach - (2 * reach * i) / (n - 1));
}

/** Barriers on the deck edges, wearing surface on the roadway and utilities over the deck, as nodal loads by tributary area. */
function deadLoads(b: Builder, spec: BridgeSpec, cols: Column[], deck: DeckColumn[]) {
  const d = spec.deck, l = spec.loads;
  const road = roadway(d);
  const bounds = cols.map((c, i) => {
    const up = i === 0 ? c.t : (c.t + cols[i - 1]!.t) / 2, down = i === cols.length - 1 ? c.t : (c.t + cols[i + 1]!.t) / 2;
    return [down, up] as [number, number];
  });
  const overlap = ([lo, hi]: [number, number], a: number, z: number) => Math.max(0, Math.min(hi, z) - Math.max(lo, a));
  deck.forEach((col, c) => {
    const trib = col.s.map((s, i) => ((col.s[i + 1] ?? s) - (col.s[i - 1] ?? s)) / 2);
    const wRoad = overlap(bounds[c]!, road.right, road.left), wAll = bounds[c]![1] - bounds[c]![0];
    col.nodes.forEach((node, i) => {
      const len = Math.max(0, trib[i]!);
      const dw = (concreteOf(spec.code).wearing * l.wearing * wRoad + l.utilities * wAll) * len;
      if (dw > 0) b.loads.push({ case: 'DW', node, q: dw });
      if (c === 0 || c === cols.length - 1) b.loads.push({ case: 'DC3', node, q: l.barrier * len });
    });
  });
}

/** The tendons' pull on each line of a slab or box deck, in each continuous stretch between deck joints: at transfer (PS) and the long-term loss after it (PSLT). */
function tendonLoads(b: Builder, spec: BridgeSpec, lines: DesignLine[]) {
  const d = spec.deck, t = spec.tendons;
  if (d.type === 'girders' || t.count <= 0) return;
  const props = d.type === 'box' ? boxProps({ ...d.box, top: d.width }) : rectProps(d.width, d.slab);
  const yc = deckCentroid(d), L = spec.spans.reduce((n, l) => n + l, 0);
  let mean = 0;
  for (let i = 0; i <= 50; i++) mean += tendonHeight(t.profile, (L * i) / 50) / 51;
  const e = yc - mean;
  const fcgpPerKN = (1 / props.a + (e * e) / props.ix) / 1000;
  const eci = concreteOf(spec.code).modulus(0.8 * d.fcDeck);
  for (const line of lines) {
    const share = d.type === 'box' ? 1 : line.width / d.width;
    const axisHeight = d.type === 'box' ? yc : d.slab / 2;
    const seq: Array<{ node: string; s: number; joint: boolean }> = [];
    for (const st of line.stations) {
      const last = seq[seq.length - 1];
      if (last && last.node === st.node) continue;
      seq.push({ node: st.node, s: st.s, joint: !!last && st.x === 0 && st.span > 0 && !spec.supports[st.span]!.continuous });
    }
    const units: Array<typeof seq> = [];
    for (const p of seq) { if (p.joint || units.length === 0) units.push([]); units[units.length - 1]!.push(p); }
    for (const u of units) {
      if (u.length < 2) continue;
      const force = tendonForce(t, u.map((p) => p.s), fcgpPerKN, eci);
      const axis = u.map((p) => b.pos(p.node));
      const drop = u.map((p) => axisHeight - tendonHeight(t.profile, p.s));
      const nodes = u.map((_, i) => i);
      const tr = tendonWrenches(nodes, axis, drop, force.transfer.map((v) => v * share));
      const lt = tendonWrenches(nodes, axis, drop, force.final.map((v, i) => (v - force.transfer[i]!) * share));
      tr.forEach((w, i) => b.loads.push({ case: 'PS', node: u[i]!.node, q: 0, wrench: { f: w.f, m: w.m } }));
      lt.forEach((w, i) => b.loads.push({ case: 'PSLT', node: u[i]!.node, q: 0, wrench: { f: w.f, m: w.m } }));
    }
  }
}

const SUPERSTRUCTURE = new Set<Role>(['girder', 'deckLong', 'deckTrans', 'diaphragm', 'continuity', 'slabLong', 'slabTrans', 'spine']);

/**
 * TU: one degree of uniform temperature on the superstructure, scaled to the climate's rise and
 * fall by the analysis. BR: the braking force of every design lane with its multiple presence,
 * along the axis at every deck node and 1.80 m above the roadway (CIRSOC 801 3.6.4).
 */
function thermalAndBraking(b: Builder, spec: BridgeSpec, deck: DeckColumn[]) {
  for (const e of b.elements) if (SUPERSTRUCTURE.has(e.role)) b.loads.push({ case: 'TU', element: e.key, q: 0, dt: 1 });
  if (!spec.loads.braking) return;
  const code = LIVE_LOAD[spec.code], road = roadway(spec.deck), length = spec.spans.reduce((n, l) => n + l, 0);
  const lanes = Math.max(1, spec.deck.lanes?.length || designLanes(road.width));
  const total = spec.code === 'eurocode' ? brakingEurocode(length, notionalLanes(road.width).width) : brakingPerLane(code, length) * lanes * code.presence[Math.min(lanes, code.presence.length) - 1]!;
  const nodes = deck.flatMap((c) => c.nodes.map((node, i) => ({ node, s: c.s[i]! })));
  const each = total / Math.max(1, nodes.length);
  const arm = (spec.code === 'eurocode' ? spec.loads.wearing : 1.8) + (spec.deck.type === 'box' ? spec.deck.box.tTop : spec.deck.slab) / 2;
  for (const { node, s } of nodes) {
    const h = planAt(spec.alignment, s).heading;
    const f: [number, number, number] = [each * Math.cos(h), each * Math.sin(h), 0];
    b.loads.push({ case: 'BR', node, q: 0, wrench: { f, m: [-arm * f[1], arm * f[0], 0] } });
  }
}
