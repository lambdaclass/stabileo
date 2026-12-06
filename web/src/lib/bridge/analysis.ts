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
import { computeInfluenceMatrix3D, input3DToWireObject, solveMultiCase3D, type InfluenceTarget3D } from '../engine/wasm-solver';
import { bridgeJobsInWorkers, poolAvailable, poolWidth, PoolUnavailableError, releaseIdlePool, warmPool, type BridgeJob } from '../engine/solver-pool';
import { ENVELOPE_STRIDE, FORCE_STRIDE, runCasesJob, runEnvelopeJob, type CasesJob, type CasesResult, type EnvelopeJob, type InfluenceJob } from './jobs';
import type { SolverInput3D, SolverLoad3D } from '../engine/types-3d';
import type { BridgeMap, IdLine, IdStation } from './apply';
import type { CaseKey } from './generate';
import { boxProps, rectProps, type SectionProps } from './girders';
import { sampleDeck, type Envelope, type ResponseKind } from './live-load';
import { notionalLanes } from './lm1';
import { girderProps, laneBands, roadway, type BridgeSpec } from './spec';

export type Resp = 'sb' | 'st' | 'sd' | 'm' | 'v';
export const CASES: CaseKey[] = ['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT'];

/** What a cap, a column or a diaphragm reads at its ends: the permanent cases with braking and uniform temperature (per degree), which their combinations factor. */
const PART_CASES: CaseKey[] = [...CASES, 'TU', 'BR'];

export interface StationResult {
  s: number; span: number; x: number;
  dead: Record<CaseKey, Partial<Record<Resp, number>>>;
  ll: Partial<Record<Resp, Envelope>>;
}

/**
 * A line's deflection at the node nearest the middle of a span, downward positive, m: under each
 * permanent case as it was solved (the girders' own on the girders alone) and the live load's,
 * loaded for a deflection (3.6.1.3.2) over the influence surface Maxwell's reciprocity gives: the
 * deck's deflections under a unit load at that node.
 */
export interface SpanDeflection { span: number; s: number; length: number; live: number; dead: Partial<Record<CaseKey, number>> }

export interface LineResult { kind: IdLine['kind']; t: number; width: number; stations: StationResult[]; responses: Resp[]; deflections: SpanDeflection[] }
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

/** A force at a member's end, in its local axes as the solver gives it: N, the shears and the moments, and the torsion T. */
export type PartQ = 'N' | 'Vy' | 'Vz' | 'T' | 'My' | 'Mz';
export interface PartEnd { dead: Partial<Record<CaseKey, Partial<Record<PartQ, number>>>>; ll: Partial<Record<PartQ, Envelope>> }

/** A cap, column or diaphragm: its forces at both ends under each case as solved and under the live load enveloped over its influence surfaces. */
export interface PartResult {
  role: 'cap' | 'column' | 'diaphragm'; member: number; support?: number; span?: number; gap?: number;
  ends: { start: PartEnd; end: PartEnd };
}

export interface BridgeResults { lines: LineResult[]; bearings: BearingResult[]; lanes: number; ms: number; parts: PartResult[] }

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

/** The forces each part's checks read, at both its ends. */
const PART_Q: Record<PartResult['role'], PartQ[]> = { cap: ['My', 'Vz', 'Mz', 'Vy', 'T'], column: ['N', 'My', 'Mz', 'Vy', 'Vz'], diaphragm: ['My', 'Vz'] };
const FIELD: Record<PartQ, string> = { N: 'n', Vy: 'vy', Vz: 'vz', T: 'mx', My: 'my', Mz: 'mz' };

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

/**
 * A strut this soft under a node changes nothing the checks read (its stiffness is some 1e-7 of a
 * girder's), and its axial force, k·uz, makes the node's deflection an influence target: by
 * Maxwell's reciprocity, the row of the deflection there under a unit load at every deck node.
 */
const PROBE_K = 1e-3;

/** Where along each span the live load's deflection is read, as fractions of it; the permanent deflection is read at its middle. */
const DEFLECTION_AT = [0.4, 0.5, 0.6];

/** `input` with a probe strut under each of `nodes`, standing on a node of its own 1 m below, held; and each probe's member. */
export function withProbes(input: SolverInput3D, nodes: readonly number[]): { input: SolverInput3D; members: number[] } {
  const next = (m: Map<number, unknown>) => { let top = 0; for (const k of m.keys()) if (k > top) top = k; return top + 1; };
  const out = { ...input, nodes: new Map(input.nodes), elements: new Map(input.elements), supports: new Map(input.supports), materials: new Map(input.materials), sections: new Map(input.sections) };
  const mat = next(out.materials), sec = next(out.sections);
  out.materials.set(mat, { id: mat, e: PROBE_K / (1000 * 1e-3), nu: 0.2 });
  out.sections.set(sec, { id: sec, name: 'probe', a: 1e-3, iy: 1e-9, iz: 1e-9, j: 1e-9 });
  const members: number[] = [];
  for (const nodeId of nodes) {
    const n = out.nodes.get(nodeId)!;
    const foot = next(out.nodes), el = next(out.elements), sup = next(out.supports);
    out.nodes.set(foot, { id: foot, x: n.x, y: n.y, z: n.z - 1 });
    out.supports.set(sup, { nodeId: foot, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true });
    out.elements.set(el, { id: el, type: 'truss', nodeI: foot, nodeJ: nodeId, materialId: mat, sectionId: sec, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false });
    members.push(el);
  }
  return { input: out, members };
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

interface EndForces { nStart: number; nEnd: number; myStart: number; myEnd: number; vzStart: number; vzEnd: number; vyStart: number; vyEnd: number; mzStart: number; mzEnd: number; mxStart: number; mxEnd: number }
type ForceMap = Map<number, EndForces>;
type MoveMap = Map<number, { ux: number; uy: number; uz: number }>;

/** Members past which a bridge's workers are let go after its run: their heaps hold several hundred MB each. */
const LARGE_BRIDGE = 2000;

/**
 * How many workers a bridge of `members` can take at once: each holds the model and its
 * factorization, about 50 MB plus 0.1 MB per member, within half the memory the browser reports.
 */
function workersFor(members: number): number {
  const gb = (typeof navigator !== 'undefined' && (navigator as { deviceMemory?: number }).deviceMemory) || 4;
  return Math.max(1, Math.floor((gb * 1024 * 0.5) / (50 + 0.1 * members)));
}

/** The smallest influence job of this bridge: one column or bearing on its fixed seat, loaded at its top. */
function warmJob(input: SolverInput3D): InfluenceJob | undefined {
  const fixed = new Set([...input.supports.values()].map((s) => s.nodeId));
  for (const e of input.elements.values()) {
    const seat = fixed.has(e.nodeI) ? e.nodeI : fixed.has(e.nodeJ) ? e.nodeJ : null;
    if (seat === null || e.type === 'truss') continue;
    return { solver: input3DToWireObject(only(input, new Set([e.id]))), loadNodes: [seat === e.nodeI ? e.nodeJ : e.nodeI], targets: [{ kind: 'member', elementId: e.id, end: 'start', quantity: 'N' }] };
  }
  return undefined;
}

function caseMaps(results: CasesResult[], forces: Map<CaseKey, ForceMap>, moves: Map<CaseKey, MoveMap>): void {
  for (const r of results) {
    const f: ForceMap = new Map(), m: MoveMap = new Map();
    for (let i = 0; i < r.forces.length; i += FORCE_STRIDE) {
      const v = r.forces;
      f.set(v[i]!, {
        nStart: v[i + 1]!, nEnd: v[i + 2]!, myStart: v[i + 3]!, myEnd: v[i + 4]!, vzStart: v[i + 5]!, vzEnd: v[i + 6]!,
        vyStart: v[i + 7]!, vyEnd: v[i + 8]!, mzStart: v[i + 9]!, mzEnd: v[i + 10]!, mxStart: v[i + 11]!, mxEnd: v[i + 12]!,
      });
    }
    for (let i = 0; i < r.moves.length; i += 4) m.set(r.moves[i]!, { ux: r.moves[i + 1]!, uy: r.moves[i + 2]!, uz: r.moves[i + 3]! });
    forces.set(r.name as CaseKey, f); moves.set(r.name as CaseKey, m);
  }
}

const yieldToUi = () => new Promise((r) => setTimeout(r, 0));

/**
 * Run jobs of one kind in the solver pool's workers, all at once; where there are none, here one
 * after another, letting the page breathe between them.
 */
async function runJobs<I, O>(type: BridgeJob, inputs: I[], local: (input: I) => O, onEach: (i: number) => void): Promise<O[]> {
  try {
    return (await bridgeJobsInWorkers(type, inputs, onEach)) as O[];
  } catch (e) {
    if (!(e instanceof PoolUnavailableError)) throw e;
    const out: O[] = [];
    for (let i = 0; i < inputs.length; i++) { out.push(local(inputs[i]!)); onEach(i); await yieldToUi(); }
    return out;
  }
}

const at = (f: ForceMap | undefined, id: number | undefined, end: 'start' | 'end'): Forces => {
  const e = id === undefined ? undefined : f?.get(id);
  if (!e) return { n: 0, my: 0, vz: 0 };
  return end === 'start' ? { n: e.nStart, my: e.myStart, vz: e.vzStart } : { n: e.nEnd, my: e.myEnd, vz: e.vzEnd };
};

export interface RunOptions { onProgress?: (done: number) => void }

/** Solve the bridge in the model: dead loads by stage and the live load envelope at every station and bearing. */
export async function analyzeBridge(spec: BridgeSpec, map: BridgeMap, o: RunOptions = {}): Promise<BridgeResults> {
  const t0 = performance.now();
  const full = modelStore.buildSolverInput3D(false, false);
  if (!full) throw new Error('bridge: the model cannot be solved');
  const caseLoads = caseSolverLoads3D(modelData() as never, modelStore.model.loadCases, false, false, full);
  const loadsOf = (k: CaseKey) => { const id = map.cases[k]; return id === undefined ? [] : caseLoads.get(id) ?? []; };
  const erected = only(full, new Set(map.erected)), base = only(full, new Set(map.elements));
  const wireBase = input3DToWireObject(base);
  const stage = (input: SolverInput3D, wire: Record<string, unknown>, keys: CaseKey[]): CasesJob => ({
    solver: wire, cases: keys.map((k) => ({ name: k, loads: loadsOn(input, loadsOf(k)) })).filter((c) => c.loads.length > 0),
  });
  const caseJobs = [stage(erected, input3DToWireObject(erected), ['DC1', 'DC2', 'PS']), stage(base, wireBase, ['DC3', 'DW', 'PSLT', 'TU', 'BR'])].filter((j) => j.cases.length > 0);
  const forces = new Map<CaseKey, ForceMap>(), moves = new Map<CaseKey, MoveMap>();

  const loadNodes = [...new Set(map.deck.flatMap((c) => c.nodes))].filter((id) => base.nodes.has(id));
  const index = new Map(loadNodes.map((id, i) => [id, i]));
  const targets: InfluenceTarget3D[] = [];
  const tIndex = new Map<string, number>();
  const target = (member: number, end: 'start' | 'end', q: PartQ) => {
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
  const deflAt = map.lines.flatMap((line, li) => [...new Set(line.stations.map((st) => st.span))].flatMap((k) => {
    const sts = line.stations.filter((st) => st.span === k);
    const length = sts[sts.length - 1]!.s - sts[0]!.s;
    const near = (x: number) => sts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    const picks = new Map<number, { li: number; span: number; node: number; s: number; length: number; mid: boolean }>();
    for (const x of DEFLECTION_AT) {
      const st = near(x), prev = picks.get(st.node);
      picks.set(st.node, { li, span: k, node: st.node, s: st.s, length, mid: (prev?.mid ?? false) || x === 0.5 });
    }
    return [...picks.values()];
  })).filter((d) => base.nodes.has(d.node));
  const { input: probed, members: probeMembers } = withProbes(base, deflAt.map((d) => d.node));
  const probes = probeMembers.map((m) => target(m, 'start', 'N'));
  const pieces = (map.parts ?? []).filter((p) => base.elements.has(p.member));
  const partRefs = pieces.map((p) => (['start', 'end'] as const).map((end) => PART_Q[p.role].map((q) => target(p.member, end, q))));
  const wireProbed = input3DToWireObject(probed);

  const cols = loadNodes.length, values = new Float64Array(targets.length * cols);
  const width = poolAvailable() ? Math.min(poolWidth(), workersFor(base.elements.size)) : 1;
  const parts = Math.max(1, Math.min(Math.ceil(cols / 60), Math.max(width, Math.ceil(cols / 800))));
  const slices = Array.from({ length: parts }, (_, p) => loadNodes.slice(Math.floor((p * cols) / parts), Math.floor(((p + 1) * cols) / parts)));
  const starts = slices.map((_, p) => Math.floor((p * cols) / parts));
  let finished = 0;
  const tick = () => o.onProgress?.((0.6 * ++finished) / (parts + caseJobs.length));
  const warm = width > 1 ? warmJob(base) : undefined;
  if (warm) await warmPool('bridge-influence', warm, width).catch((e) => { if (!(e instanceof PoolUnavailableError)) throw e; });
  const [staged, influence] = await Promise.all([
    runJobs('bridge-cases', caseJobs, (j) => runCasesJob(j, solveMultiCase3D), tick),
    runJobs<InfluenceJob, Float64Array>('bridge-influence', slices.map((part) => ({ solver: wireProbed, loadNodes: part, targets })), (j) => computeInfluenceMatrix3D(probed, j.loadNodes, j.targets), tick),
  ]);
  for (const r of staged) caseMaps(r, forces, moves);
  influence.forEach((v, p) => {
    const n = slices[p]!.length, c0 = starts[p]!;
    for (let t = 0; t < targets.length; t++) values.set(v.subarray(t * n, (t + 1) * n), t * cols + c0);
  });

  const road = roadway(spec.deck);
  const sidewalks: Array<[number, number]> = [];
  if (spec.deck.sidewalkLeft > 0) sidewalks.push([road.left, road.left + spec.deck.sidewalkLeft]);
  if (spec.deck.sidewalkRight > 0) sidewalks.push([road.right - spec.deck.sidewalkRight, road.right]);
  const lanesOn = laneBands(spec.deck), lanes = spec.code === 'eurocode' ? notionalLanes(road.width).count : lanesOn.bands.length;
  const length = spec.spans.reduce((n, l) => n + l, 0);
  const smp = sampleDeck({ columns: map.deck.map((c) => ({ t: c.t, s: c.s, node: c.nodes })), roadLeft: road.left, roadRight: road.right, sidewalks }, index, Math.min(0.5, Math.max(0.2, length / 300)));
  const live: EnvelopeJob['live'] = {
    adtt: spec.loads.adtt, pedestrian: spec.loads.pedestrian, lanes, laneWidth: Math.min(3.6, road.width / Math.max(1, lanes)), roadway: road.width,
    ...(lanesOn.fixed ? { fixed: lanesOn.bands.map((b): [number, number] => [b.right, b.left]) } : {}),
  };

  const interior = (k: number) => k > 0 && k < spec.spans.length;
  const groups = new Map<string, number[]>();
  map.bearings.forEach((b, i) => { const key = `${b.support}:${b.line}`; groups.set(key, [...(groups.get(key) ?? []), i]); });
  const bearingGroups = [...groups.values()];
  type Item = EnvelopeJob['items'][number];
  const items: Item[] = [];
  for (const p of plans) for (const { refs } of p.stations) p.keys.forEach((r, i) => items.push({ refs: refs[i]!, hog: HOG[r] }));
  for (const idx of bearingGroups) items.push({ refs: idx.map((i) => [-1, bearingRefs[i]!] as [number, number]), hog: interior(map.bearings[idx[0]!]!.support) ? 'max' : null });
  probes.forEach((t) => items.push({ refs: [[-1 / PROBE_K, t]], hog: null, deflection: true }));
  const partHog = (p: (typeof pieces)[number], q: PartQ): Item['hog'] => (p.role === 'column' && q === 'N' ? 'min' : p.support !== undefined && interior(p.support) ? 'both' : null);
  pieces.forEach((p, i) => partRefs[i]!.forEach((qs) => qs.forEach((t, k) => items.push({ refs: [[1, t]], hog: partHog(p, PART_Q[p.role][k]!) }))));
  const envelopes = await envelopesOf(items, values, cols, { smp, code: spec.code, live }, width, (done) => o.onProgress?.(0.6 + 0.4 * done));
  let next = 0;
  const lines: LineResult[] = plans.map((p) => ({
    kind: p.line.kind, t: p.line.t, width: p.line.width, responses: p.keys,
    stations: p.stations.map(({ st }) => ({ s: st.s, span: st.span, x: st.x, dead: deadAt(p.resp, p.keys, st, forces), ll: Object.fromEntries(p.keys.map((r) => [r, envelopes[next++]!])) })),
    deflections: [],
  }));
  const bearings = bearingGroups.map((idx): BearingResult => {
    const first = map.bearings[idx[0]!]!, members = idx.map((i) => map.bearings[i]!.member);
    const env = envelopes[next++]!;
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
  const spanDefl = new Map<string, SpanDeflection & { li: number }>();
  for (const d of deflAt) {
    const env = envelopes[next++]!, live = Math.max(env.max, -env.min);
    const dead: Partial<Record<CaseKey, number>> = {};
    for (const k of CASES) { const m = moves.get(k)?.get(d.node); if (m) dead[k] = -m.uz; }
    const key = `${d.li}:${d.span}`, prev = spanDefl.get(key);
    if (!prev) spanDefl.set(key, { li: d.li, span: d.span, s: d.s, length: d.length, live, dead });
    else {
      if (live > prev.live) { prev.live = live; prev.s = d.s; }
      if (d.mid) prev.dead = dead;
    }
  }
  for (const { li, ...d } of spanDefl.values()) lines[li]!.deflections.push(d);
  const partResults = pieces.map((p): PartResult => {
    const endOf = (end: 'start' | 'end'): PartEnd => {
      const qs = PART_Q[p.role], dead: PartEnd['dead'] = {};
      for (const k of PART_CASES) {
        const f = forces.get(k)?.get(p.member);
        if (f) dead[k] = Object.fromEntries(qs.map((q) => [q, f[`${FIELD[q]}${end === 'start' ? 'Start' : 'End'}` as keyof EndForces]]));
      }
      return { dead, ll: Object.fromEntries(qs.map((q) => [q, envelopes[next++]!])) };
    };
    const start = endOf('start'), end = endOf('end');
    return { role: p.role, member: p.member, ...(p.support !== undefined ? { support: p.support } : {}), ...(p.span !== undefined ? { span: p.span } : {}), ...(p.gap !== undefined ? { gap: p.gap } : {}), ends: { start, end } };
  });
  o.onProgress?.(1);
  if (base.elements.size > LARGE_BRIDGE) releaseIdlePool();
  return { lines, bearings, lanes, ms: performance.now() - t0, parts: partResults };
}

/** The envelopes of `items`, in groups that each carry only the influence rows they read. */
async function envelopesOf(items: EnvelopeJob['items'], values: Float64Array, cols: number, common: Pick<EnvelopeJob, 'smp' | 'code' | 'live'>, width: number, onProgress: (done: number) => void): Promise<Envelope[]> {
  const count = Math.max(1, Math.min(items.length, width * 3));
  const jobs: EnvelopeJob[] = [];
  for (let g = 0; g < count; g++) {
    const part = items.slice(Math.floor((g * items.length) / count), Math.floor(((g + 1) * items.length) / count));
    const local = new Map<number, number>();
    for (const it of part) for (const [, r] of it.refs) if (!local.has(r)) local.set(r, local.size);
    const rows = new Float64Array(local.size * cols);
    for (const [r, l] of local) rows.set(values.subarray(r * cols, (r + 1) * cols), l * cols);
    jobs.push({ ...common, rows, cols, items: part.map((it) => ({ hog: it.hog, refs: it.refs.map(([c, r]): [number, number] => [c, local.get(r)!]) })) });
  }
  let done = 0;
  const out = await runJobs('bridge-envelopes', jobs, runEnvelopeJob, () => onProgress(++done / count));
  return out.flatMap((r) => Array.from({ length: r.length / ENVELOPE_STRIDE }, (_, i) => ({ max: r[ENVELOPE_STRIDE * i]!, min: r[ENVELOPE_STRIDE * i + 1]!, freqMax: r[ENVELOPE_STRIDE * i + 2]!, freqMin: r[ENVELOPE_STRIDE * i + 3]! })));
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
