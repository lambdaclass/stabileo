/**
 * The bridge's analysis on the project's model, through the engine.
 *
 * Dead loads follow the construction: the girders alone carry their weight and the wet slab's
 * (the structure of `map.erected`), the composite deck carries the barriers and the wearing
 * surface. Each is a linear solve of the structure standing at that stage, and their effects add.
 * The live load is the design vehicles' envelope over influence surfaces of the composite deck
 * (`live-load.ts`), from one factorization of it (`computeInfluenceMatrix3D`).
 *
 * Every response is read at a station of a design line: a girder's fibre stresses come from its
 * own forces on its own section, the deck's top from the strip's, and the composite moment about
 * the girder's centroid adds the strip's moment and its force times their lever arm.
 */
import { modelStore } from '../store/model.svelte';
import { caseSolverLoads3D } from '../engine/solver-service';
import { computeInfluenceMatrix3D, solveMultiCase3D, type InfluenceTarget3D } from '../engine/wasm-solver';
import type { SolverInput3D, SolverLoad3D } from '../engine/types-3d';
import type { BridgeMap, IdLine, IdStation } from './apply';
import { LIVE_LOAD } from './codes';
import type { CaseKey } from './generate';
import { boxProps, rectProps, type SectionProps } from './girders';
import { liveEnvelope, sampleDeck, type Envelope, type ResponseKind } from './live-load';
import { girderProps, laneBands, roadway, type BridgeSpec } from './spec';

export type Resp = 'sb' | 'st' | 'sd' | 'm' | 'v';
export const CASES: CaseKey[] = ['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT'];

export interface StationResult {
  s: number; span: number; x: number;
  dead: Record<CaseKey, Partial<Record<Resp, number>>>;
  ll: Partial<Record<Resp, Envelope>>;
}

export interface LineResult { kind: IdLine['kind']; t: number; width: number; stations: StationResult[]; responses: Resp[] }
/** A bearing's horizontal force (and its part along the bridge, the bearing's local y being across) and the movement of its top over its seat. */
export interface Horizontal { h: number; along: number; move: number }

/** The vertical reactions of the bearings under one line at one support, and their horizontal force and movement under braking and per degree of uniform temperature. */
export interface BearingResult {
  support: number; line: number; member: number;
  /** The bearings under one girder (or box, or strip) at one support, reported together. */
  members: number[];
  dead: number; dw: number; ll: Envelope;
  br: Horizontal; tu: Horizontal;
}

export interface BridgeResults { lines: LineResult[]; bearings: BearingResult[]; lanes: number; ms: number }

interface Forces { n: number; my: number; vz: number }
type Coeffs = Array<[number, 'girder' | 'deck', keyof Forces]>;

/** What each response reads, per line kind: [factor, member, force]; stresses in MPa from kN and m. */
function responses(kind: IdLine['kind'], g: SectionProps, deck: SectionProps, lever: number): Partial<Record<Resp, Coeffs>> {
  const k = 1 / 1000;
  if (kind === 'girder') return {
    sb: [[k / g.a, 'girder', 'n'], [(k * g.yb) / g.ix, 'girder', 'my']],
    st: [[k / g.a, 'girder', 'n'], [(-k * g.yt) / g.ix, 'girder', 'my']],
    sd: [[k / deck.a, 'deck', 'n'], [(-k * deck.h) / 2 / deck.ix, 'deck', 'my']],
    m: [[1, 'girder', 'my'], [1, 'deck', 'my'], [-lever, 'deck', 'n']],
    v: [[1, 'girder', 'vz'], [1, 'deck', 'vz']],
  };
  if (kind === 'spine') return {
    sb: [[k / g.a, 'girder', 'n'], [(k * g.yb) / g.ix, 'girder', 'my']],
    st: [[k / g.a, 'girder', 'n'], [(-k * g.yt) / g.ix, 'girder', 'my']],
    m: [[1, 'girder', 'my']],
    v: [[1, 'girder', 'vz']],
  };
  return {
    sb: [[k / g.a, 'girder', 'n'], [(k * g.yb) / g.ix, 'girder', 'my']],
    st: [[k / g.a, 'girder', 'n'], [(-k * g.yt) / g.ix, 'girder', 'my']],
    m: [[1, 'girder', 'my']], v: [[1, 'girder', 'vz']],
  };
}

const HOG: Record<Resp, ResponseKind['hog']> = { sb: 'min', st: 'max', sd: 'max', m: 'min', v: null };

function lineSections(spec: BridgeSpec, line: IdLine): { g: SectionProps; deck: SectionProps; lever: number } {
  const d = spec.deck;
  if (line.kind === 'girder') {
    const g = girderProps(d);
    return { g, deck: rectProps(line.width, d.slab), lever: g.yt + d.haunch + d.slab / 2 };
  }
  if (line.kind === 'spine') return { g: boxProps({ ...d.box, top: d.width }), deck: rectProps(1, 1), lever: 0 };
  const s = rectProps(line.width, d.slab);
  return { g: s, deck: s, lever: 0 };
}

function modelData() {
  return {
    nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports, loads: modelStore.loads,
    materials: modelStore.materials, sections: modelStore.sections, quads: modelStore.quads, plates: modelStore.plates,
    constraints: modelStore.constraints, connectors: modelStore.connectors, analysis: modelStore.analysis, groups: modelStore.model.groups,
  };
}

/** The structure of the members `keep`, the nodes they use and the supports on those nodes. */
function only(input: SolverInput3D, keep: Set<number>): SolverInput3D {
  const elements = new Map([...input.elements].filter(([id]) => keep.has(id)));
  const used = new Set<number>();
  for (const e of elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  return {
    ...input,
    elements,
    nodes: new Map([...input.nodes].filter(([id]) => used.has(id))),
    supports: new Map([...input.supports].filter(([, s]) => used.has(s.nodeId))),
    loads: [],
  };
}

function loadsOn(input: SolverInput3D, loads: SolverLoad3D[]): SolverLoad3D[] {
  return loads.filter((l) => {
    const d = l.data as { elementId?: number; nodeId?: number };
    return d.elementId !== undefined ? input.elements.has(d.elementId) : d.nodeId !== undefined ? input.nodes.has(d.nodeId) : true;
  });
}

type ForceMap = Map<number, { nStart: number; nEnd: number; myStart: number; myEnd: number; vzStart: number; vzEnd: number; vyStart: number }>;
type MoveMap = Map<number, { ux: number; uy: number }>;

function solveCases(input: SolverInput3D, cases: Array<[CaseKey, SolverLoad3D[]]>, moves?: Map<CaseKey, MoveMap>): Map<CaseKey, ForceMap> {
  const out = new Map<CaseKey, ForceMap>();
  const loaded = cases.filter(([, l]) => l.length > 0);
  if (loaded.length === 0) return out;
  const r = solveMultiCase3D({ solver: input, loadCases: loaded.map(([k, loads]) => ({ name: k, loads })), combinations: [{ name: 'all', factors: { [loaded[0]![0]]: 1 } }] });
  for (const cr of r.caseResults) {
    out.set(cr.name as CaseKey, new Map(cr.results.elementForces.map((f: any) => [f.elementId, f])));
    moves?.set(cr.name as CaseKey, new Map(cr.results.displacements.map((d: any) => [d.nodeId, { ux: d.ux, uy: d.uy }])));
  }
  return out;
}

const at = (f: ForceMap | undefined, id: number | undefined, end: 'start' | 'end'): Forces => {
  const e = id === undefined ? undefined : f?.get(id);
  if (!e) return { n: 0, my: 0, vz: 0 };
  return end === 'start' ? { n: e.nStart, my: e.myStart, vz: e.vzStart } : { n: e.nEnd, my: e.myEnd, vz: e.vzEnd };
};

export interface RunOptions { onProgress?: (done: number) => void; chunk?: number }

/** Solve the bridge in the model: dead loads by stage and the live load envelope at every station and bearing. */
export async function analyzeBridge(spec: BridgeSpec, map: BridgeMap, o: RunOptions = {}): Promise<BridgeResults> {
  const t0 = performance.now();
  const full = modelStore.buildSolverInput3D(false, false);
  if (!full) throw new Error('bridge: the model cannot be solved');
  const caseLoads = caseSolverLoads3D(modelData() as never, modelStore.model.loadCases, false, false, full);
  const loadsOf = (k: CaseKey) => { const id = map.cases[k]; return id === undefined ? [] : caseLoads.get(id) ?? []; };
  const erected = only(full, new Set(map.erected));
  const stage1 = solveCases(erected, [['DC1', loadsOn(erected, loadsOf('DC1'))], ['DC2', loadsOn(erected, loadsOf('DC2'))], ['PS', loadsOn(erected, loadsOf('PS'))]]);
  const base = only(full, new Set(map.elements));
  const moves = new Map<CaseKey, MoveMap>();
  const stage2 = solveCases(base, (['DC3', 'DW', 'PSLT', 'TU', 'BR'] as CaseKey[]).map((k) => [k, loadsOn(base, loadsOf(k))]), moves);
  const forces = new Map<CaseKey, ForceMap>([...stage1, ...stage2]);
  o.onProgress?.(0.1);

  const loadNodes = [...new Set(map.deck.flatMap((c) => c.nodes))].filter((id) => base.nodes.has(id));
  const index = new Map(loadNodes.map((id, i) => [id, i]));
  const targets: InfluenceTarget3D[] = [];
  const tIndex = new Map<string, number>();
  const target = (member: number, end: 'start' | 'end', q: 'N' | 'My' | 'Vz') => {
    const key = `${member}:${end}:${q}`;
    if (!tIndex.has(key)) { tIndex.set(key, targets.length); targets.push({ kind: 'member', elementId: member, end, quantity: q }); }
    return tIndex.get(key)!;
  };
  const Q: Record<keyof Forces, 'N' | 'My' | 'Vz'> = { n: 'N', my: 'My', vz: 'Vz' };
  const plans = map.lines.map((line) => {
    const sec = lineSections(spec, line);
    const resp = responses(line.kind, sec.g, sec.deck, sec.lever);
    const keys = Object.keys(resp) as Resp[];
    const stations = line.stations.map((st) => ({ st, refs: keys.map((r) => resp[r]!.map(([c, who, f]) => [c, target(who === 'girder' ? st.member : st.deck!, st.end, Q[f])] as [number, number])) }));
    return { line, resp, keys, stations };
  });
  const bearingRefs = map.bearings.map((b) => target(b.member, 'start', 'N'));

  const cols = loadNodes.length, values = new Float64Array(targets.length * cols);
  const chunk = o.chunk ?? Math.max(200, Math.ceil(cols / 4));
  for (let c0 = 0; c0 < cols; c0 += chunk) {
    const part = loadNodes.slice(c0, c0 + chunk);
    const v = computeInfluenceMatrix3D(base, part, targets);
    for (let t = 0; t < targets.length; t++) for (let k = 0; k < part.length; k++) values[t * cols + c0 + k] = v[t * part.length + k]!;
    o.onProgress?.(0.1 + (0.5 * Math.min(cols, c0 + chunk)) / cols);
    await new Promise((r) => setTimeout(r, 0));
  }

  const road = roadway(spec.deck);
  const sidewalks: Array<[number, number]> = [];
  if (spec.deck.sidewalkLeft > 0) sidewalks.push([road.left, road.left + spec.deck.sidewalkLeft]);
  if (spec.deck.sidewalkRight > 0) sidewalks.push([road.right - spec.deck.sidewalkRight, road.right]);
  const lanesOn = laneBands(spec.deck), lanes = lanesOn.bands.length;
  const length = spec.spans.reduce((n, l) => n + l, 0);
  const smp = sampleDeck({ columns: map.deck.map((c) => ({ t: c.t, s: c.s, node: c.nodes })), roadLeft: road.left, roadRight: road.right, sidewalks }, index, Math.min(0.5, Math.max(0.2, length / 300)));
  const live = {
    code: LIVE_LOAD[spec.code], adtt: spec.loads.adtt, pedestrian: spec.loads.pedestrian, lanes, laneWidth: Math.min(3.6, road.width / Math.max(1, lanes)),
    ...(lanesOn.fixed ? { fixed: lanesOn.bands.map((b): [number, number] => [b.right, b.left]) } : {}),
  };
  const combo = (refs: Array<[number, number]>) => {
    const out = new Float64Array(cols);
    for (const [c, t] of refs) for (let k = 0; k < cols; k++) out[k] += c * values[t * cols + k]!;
    return out;
  };

  const total = plans.reduce((n, p) => n + p.stations.length, 0) + bearingRefs.length;
  let done = 0;
  const lines: LineResult[] = [];
  for (const p of plans) {
    const stations: StationResult[] = [];
    for (const { st, refs } of p.stations) {
      stations.push({ s: st.s, span: st.span, x: st.x, dead: deadAt(p.resp, p.keys, st, forces), ll: Object.fromEntries(p.keys.map((r, i) => [r, liveEnvelope(combo(refs[i]!), smp, { hog: HOG[r] }, live)])) });
      if (++done % 8 === 0) { o.onProgress?.(0.6 + (0.4 * done) / total); await new Promise((r) => setTimeout(r, 0)); }
    }
    lines.push({ kind: p.line.kind, t: p.line.t, width: p.line.width, stations, responses: p.keys });
  }
  const interior = (k: number) => k > 0 && k < spec.spans.length;
  const groups = new Map<string, number[]>();
  map.bearings.forEach((b, i) => { const key = `${b.support}:${b.line}`; groups.set(key, [...(groups.get(key) ?? []), i]); });
  const bearings = [...groups.values()].map((idx): BearingResult => {
    const first = map.bearings[idx[0]!]!, members = idx.map((i) => map.bearings[i]!.member);
    const env = liveEnvelope(combo(idx.map((i) => [-1, bearingRefs[i]!] as [number, number])), smp, { hog: interior(first.support) ? 'max' : null }, live);
    const axial = (k: CaseKey) => members.reduce((n, m) => n - at(forces.get(k), m, 'start').n, 0);
    const horizontal = (k: CaseKey): Horizontal => {
      let vy = 0, vz = 0, move = 0;
      for (const m of members) {
        const f = forces.get(k)?.get(m), el = modelStore.elements.get(m), mv = moves.get(k);
        vy += f?.vyStart ?? 0; vz += f?.vzStart ?? 0;
        const top = el ? mv?.get(el.nodeJ) : undefined, seat = el ? mv?.get(el.nodeI) : undefined;
        if (top && seat) move = Math.max(move, Math.hypot(top.ux - seat.ux, top.uy - seat.uy));
      }
      return { h: Math.hypot(vy, vz), along: Math.abs(vz), move };
    };
    return { support: first.support, line: first.line, member: first.member, members, dead: axial('DC1') + axial('DC2') + axial('DC3'), dw: axial('DW'), ll: env, br: horizontal('BR'), tu: horizontal('TU') };
  });
  o.onProgress?.(1);
  return { lines, bearings, lanes, ms: performance.now() - t0 };
}

function deadAt(resp: Partial<Record<Resp, Coeffs>>, keys: Resp[], st: IdStation, forces: Map<CaseKey, ForceMap>): StationResult['dead'] {
  const out = {} as StationResult['dead'];
  for (const k of CASES) {
    const f = forces.get(k);
    const g = at(f, st.member, st.end), d = at(f, st.deck, st.end);
    out[k] = Object.fromEntries(keys.map((r) => [r, resp[r]!.reduce((n, [c, who, q]) => n + c * (who === 'girder' ? g : d)[q], 0)]));
  }
  return out;
}
