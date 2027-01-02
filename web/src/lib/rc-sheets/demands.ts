import { computeDiagram3D, shiftedMomentStations } from '../engine/diagrams-3d';
import type { SoftKind } from '../model/seismic-design';
import type { SoftFactor } from '../engine/design/seismic/soft-storey';
import { buildCriticalStations, extractForcesAtStation, prepareStationReader, type StationForces } from '../engine/station-forces';
import { DIAGRAM_EXTREMA_UNAVAILABLE, sortedStations } from '../engine/member-diagram';
import { shellCentreRows, shellLocalAxes, type ShellCentreRow, type ShellModel } from '../engine/shell-results';
import { woodArmer } from '../engine/wood-armer';
import { effectiveFlange, type FlangeSide } from '../codes/cirsoc201/effective-flange';
import { centroidRise } from './moment-axis';
import type { SlabBeside } from '../engine/design/beam-flange';
import { beamRectangle, isRectangle } from './section-shape';
import { momentWithinShells, wallBaseEdges, wallBaseResultants } from './wall-design';
import { joinedIntervals, lintelCut, lintelOf, openingBoxes, pierCuts, pierHeight } from './wall-openings';
import type { AnalysisResults3D, ElementForces3D } from '../engine/types-3d';
import type { BeamComboForces, BeamDemand, BeamEnd, SectionEnv, SupportPost, TwistedMoment } from './beam-row';
import type { ColumnCase, ColumnDemand, ColumnSway } from './column-row';
import type { StoreyStability, StoreyCaseStability } from '../engine/design/sway';
import type { SlabComboForces, SlabDemand, SlabFace } from './slab-row';
import type { LintelCombo, WallComboForces, WallDemand } from './wall-row';
import type { PunchingDemand } from './punching-row';
import { withSlabEdges, type SlabJointForce } from './slab-punching';
import { withSlabOpenings } from '../engine/detailing/slab-openings';
import type { Signed } from './types';
import type { LevelGeometry, PlanBeam, PlanColumn } from './slab-plan';
import type { CutForces } from './piers';
import { computeLocalAxes3D, memberRoll, sectionTurn, statedLocalY } from '../engine/local-axes-3d';
import { planAxes, planExtent, planSection, type PlanSection } from '../engine/section-in-plan';
import { memberOffsetAt, memberReferenceLine } from '../engine/member-offsets';
import { slabContour, type ContourEdge } from '../engine/detailing/slab-free-edge';
import { holds, meets } from './support-end';
import { unbentPoints, withLesser, type FacePairs } from './pulled-through';
import { resolveShellOffsetGlobal } from '../engine/shell-offsets';

type Pt = { id: number; x: number; y: number; z?: number };
export type El = { id: number; nodeI: number; nodeJ: number; sectionId: number; type?: string; rollAngle?: number; localYx?: number; localYy?: number; localYz?: number; offset?: import('../model/element-3d-metadata').MemberOffset; slabRib?: number };

export interface SheetStoreyStability extends StoreyStability {
  byCombo: Map<string, StoreyCaseStability>;
}

export interface DemandGroup {
  id: number; name: string; kind: string;
  /** A slab whose sloped shells the stairs design, never the slab panels: declared a stair, or recognized rather than declared a slab. */
  stair?: boolean;
  level?: string;
  /** The physical element's typology (`TYPOLOGIES`), which says how it is built. */
  typology?: string;
  /** A slab's openings in plan, each its outline, m. */
  holes?: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>>;
  /** A wall storey's doors and windows, along it from its start and up from its base, m. */
  openings?: ReadonlyArray<{ offset: number; width: number; sill: number; height: number }>;
  elements: number[]; quads: number[]; plates: number[];
}

export interface DemandSet {
  name: string;
  result: AnalysisResults3D;
  /** The factor the combination gives each of the input's `dead` cases, in their order. */
  deadFactors?: readonly number[];
  /** The combination carries an earthquake case. */
  seismic?: boolean;
  /** Its earthquake cases alone at their factors, where `result` is first order. */
  quake?: AnalysisResults3D;
  /** Its wind and earthquake cases at their factors, first order: what sways a storey. */
  lateral?: AnalysisResults3D;
  /** Where `result` was solved with P-Delta, the same combination first order. */
  firstOrder?: AnalysisResults3D;
}

export interface DemandInput {
  nodes: ReadonlyMap<number, Pt>;
  elements: ReadonlyMap<number, El>;
  sections: ReadonlyMap<number, { id: number; b?: number; h?: number; a?: number; rotation?: number; shape?: string; tw?: number; tf?: number }>;
  supportNodes: ReadonlySet<number>;
  /** Nodes something other than a member or a shell gives a moment to. */
  actedNodes?: ReadonlySet<number>;
  shells: ShellModel;
  groups: readonly DemandGroup[];
  sets: readonly DemandSet[];
  /** The dead-load cases at factor 1, for the sustained part of a column's load. */
  dead?: readonly AnalysisResults3D[];
  psi?: (elementId: number) => { psiA: number; psiB: number };
  /** The name of the level at an elevation, m. */
  levelAt?: (z: number) => string;
  /** Elevations of the levels, m, where a wall is cut into storeys. */
  levelZs?: readonly number[];
  /** What a member of a storey declared soft, by the height of its top, multiplies its forces by in the combinations with earthquake; null where the storey is not one. */
  softStorey?: (kind: SoftKind, zTop: number) => SoftFactor | null;
  /** Moments at the support faces and shear and torsion at d from them, instead of at the axes. */
  faces?: boolean;
  /** Beams' moments left about their sections' centroids, as curvature takes them, and not about mid-depth, as the strength checks do. */
  centroidMoments?: boolean;
  /** Each station of a beam keeps every combination's moment with the torsion that acts with it. */
  torsionBends?: true;
  /** A column element's storey as read for sway. */
  storeyOf?: (elementId: number) => SheetStoreyStability | undefined;
  /** Half the support's extent along the beam at an element's end, m. */
  faceOffset?: (elementId: number, end: 'i' | 'j') => number;
  /** From a beam's axis end to its column's far face, m, where the column stands off the beam's node. */
  outerFace?: (elementId: number, end: 'i' | 'j') => number | undefined;
  /** The slab beside a beam element as flange sides, none where it has no slab; given only when beams are designed with the slab as a compression flange (Table 6.3.2.1), and undefined for a beam left out of it. */
  flangeSides?: (elementId: number) => readonly FlangeSide[] | 'unknown' | undefined;
  /** On how many sides a beam element has slab. */
  slabSides?: (elementId: number) => number;
  /** The slabs beside a beam element, for its drawing (`beamSlabsBeside`). */
  slabsBeside?: (elementId: number) => readonly SlabBeside[] | undefined;
  /** A member's local axes as the solve builds them; absent, they are built from its nodes and roll. */
  axesOf?: (elementId: number) => { ex: V3; ey: V3; ez: V3 } | null;
}

const zOf = (p: Pt | undefined) => p?.z ?? 0;
const VERTICAL = 0.9;
const SLAB_FACE_KEYS = ['bottomX', 'bottomY', 'topX', 'topY'] as const;

function direction(m: DemandInput, e: El): [number, number, number] {
  const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
  if (!a || !b) return [0, 0, 0];
  const v: [number, number, number] = [b.x - a.x, b.y - a.y, zOf(b) - zOf(a)];
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const FRAMED_SQUARE = 1e-3;
const FRAMED_SKEW = Math.sin((10 * Math.PI) / 180);
const isVertical = (m: DemandInput, e: El) => Math.abs(direction(m, e)[2]) > VERTICAL;
export const lengthOf = (m: DemandInput, e: El) => {
  const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, zOf(b) - zOf(a)) : 0;
};

export function incidence(m: DemandInput): Map<number, El[]> {
  const out = new Map<number, El[]>();
  for (const e of m.elements.values()) for (const n of [e.nodeI, e.nodeJ]) { const l = out.get(n); if (l) l.push(e); else out.set(n, [e]); }
  return out;
}

export function chain(m: DemandInput, ids: readonly number[]): Array<{ e: El; forward: boolean }> | null {
  const els = ids.map((id) => m.elements.get(id)).filter((e): e is El => !!e);
  if (!els.length) return null;
  const deg = new Map<number, number>();
  for (const e of els) for (const n of [e.nodeI, e.nodeJ]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const ends = [...deg].filter(([, d]) => d === 1).map(([n]) => n);
  if (ends.length !== 2) return null;
  const start = ends.sort((a, b) => {
    const p = m.nodes.get(a)!, q = m.nodes.get(b)!;
    return zOf(p) - zOf(q) || p.x - q.x || p.y - q.y;
  })[0]!;
  const left = new Set(els);
  const out: Array<{ e: El; forward: boolean }> = [];
  let at = start;
  while (left.size) {
    const next = [...left].find((e) => e.nodeI === at || e.nodeJ === at);
    if (!next) return null;
    left.delete(next);
    const forward = next.nodeI === at;
    out.push({ e: next, forward });
    at = forward ? next.nodeJ : next.nodeI;
  }
  return out;
}

interface Station { x: number; s: StationForces }

const forcesById = new WeakMap<DemandSet['result'], Map<number, ElementForces3D>>();
function forcesOf(set: DemandSet): Map<number, ElementForces3D> {
  let by = forcesById.get(set.result);
  if (!by) { by = new Map(set.result.elementForces.map((f) => [f.elementId, f])); forcesById.set(set.result, by); }
  return by;
}

type KeyedRows = { rows: ShellCentreRow[]; at: Map<string, number> };
const shellRowsOf = new WeakMap<DemandSet['result'], WeakMap<ShellModel, KeyedRows>>();
/** The shells' centre rows of one result, computed once, in their own order, for the shells of `keys`. */
function shellRowsIn(set: DemandSet, shells: ShellModel, keys: ReadonlySet<string>): ShellCentreRow[] {
  let byModel = shellRowsOf.get(set.result);
  if (!byModel) { byModel = new WeakMap(); shellRowsOf.set(set.result, byModel); }
  let k = byModel.get(shells);
  if (!k) {
    const rows = shellCentreRows(set.result, shells);
    k = { rows, at: new Map(rows.map((r, i) => [`${r.kind === 'quad' ? 'q' : 'p'}${r.id}`, i])) };
    byModel.set(shells, k);
  }
  const idx: number[] = [];
  for (const key of keys) { const i = k.at.get(key); if (i !== undefined) idx.push(i); }
  return idx.sort((a, b) => a - b).map((i) => k.rows[i]!);
}

/**
 * The stations a member's forces are read at for design: the critical ones (load positions, zero
 * shear, quarters), or, where the diagram's extrema cannot be resolved (a peak on a load's
 * discontinuity), 40 equal divisions with the loads' positions and edges, where those peaks stand.
 */
export function designStations(ef: ElementForces3D): number[] {
  try {
    return buildCriticalStations(ef);
  } catch (err) {
    if ((err as Error).message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw err;
    const L = ef.length > 0 ? ef.length : 1;
    const at = [...(ef.pointLoadsY ?? []), ...(ef.pointLoadsZ ?? [])].map((p) => p.a / L);
    const edges = [...(ef.distributedLoadsY ?? []), ...(ef.distributedLoadsZ ?? [])].flatMap((d) => [d.a / L, d.b / L]);
    const ts = [...Array.from({ length: 41 }, (_, k) => k / 40), ...at, ...edges].filter((t) => t >= 0 && t <= 1).map((t) => Math.round(t * 1e9) / 1e9);
    return [...new Set(ts)].sort((a, b) => a - b);
  }
}

type Reading = (m: DemandInput, e: El, f: StationForces) => StationForces;

const NO_FACTOR: SoftFactor = { moment: 1, shear: 1 };

function softOf(m: DemandInput, e: El, set: DemandSet): SoftFactor {
  if (!set.seismic || !m.softStorey) return NO_FACTOR;
  const top = Math.max(zOf(m.nodes.get(e.nodeI)), zOf(m.nodes.get(e.nodeJ)));
  return m.softStorey(isVertical(m, e) ? 'column' : 'beam', top) ?? NO_FACTOR;
}
const amplified = (f: StationForces, k: SoftFactor): StationForces =>
  (k.moment === 1 && k.shear === 1 ? f : { ...f, my: f.my * k.moment, mz: f.mz * k.moment, vy: f.vy * k.shear, vz: f.vz * k.shear });

const NO_FORCES: StationForces = { t: 0, x: 0, n: 0, vy: 0, vz: 0, my: 0, mz: 0, torsion: 0 };

/** The design stations of a member with those a reading needs that puts some of the axial force into the moment. */
function stationsRead(m: DemandInput, e: El, ef: ElementForces3D, read: Reading, soft: SoftFactor): number[] {
  const ts = designStations(ef), n = read(m, e, { ...NO_FORCES, n: 1 }).my;
  const more = n ? shiftedMomentStations(ef, { my: read(m, e, amplified({ ...NO_FORCES, my: 1 }, soft)).my, n }) : [];
  return more.length ? sortedStations([...ts, ...more]) : ts;
}

export function runStations(m: DemandInput, run: Array<{ e: El; forward: boolean }>, set: DemandSet, read: Reading, factor?: SoftFactor): Station[] {
  const by = forcesOf(set);
  const extract = prepareStationReader();
  const out: Station[] = [];
  let offset = 0;
  for (const { e, forward } of run) {
    const L = lengthOf(m, e);
    const ef: ElementForces3D | undefined = by.get(e.id);
    const soft = factor ?? softOf(m, e, set);
    if (ef) for (const t of stationsRead(m, e, ef, read, soft)) {
      const x = offset + (forward ? t : 1 - t) * L;
      const left = read(m, e, amplified(extract(ef, t), soft));
      out.push({ x, s: left });
      if (t < 1) {
        const right = read(m, e, amplified(extract(ef, { t, right: true }), soft));
        if (right.n !== left.n || right.my !== left.my || right.mz !== left.mz || right.vz !== left.vz || right.vy !== left.vy || right.torsion !== left.torsion) out.push({ x, s: right });
      }
    }
    offset += L;
  }
  return out;
}

/** Where along a run any combination puts a concentrated load, m from its start. */
function pointLoadsAlong(m: DemandInput, run: ReadonlyArray<{ e: El; forward: boolean }>): number[] {
  const out: number[] = [];
  let offset = 0;
  for (const { e, forward } of run) {
    const L = lengthOf(m, e);
    for (const set of m.sets) {
      const ef = forcesOf(set).get(e.id);
      for (const p of [...(ef?.pointLoadsY ?? []), ...(ef?.pointLoadsZ ?? [])]) if (Math.abs(p.p) > 1e-9) out.push(offset + (forward ? p.a : L - p.a));
    }
    offset += L;
  }
  offset = 0;
  run.slice(0, -1).forEach((left, i) => {
    offset += lengthOf(m, left.e);
    const right = run[i + 1]!;
    if (m.sets.some((set) => shearJumps(forcesOf(set), left, right))) out.push(offset);
  });
  return out;
}

function shearJumps(by: Map<number, ElementForces3D>, left: { e: El; forward: boolean }, right: { e: El; forward: boolean }): boolean {
  const a = by.get(left.e.id), b = by.get(right.e.id);
  if (!a || !b) return false;
  const fa = extractForcesAtStation(a, left.forward ? 1 : 0), fb = extractForcesAtStation(b, right.forward ? 0 : 1);
  const sa = left.forward ? 1 : -1, sb = right.forward ? 1 : -1;
  return (['vy', 'vz'] as const).some((k) => {
    const va = sa * fa[k], vb = sb * fb[k];
    return Math.abs(va - vb) > 1e-6 * Math.max(1, Math.abs(va), Math.abs(vb));
  });
}

/** The least width and depth among a column's pieces: a piece of smaller section is checked with no more than it has. Null where one is no rectangle. */
function smallestSection(m: DemandInput, run: ReadonlyArray<{ e: El }>): { b: number; h: number } | null {
  const secs = run.map(({ e }) => m.sections.get(e.sectionId));
  if (!secs.every(isRectangle)) return null;
  return { b: Math.min(...secs.map((x) => x!.b!)), h: Math.min(...secs.map((x) => x!.h!)) };
}

type Turned = Pick<DemandInput, 'nodes' | 'sections'>;
const turnOf = (m: Turned, e: El): number => {
  const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
  return (((a && b ? sectionTurn(e, a, b, m.sections) : memberRoll(e, m.sections)) % 360) + 360) % 360;
};
const upsideDown = (m: DemandInput, e: El): boolean => { const r = turnOf(m, e); return r > 90 && r < 270; };
const quarterOf = (m: Turned, e: El): 'upright' | 'turned' | null => {
  const r = turnOf(m, e) % 180;
  return r < 5 || r > 175 ? 'upright' : Math.abs(r - 90) < 5 ? 'turned' : null;
};

/** A beam's forces along the axes its section has when it stands: z the side of the section that is vertical, upwards, so that a positive My is sagging however the section was turned. */
export function bending(m: DemandInput, e: El, f: StationForces): StationForces {
  const r = turnOf(m, e), quarters = quarterOf(m, e) ? Math.round(r / 90) % 4 : r > 90 && r < 270 ? 2 : 0;
  const c = [1, 0, -1, 0][quarters]!, s = [0, 1, 0, -1][quarters]!;
  return { ...f, my: c * f.my - s * f.mz + 0, mz: s * f.my + c * f.mz + 0, vy: c * f.vy - s * f.vz + 0, vz: s * f.vy + c * f.vz + 0 };
}

/** How far the axis of a T or an inverted L, its centroid, stands above the middle of the depth it has as placed, m: below it, negative, where it hangs upside down. */
function axisRise(m: DemandInput, e: El): number {
  const s = m.sections.get(e.sectionId), web = beamRectangle(s);
  if (!web || isRectangle(s) || quarterOf(m, e) === 'turned') return 0;
  return centroidRise(web.b, web.h, { bf: s!.b!, hf: s!.tf! }) * (upsideDown(m, e) ? -1 : 1);
}

/** A beam's forces with the moment about mid-depth, where the sheets take a section's strength. */
function aboutMidDepth(m: DemandInput, e: El, f: StationForces): StationForces {
  const s = bending(m, e, f), rise = axisRise(m, e);
  return rise && s.n ? { ...s, my: s.my - s.n * rise } : s;
}

/** The rectangle a beam is designed with as its section stands; null for a shape the sheets do not design, a T or an inverted L on its side among them. */
export function sectionAsBent(m: Turned, e: El): { b: number; h: number } | null {
  const s = m.sections.get(e.sectionId), r = beamRectangle(s);
  if (!r || quarterOf(m, e) !== 'turned') return r;
  return isRectangle(s) ? { b: r.h, h: r.b } : null;
}

function bendingSection(m: DemandInput, run: ReadonlyArray<{ e: El }>): { b: number; h: number } | null {
  const secs = run.map(({ e }) => sectionAsBent(m, e));
  if (!secs.every((x) => x)) return null;
  return { b: Math.min(...secs.map((x) => x!.b)), h: Math.min(...secs.map((x) => x!.h)) };
}

function spanStations(L: number, extra: readonly number[]): number[] {
  const byKey = new Map<number, number>();
  for (const x of [...extra, ...Array.from({ length: 33 }, (_, i) => (i / 32) * L)]) {
    const at = Math.min(L, Math.max(0, x)), key = Math.round(at * 1e4);
    if (!byKey.has(key)) byKey.set(key, at);
  }
  return [...byKey.values()].sort((p, q) => p - q);
}

/** The most shear of the combinations with the earthquake taken 2.5 times (E.060 21.4.3 (b)); undefined where one's earthquake part cannot be told apart. */
function amplifiedShears(m: DemandInput, shearsOf: (set: DemandSet) => ReadonlyArray<readonly [number, number]> | undefined): [number, number] | undefined {
  const quakes = m.sets.filter((s) => s.seismic);
  if (!quakes.length || quakes.some((s) => !s.quake)) return undefined;
  const most: [number, number] = [0, 0];
  for (const set of quakes) {
    const all = shearsOf(set), own = shearsOf({ ...set, result: set.quake! });
    if (!all || !own || all.length !== own.length) return undefined;
    all.forEach((v, i) => { for (const k of [0, 1] as const) most[k] = Math.max(most[k], Math.abs(v[k]) + 1.5 * Math.abs(own[i]![k])); });
  }
  return most;
}

function forcesAt(m: DemandInput, run: Array<{ e: El; forward: boolean }>, set: DemandSet, x: number, read: Reading, extract: typeof extractForcesAtStation): StationForces | undefined {
  const by = forcesOf(set);
  let offset = 0;
  for (const { e, forward } of run) {
    const L = lengthOf(m, e);
    if (x <= offset + L + 1e-9) {
      const ef = by.get(e.id);
      if (!ef || L <= 0) return undefined;
      const local = Math.min(1, Math.max(0, (x - offset) / L));
      const f = read(m, e, amplified(extract(ef, forward ? local : 1 - local), softOf(m, e, set)));
      // Along the line read backwards a member's shear changes sign; its bending moment does not.
      return forward ? f : { ...f, vy: -f.vy, vz: -f.vz };
    }
    offset += L;
  }
  return undefined;
}

const emptySection = (x: number): SectionEnv => ({ x, pos: { value: 0 }, neg: { value: 0 }, nPos: 0, nNeg: 0 });

const axialAtZero = (value: number, m: number, n: number, kept: number, sign: 1 | -1) => !(value > 0) && Math.abs(m) <= 1e-9 && sign * n > Math.max(0, sign * kept);

function take(env: SectionEnv, m: number, n: number, combo: string): void {
  if (m > env.pos.value) { env.pos = { value: m, source: { combo, x: env.x } }; env.nPos = n; }
  else if (axialAtZero(env.pos.value, m, n, env.nPos, -1)) env.nPos = n;
  if (-m > env.neg.value) { env.neg = { value: -m, source: { combo, x: env.x } }; env.nNeg = n; }
  else if (axialAtZero(env.neg.value, m, n, env.nNeg, 1)) env.nNeg = n;
}

/** A span modelled with a T section: its web, and the flange its section draws. */
function teeOf(m: DemandInput, span: ReadonlyArray<{ e: El }>): { bw: number; bf: number; hf: number } | null {
  const secs = span.map(({ e }) => m.sections.get(e.sectionId));
  if (!secs.every((x) => x?.shape === 'T' && x.tw && x.tf && x.b && x.h)) return null;
  return { bw: Math.min(...secs.map((x) => x!.tw!)), bf: Math.min(...secs.map((x) => x!.b!)), hf: Math.min(...secs.map((x) => x!.tf!)) };
}

/** Whether a span carries a concentrated load: a beam framing in or a post standing on one of its inner nodes; a slab's ribs bring the slab's load, spread along it. */
function carriesPoint(inc: Map<number, El[]>, span: ReadonlyArray<{ e: El; forward: boolean }>): boolean {
  const mine = new Set(span.map(({ e }) => e.id));
  const inner = span.slice(1).map(({ e, forward }) => (forward ? e.nodeI : e.nodeJ));
  return inner.some((n) => (inc.get(n) ?? []).some((o) => !mine.has(o.id) && o.slabRib === undefined));
}

/**
 * The slab as a compression flange for sagging (Tabla 6.3.2.1): its effective width from the slabs
 * beside it, or from its own T section's flange cut to that width; reduced 40 % where the span
 * carries a concentrated load (FIUBA §8.10, p. 52).
 */
function flangeOf(m: DemandInput, inc: Map<number, El[]>, span: Array<{ e: El; forward: boolean }>, bw: number, ln: number, tee: { bf: number; hf: number } | null): BeamDemand['flange'] | 'unknown' | null {
  const asked = span.map(({ e }) => m.flangeSides?.(e.id)).filter((x) => x !== undefined);
  if (!asked.length) return null;
  if (!tee && asked.includes('unknown')) return 'unknown';
  const known = asked.filter((x): x is readonly FlangeSide[] => x !== 'unknown');
  const each = known.length === asked.length && known.every((x) => x.length) ? known.map((x) => ({ sides: [...x], width: effectiveFlange(bw, ln, [...x]) })) : [];
  const narrow = each.length && each.every((x) => x.width) ? each.reduce((w, x) => (x.width!.bf < w.width!.bf ? x : w)) : null;
  const slab = narrow ? { ...narrow.width!, hf: Math.min(...each.map((x) => x.width!.hf)), sides: narrow.sides } : null;
  const ownSides = tee ? [{ hf: tee.hf, clear: Infinity }, { hf: tee.hf, clear: Infinity }] : [];
  const own = tee ? effectiveFlange(bw, ln, ownSides) : null;
  const f = tee && own ? { bf: Math.min(tee.bf, own.bf), hf: tee.hf, kind: 'T' as const, sides: ownSides } : slab;
  if (!f || f.bf <= bw + 1e-6) return null;
  const point = carriesPoint(inc, span);
  const bf = point ? Math.max(bw, bw + 0.6 * (f.bf - bw)) : f.bf;
  return { bf: Math.round(bf * 1e6) / 1e6, hf: f.hf, kind: f.kind, sides: f.sides, ...(point ? { reduced: true as const } : {}), ...(tee ? { own: true as const, ...(slab ? { twice: true as const } : {}) } : {}) };
}

/** A wall through a node: its thickness, its direction in plan and how far its mid-plane stands off the node, m. */
interface WallThrough { t: number; u: [number, number]; off: { x: number; y: number } }

/** How far a shell's mid-plane stands off its nodes in plan, m. */
function shellOff(m: DemandInput, sh: { nodes: readonly number[]; offset?: import('../model/element-3d-metadata').ShellOffset }): { x: number; y: number } {
  if (!sh.offset) return { x: 0, y: 0 };
  const p = sh.nodes.map((n) => m.nodes.get(n)).filter((q): q is Pt => !!q);
  return resolveShellOffsetGlobal(sh.offset, p.map((q) => ({ x: q.x, y: q.y, z: zOf(q) }))) ?? { x: 0, y: 0 };
}

/** How far a member's axis stands off its nodes in plan, m, at the middle of it; none where it stands on them. */
function memberOff(m: DemandInput, e: El): { off?: readonly [number, number] } {
  if (!e.offset) return {};
  const [i, j] = [e.nodeI, e.nodeJ].map((n) => memberOffsetAt(e as never, n, m.nodes, m.sections as never));
  const off = [(i!.x + j!.x) / 2, (i!.y + j!.y) / 2].map((v) => Math.round(v * 1e9) / 1e9 + 0) as [number, number];
  return off[0] || off[1] ? { off } : {};
}

/** The nodes of vertical shells (walls), each with the walls through it: thickness, m, and horizontal direction in plan. */
function wallNodes(m: DemandInput): Map<number, WallThrough[]> {
  const out = new Map<number, WallThrough[]>();
  for (const map of [m.shells.quads, m.shells.plates]) for (const sh of map?.values() ?? []) {
    const p = sh.nodes.map((n) => m.nodes.get(n)).filter((q): q is Pt => !!q);
    if (p.length < 3) continue;
    const a = [p[1]!.x - p[0]!.x, p[1]!.y - p[0]!.y, zOf(p[1]) - zOf(p[0])], b = [p[2]!.x - p[0]!.x, p[2]!.y - p[0]!.y, zOf(p[2]) - zOf(p[0])];
    const n = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const ln = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (!(ln > 0) || Math.abs(n[2]!) / ln > 1 - VERTICAL) continue;
    const lh = Math.hypot(n[0]!, n[1]!);
    const wall: WallThrough = { t: sh.thickness, u: [-n[1]! / lh, n[0]! / lh], off: shellOff(m, sh) };
    for (const nd of sh.nodes) out.set(nd, [...(out.get(nd) ?? []), wall]);
  }
  return out;
}

/** A wall the beam runs into across its plane (not along it) at the node: the beam rests on it as on a column. */
function wallAcross(m: DemandInput, walls: ReadonlyMap<number, WallThrough[]>, node: number, e: El): WallThrough | null {
  const d = direction(m, e), lh = Math.hypot(d[0], d[1]) || 1;
  const across = (walls.get(node) ?? []).filter((w) => Math.abs((d[0] * w.u[0] + d[1] * w.u[1]) / lh) < 0.5);
  return across.length ? across.reduce((p, w) => (w.t > p.t ? w : p)) : null;
}

function endOf(m: DemandInput, inc: Map<number, El[]>, mine: ReadonlySet<number>, node: number, half: number, own: El, wall?: WallThrough | null, outer?: number): BeamEnd {
  const others = (inc.get(node) ?? []).filter((o) => !mine.has(o.id));
  const posts = others.filter((o) => isVertical(m, o));
  const d = direction(m, own), into = own.nodeI === node ? d : [-d[0], -d[1], -d[2]];
  const at = memberOffsetAt(own as never, node, m.nodes, m.sections as never);
  /** A member `t` wide across the beam's end, its middle `off` from the node. */
  const crossing = (t: number, off: { x: number; y: number }): Pick<BeamEnd, 'half' | 'outer'> => {
    const shift = Math.round(((off.x - at.x) * into[0]! + (off.y - at.y) * into[1]!) * 1e9) / 1e9;
    if (!meets(t / 2, shift)) return { half: 0 };
    return Math.abs(shift) < 1e-9 ? { half: t / 2 } : { half: Math.max(0, t / 2 + shift), outer: Math.min(t, t / 2 - shift) };
  };
  const post = { half, ...(outer === undefined ? {} : { outer }) };
  if (posts.length) {
    const rises = (o: El) => zOf(m.nodes.get(o.nodeI === node ? o.nodeJ : o.nodeI)) > zOf(m.nodes.get(node)) + 1e-6;
    const up = posts.some(rises);
    return { kind: 'column', ...post, ...(up ? {} : { corner: true }), ...(posts.every(rises) ? { hanging: true } : {}) };
  }
  const beam = others.find((o) => o.type !== 'truss');
  const held = beam ? crossing(m.sections.get(beam.sectionId)?.b ?? 0, memberOffsetAt(beam as never, node, m.nodes, m.sections as never)) : { half: 0 };
  if (m.supportNodes.has(node)) return { kind: 'support', ...(half >= held.half ? post : held) };
  if (wall) return { kind: 'column', wall: true, ...(holds(post) ? post : crossing(wall.t, wall.off)) };
  if (beam) return { kind: 'beam', ...held };
  return { kind: 'free', half: 0 };
}

function postAt(m: DemandInput, inc: Map<number, El[]>, mine: ReadonlySet<number>, node: number, named: ReadonlyMap<number, string>): SupportPost | undefined {
  const posts = (inc.get(node) ?? []).filter((o) => !mine.has(o.id) && isVertical(m, o));
  const zn = zOf(m.nodes.get(node));
  const post = posts.find((o) => zOf(m.nodes.get(o.nodeI === node ? o.nodeJ : o.nodeI)) < zn - 1e-6) ?? posts[0];
  const sec = post ? m.sections.get(post.sectionId) : undefined;
  return post && sec?.b && sec?.h ? { name: named.get(post.id) ?? '', b: sec.b, h: sec.h } : undefined;
}

export function beamDemands(m: DemandInput): BeamDemand[] {
  const inc = incidence(m);
  const walls = wallNodes(m);
  const named = new Map(m.groups.filter((g) => g.kind !== 'beam').flatMap((g) => g.elements.map((id) => [id, g.name] as const)));
  const out: BeamDemand[] = [];
  for (const g of m.groups) {
    if (g.kind !== 'beam') continue;
    const run = chain(m, g.elements);
    if (!run || run.some(({ e }) => isVertical(m, e))) continue;
    const mine = new Set(g.elements);
    const spans: Array<Array<{ e: El; forward: boolean }>> = [[]];
    run.forEach((r, i) => {
      spans[spans.length - 1]!.push(r);
      const end = r.forward ? r.e.nodeJ : r.e.nodeI;
      const support = m.supportNodes.has(end) || (inc.get(end) ?? []).some((o) => !mine.has(o.id) && isVertical(m, o)) || !!wallAcross(m, walls, end, r.e);
      if (support && i < run.length - 1) spans.push([]);
    });
    spans.forEach((span, k) => {
      const first = span[0]!.e;
      const sec = bendingSection(m, span);
      if (!sec) return;
      const quarters = span.map(({ e }) => quarterOf(m, e));
      const turned = quarters.includes('turned');
      const oblique = span.filter((_, i) => quarters[i] === null).map(({ e }) => `e${e.id}`);
      const tee = turned || span.some(({ e }) => upsideDown(m, e)) ? null : teeOf(m, span);
      const flex = 'my' as const, shear = 'vz' as const;
      const L = span.reduce((s, r) => s + lengthOf(m, r.e), 0);
      const read = m.centroidMoments ? bending : aboutMidDepth;
      const stations = m.sets.map((set) => runStations(m, span, set, read));
      const rises = m.centroidMoments || !stations.some((list) => list.some(({ s }) => Math.abs(s.n) > 1e-6)) ? [] : [...new Set(span.map(({ e }) => axisRise(m, e)))];
      const lastEl = span[span.length - 1]!;
      const clearI = m.faceOffset ? Math.min(L / 3, m.faceOffset(first.id, span[0]!.forward ? 'i' : 'j')) : 0;
      const clearJ = m.faceOffset ? Math.min(L / 3, m.faceOffset(lastEl.e.id, lastEl.forward ? 'j' : 'i')) : 0;
      const faceI = m.faces ? clearI : 0, faceJ = m.faces ? clearJ : 0;
      const x0 = faceI, x1 = L - faceJ;
      const dv = 0.9 * sec.h;
      const startNode = span[0]!.forward ? first.nodeI : first.nodeJ, endNode = lastEl.forward ? lastEl.e.nodeJ : lastEl.e.nodeI;
      const endS = endOf(m, inc, mine, startNode, m.faceOffset?.(first.id, span[0]!.forward ? 'i' : 'j') ?? 0, first, wallAcross(m, walls, startNode, first), m.outerFace?.(first.id, span[0]!.forward ? 'i' : 'j'));
      const endE = endOf(m, inc, mine, endNode, m.faceOffset?.(lastEl.e.id, lastEl.forward ? 'j' : 'i') ?? 0, lastEl.e, wallAcross(m, walls, endNode, lastEl.e), m.outerFace?.(lastEl.e.id, lastEl.forward ? 'j' : 'i'));
      const pointAt = pointLoadsAlong(m, span);
      const shearAtFace = (end: BeamEnd, from: number, to: number) => end.kind === 'beam' || end.kind === 'free' || !!end.hanging || pointAt.some((x) => x > Math.min(from, to) - 1e-9 && x < Math.max(from, to) + 1e-9);
      const v0 = !m.faces ? 0 : shearAtFace(endS, x0, Math.min(x0 + dv, L / 2)) ? x0 : Math.min(x0 + dv, L / 2);
      const v1 = !m.faces ? L : shearAtFace(endE, Math.max(x1 - dv, L / 2), x1) ? x1 : Math.max(x1 - dv, L / 2);
      let xStar = (x0 + x1) / 2, best = 0;
      stations.forEach((list) => { for (const { x, s } of list) if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && s[flex] > best) { best = s[flex]; xStar = x; } });
      const start = emptySection(x0), mid = emptySection(xStar), end = emptySection(x1);
      let negAny: Signed = { value: 0 }, nNegAny = 0, vu: Signed = { value: 0 }, nV = 0, tu: Signed = { value: 0 };
      const combos: BeamComboForces[] = [];
      const xs = spanStations(L, [x0, x1, xStar]);
      const env = xs.map((x) => ({ x, pos: 0, neg: 0, v: 0, vPos: 0, vNeg: 0, t: 0, nPos: 0, nNeg: 0, nV: 0 }));
      const pulled = stations.some((list) => list.some(({ s }) => Math.abs(s.n) > 1e-6)) ? xs.map((): FacePairs => ({ pos: [], neg: [] })) : null;
      const twisted = m.torsionBends && stations.some((list) => list.some(({ s }) => Math.abs(s.torsion) > 1e-6)) ? xs.map((): TwistedMoment[] => []) : null;
      const missing: string[] = [];
      m.sets.forEach((set, i) => {
        const list = stations[i]!;
        const by = forcesOf(set);
        if (!list.length || span.some(({ e }) => !by.has(e.id))) { missing.push(set.name); return; }
        const extract = prepareStationReader();
        const at = (x: number) => forcesAt(m, span, set, x, read, extract)!;
        xs.forEach((x, k) => {
          const f = at(x), e = env[k]!;
          if (pulled && f[flex] !== 0) pulled[k]![f[flex] > 0 ? 'pos' : 'neg'].push({ m: Math.abs(f[flex]), n: -f.n });
          if (f[flex] > e.pos || axialAtZero(e.pos, f[flex], -f.n, e.nPos, -1)) { e.pos = Math.max(0, f[flex]); e.nPos = -f.n; }
          if (-f[flex] > e.neg || axialAtZero(e.neg, f[flex], -f.n, e.nNeg, 1)) { e.neg = Math.max(0, -f[flex]); e.nNeg = -f.n; }
          if (Math.abs(f[shear]) > e.v) { e.v = Math.abs(f[shear]); e.nV = -f.n; }
          e.vPos = Math.max(e.vPos, f[shear]); e.vNeg = Math.max(e.vNeg, -f[shear]); e.t = Math.max(e.t, Math.abs(f.torsion));
        });
        const s0 = at(x0), sm = at(xStar), s1 = at(x1);
        const extra = m.faces ? [{ x: v0, s: at(v0) }, { x: v1, s: at(v1) }] : [];
        take(start, s0[flex], -s0.n, set.name); take(mid, sm[flex], -sm.n, set.name); take(end, s1[flex], -s1.n, set.name);
        let mPos = 0, mNeg = 0, xPos = xStar, xNeg = x0, v = 0, nv = 0, t = 0;
        for (const { x, s } of [...list, ...extra]) {
          const mm = s[flex];
          if (x >= x0 - 1e-9 && x <= x1 + 1e-9) {
            if (mm > mPos) { mPos = mm; xPos = x; }
            if (-mm > mNeg) { mNeg = -mm; xNeg = x; }
            if (-mm > negAny.value) { negAny = { value: -mm, source: { combo: set.name, x } }; nNegAny = -s.n; }
          }
          if (x < v0 - 1e-9 || x > v1 + 1e-9) continue;
          if (Math.abs(s[shear]) > v) { v = Math.abs(s[shear]); nv = -s.n; }
          if (Math.abs(s[shear]) > vu.value) { vu = { value: Math.abs(s[shear]), source: { combo: set.name, x } }; nV = -s.n; }
          t = Math.max(t, Math.abs(s.torsion));
          if (Math.abs(s.torsion) > tu.value) tu = { value: Math.abs(s.torsion), source: { combo: set.name, x } };
        }
        if (twisted && t > 1e-6) xs.forEach((x, k) => { const f = at(x); if (Math.abs(f.torsion) > 1e-6) twisted[k]!.push({ m: f[flex], n: -f.n, t: Math.min(t, Math.abs(f.torsion)) }); });
        const actions = [...list, ...extra, { x: x0, s: s0 }, { x: xStar, s: sm }, { x: x1, s: s1 }]
          .filter(p => p.x >= x0 - 1e-9 && p.x <= x1 + 1e-9)
          .map(({ x, s }) => ({ x, m: s[flex], n: -s.n, v: Math.abs(s[shear]), t: Math.abs(s.torsion), shear: x >= v0 - 1e-9 && x <= v1 + 1e-9 }));
        const unbent = unbentPoints(actions, (x) => { const f = at(x); return { m: f[flex], n: -f.n }; });
        combos.push({ combo: set.name, stations: actions, ...(unbent.length ? { unbent } : {}), ...(set.seismic ? { seismic: true } : {}), mStart: s0[flex], mSpan: sm[flex], mEnd: s1[flex], mPos, mNeg, xPos, xNeg, nStart: -s0.n, nSpan: -sm.n, nEnd: -s1.n, v, nV: nv, t });
      });
      const raisedShear = amplifiedShears(m, (set) => {
        const extract = prepareStationReader(), along = xs.filter((x) => x >= v0 - 1e-9 && x <= v1 + 1e-9).map((x) => forcesAt(m, span, set, x, read, extract));
        return along.every((f) => !!f) ? along.map((f) => [f![shear], 0] as const) : undefined;
      });
      out.push({
        memberKeys: span.map(({ e }) => `e${e.id}`), key: `beam:${g.id}:${k}`, name: spans.length > 1 ? `${g.name}-${k + 1}` : g.name, level: g.level,
        length: L, b: tee ? tee.bw : sec.b, h: sec.h,
        start, span: mid, end, negAny, nNegAny, vu, nAtV: nV, tu, combos,
        faces: m.faces ? { start: faceI, end: faceJ, shearAt: dv } : undefined,
        ...(m.faceOffset ? { supportHalf: { start: m.faceOffset(first.id, span[0]!.forward ? 'i' : 'j'), end: m.faceOffset(lastEl.e.id, lastEl.forward ? 'j' : 'i') } } : {}),
        line: { group: g.id, index: k, spans: spans.length, startNode: span[0]!.forward ? first.nodeI : first.nodeJ, endNode: lastEl.forward ? lastEl.e.nodeJ : lastEl.e.nodeI, lineName: g.name },
        ends: { start: endS, end: endE },
        ...((ps, pe) => (ps || pe ? { posts: { ...(ps ? { start: ps } : {}), ...(pe ? { end: pe } : {}) } } : {}))(postAt(m, inc, mine, startNode, named), postAt(m, inc, mine, endNode, named)),
        ...(m.slabSides ? { perimeter: span.some(({ e }) => m.slabSides!(e.id) < 2) } : {}),
        env: !pulled && !twisted ? env : env.map((e, k) => ({ ...(pulled ? withLesser(e, pulled[k]!) : e), ...(twisted?.[k]!.length ? { twisted: twisted[k]! } : {}) })),
        ...(raisedShear ? { amplifiedShear: raisedShear[0] } : {}),
        ...((fl) => (fl === 'unknown' ? { flangeUnknown: true as const } : fl ? { flange: fl } : {}))(m.flangeSides && !turned ? flangeOf(m, inc, span, tee ? tee.bw : sec.b, L - clearI - clearJ, tee) : null),
        ...((sl) => (sl ? { slabs: sl } : {}))(slabsAlong(m, span)),
        ...(missing.length ? { missing } : {}),
        ...(oblique.length ? { oblique } : {}),
        ...(rises.some((e) => e) ? { centroidRise: rises } : {}),
      });
    });
  }
  return out;
}

/** The slabs beside a span, sides read along the line: those of its middle element, else its first with any. */
function slabsAlong(m: DemandInput, span: ReadonlyArray<{ e: El; forward: boolean }>): SlabBeside[] | null {
  if (!m.slabsBeside) return null;
  const order = [span[Math.floor(span.length / 2)]!, ...span];
  for (const { e, forward } of order) {
    const s = m.slabsBeside(e.id);
    if (s?.length) return s.map((x) => ({ ...x, side: (forward ? x.side : -x.side) as 1 | -1 })).sort((x, y) => y.side - x.side);
  }
  return null;
}

/** Where a member's axis stands in plan at one of its nodes, its offset taken in, m. */
function standingAt(m: DemandInput, e: El, node: number, p: Pt): { x: number; y: number } {
  const o = e.offset ? memberOffsetAt(e as never, node, m.nodes, m.sections as never) : null;
  return o ? { x: p.x + o.x, y: p.y + o.y } : { x: p.x, y: p.y };
}

/** How far a column storey's section centre stands off its axis at its bottom node, m, along its b and its h; none where it stands on it. */
function columnShiftOf(m: DemandInput, e: El, node: number): [number, number] | undefined {
  const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ), p = m.nodes.get(node);
  if (!a || !b || !p || !e.offset) return undefined;
  const line = memberReferenceLine(e as never, a, b, m.sections as never), q = e.nodeI === node ? line.i : line.j;
  const dx = q.x - p.x, dy = q.y - p.y;
  if (Math.hypot(dx, dy) < 1e-9) return undefined;
  const ax = planAxes(e, a, b, m.sections as never), along = (u: readonly [number, number]) => Math.round((dx * u[0] + dy * u[1]) * 1e9) / 1e9 + 0;
  return [along(ax.b), along(ax.h)];
}

/**
 * The concrete of the floor a column meets at a node, m from the node: how deep it is and how far
 * its top stands above the node. The beams and level slabs framing in, each where its offset puts
 * it; with none moved, a beam's depth centred on the node.
 */
function jointAt(m: DemandInput, inc: Map<number, El[]>, mine: ReadonlySet<number>, node: number): { depth: number; rise: number } {
  const p = m.nodes.get(node);
  if (!p) return { depth: 0, rise: 0 };
  const z0 = zOf(p);
  let top = -Infinity, bottom = Infinity;
  for (const o of inc.get(node) ?? []) {
    if (mine.has(o.id) || isVertical(m, o)) continue;
    const h = m.sections.get(o.sectionId)?.h, a = m.nodes.get(o.nodeI), b = m.nodes.get(o.nodeJ);
    if (!h || !a || !b) continue;
    const line = memberReferenceLine(o as never, a, b, m.sections as never), oz = (o.nodeI === node ? line.i.z : line.j.z) - z0;
    top = Math.max(top, oz + h / 2); bottom = Math.min(bottom, oz - h / 2);
  }
  for (const map of [m.shells.quads, m.shells.plates]) for (const sh of map?.values() ?? []) {
    if (!sh.nodes.includes(node)) continue;
    const pts = sh.nodes.map((n) => m.nodes.get(n)).filter((q): q is NonNullable<typeof q> => !!q);
    if (pts.length !== sh.nodes.length || Math.max(...pts.map(zOf)) - Math.min(...pts.map(zOf)) > 1e-3) continue;
    const off = (sh as { offset?: import('../model/element-3d-metadata').ShellOffset }).offset;
    const oz = off ? (resolveShellOffsetGlobal(off, pts.map((q) => ({ x: q.x, y: q.y, z: zOf(q) })))?.z ?? 0) : 0;
    top = Math.max(top, oz + sh.thickness / 2); bottom = Math.min(bottom, oz - sh.thickness / 2);
  }
  return top === -Infinity ? { depth: 0, rise: 0 } : { depth: Math.round((top - bottom) * 1e9) / 1e9, rise: Math.round(top * 1e9) / 1e9 };
}

/** Nodes a horizontal shell takes: a flat slab cuts a column into storeys as a beam does. */
function slabNodes(m: DemandInput): Set<number> {
  const out = new Set<number>();
  for (const map of [m.shells.quads, m.shells.plates]) for (const sh of map?.values() ?? []) {
    const zs = sh.nodes.map((n) => zOf(m.nodes.get(n)));
    if (Math.max(...zs) - Math.min(...zs) < 1e-3) for (const n of sh.nodes) out.add(n);
  }
  return out;
}

function axesOf(m: DemandInput, e: El): { ex: V3; ey: V3; ez: V3 } | null {
  const own = m.axesOf?.(e.id);
  if (own) return own;
  const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
  if (!a || !b) return null;
  try { return computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: zOf(a) }, { id: b.id, x: b.x, y: b.y, z: zOf(b) }, statedLocalY(e), memberRoll(e, m.sections)); } catch { return null; }
}

/**
 * What the storey below puts on a member at a cut, global axes: the force on the part above (N up
 * is compression) and its moment about the member's axis there. A station's forces act on the
 * part beyond it along the member's axis, so a member read downward gives them turned round.
 */
function cutOf(f: StationForces, ax: { ex: V3; ey: V3; ez: V3 }, s: 1 | -1): CutForces {
  const F = [0, 1, 2].map((k) => s * (-f.n * ax.ex[k]! + f.vy * ax.ey[k]! + f.vz * ax.ez[k]!));
  const H = [0, 1].map((k) => s * (f.torsion * ax.ex[k]! + f.my * ax.ey[k]! + f.mz * ax.ez[k]!));
  return { n: F[2]!, mx: H[0]!, my: H[1]!, vx: F[0]!, vy: F[1]! };
}

type MomentPair = Pick<StationForces, 'n' | 'my' | 'mz'>;
const covers = (a: MomentPair, x: MomentPair) => Math.abs(a.my) >= Math.abs(x.my) - 1e-6 && Math.abs(a.mz) >= Math.abs(x.mz) - 1e-6;

export function uncoveredPairs<T extends MomentPair>(ends: readonly MomentPair[], stations: readonly T[]): T[] {
  const open = stations.filter((x) => !ends.some((e) => covers(e, x)));
  return open.filter((x, i) => !open.some((o, j) => j !== i && covers(o, x) && (!covers(x, o) || j < i)));
}

export function columnDemands(m: DemandInput): ColumnDemand[] {
  const inc = incidence(m);
  const out: ColumnDemand[] = [];
  const deadBy = (m.dead ?? []).map((r) => new Map(r.elementForces.map((f) => [f.elementId, f])));
  const floorNodes = slabNodes(m);
  for (const g of m.groups) {
    if (g.kind !== 'column') continue;
    const run = chain(m, g.elements);
    if (!run || !run.every(({ e }) => isVertical(m, e))) continue;
    const mine = new Set(g.elements);
    const storeys: Array<Array<{ e: El; forward: boolean }>> = [[]];
    run.forEach((r, i) => {
      storeys[storeys.length - 1]!.push(r);
      const top = r.forward ? r.e.nodeJ : r.e.nodeI;
      if (i < run.length - 1 && ((inc.get(top) ?? []).some((o) => !mine.has(o.id) && !isVertical(m, o)) || floorNodes.has(top))) storeys.push([]);
    });
    const joint = (node: number) => jointAt(m, inc, mine, node);
    storeys.forEach((st, k) => {
      const bottom = st[0]!, top = st[st.length - 1]!;
      const sec = smallestSection(m, st);
      if (!sec) return;
      const nBot = bottom.forward ? bottom.e.nodeI : bottom.e.nodeJ, nTop = top.forward ? top.e.nodeJ : top.e.nodeI;
      const L = st.reduce((s, r) => s + lengthOf(m, r.e), 0);
      const jb = joint(nBot), jt = joint(nTop);
      const lu = Math.max(0.1, L - jb.rise - (jt.depth - jt.rise));
      const pb = m.psi?.(bottom.e.id), pt = m.psi?.(top.e.id);
      const psiBot = pb ? (bottom.forward ? pb.psiA : pb.psiB) : 1, psiTop = pt ? (top.forward ? pt.psiB : pt.psiA) : 1;
      const at = (ef: ElementForces3D | undefined, forward: boolean, end: 'bottom' | 'top') =>
        ef ? extractForcesAtStation(ef, (end === 'bottom') === forward ? 0 : 1) : undefined;
      const deadPu = deadBy.map((by) => -(at(by.get(bottom.e.id), bottom.forward, 'bottom')?.n ?? 0));
      const cases: ColumnCase[] = [];
      const missing: string[] = [];
      const endMoments = (r: AnalysisResults3D | undefined, k: SoftFactor) => {
        if (!r) return undefined;
        const by = new Map(r.elementForces.map((f) => [f.elementId, f]));
        const lb = at(by.get(bottom.e.id), bottom.forward, 'bottom'), lt = at(by.get(top.e.id), top.forward, 'top');
        return lb && lt ? { mxTop: lt.my * k.moment, mxBot: lb.my * k.moment, myTop: lt.mz * k.moment, myBot: lb.mz * k.moment } : undefined;
      };
      const axes = axesOf(m, bottom.e);
      const pBot = m.nodes.get(nBot);
      for (const set of m.sets) {
        const by = forcesOf(set);
        const soft = softOf(m, top.e, set);
        const b0 = at(by.get(bottom.e.id), bottom.forward, 'bottom'), t0 = at(by.get(top.e.id), top.forward, 'top');
        const b = b0 && amplified(b0, soft), t = t0 && amplified(t0, soft);
        const lateral = endMoments(set.lateral, soft), first = set.result.secondOrder ? endMoments(set.firstOrder, soft) : undefined;
        if (!b || !t || st.some(({ e }) => !by.has(e.id))) { missing.push(set.name); continue; }
        let vx = 0, vy = 0, tu = 0;
        const stations = runStations(m, st, set, (_m, _e, f) => f, soft);
        for (const { s } of stations) { vx = Math.max(vx, Math.abs(s.vz)); vy = Math.max(vy, Math.abs(s.vy)); tu = Math.max(tu, Math.abs(s.torsion)); }
        const inner = uncoveredPairs([b, t], stations.map(({ s }) => s)).map((s) => ({ pu: -s.n, mx: s.my, my: s.mz }));
        const axialDiagrams = st.map(({ e }) => computeDiagram3D(by.get(e.id)!, 'axial'));
        const axialRange = {
          min: Math.min(...axialDiagrams.map(d => -d.maxValue)),
          max: Math.max(...axialDiagrams.map(d => d.extrema === 'bounded' ? Math.abs(d.maxAbsValue) : -d.minValue)),
        };
        cases.push({
          combo: set.name, puTop: -t.n, puBottom: -b.n, pu: Math.max(-b.n, -t.n), puMin: Math.min(-b.n, -t.n), axialRange,
          ...(deadPu.length && set.deadFactors?.length === deadPu.length ? { puD: Math.max(0, deadPu.reduce((sum, p, i) => sum + set.deadFactors![i]! * p, 0)) } : {}),
          mxTop: t.my, mxBot: b.my, myTop: t.mz, myBot: b.mz, vx, vy, tu,
          ...(axes ? { base: cutOf(b, axes, bottom.forward ? 1 : -1) } : {}),
          ...(inner.length ? { inner } : {}),
          ...(lateral ? { sway: lateral } : {}), ...(first ? { first } : {}),
        });
      }
      const raisedShear = amplifiedShears(m, (set) => {
        const by = forcesOf(set);
        if (st.some(({ e }) => !by.has(e.id))) return undefined;
        const { shear } = softOf(m, top.e, set);
        return st.flatMap(({ e }) => [0, 0.5, 1].map((x) => { const f = extractForcesAtStation(by.get(e.id)!, x); return [f.vz * shear, f.vy * shear] as const; }));
      });
      const storey = m.storeyOf?.(bottom.e.id);
      const sway: ColumnSway | undefined = storey ? {
        Q: storey.Q, ...(storey.combo ? { combo: storey.combo } : {}), ...(m.sets.some((x) => x.result.secondOrder) ? { secondOrder: true } : {}),
        byCombo: Object.fromEntries([...storey.byCombo].map(([name, r]) => [name, { Q: r.Q, sumPu: r.sumPu, sumPc: r.sumPc }])),
      } : undefined;
      out.push({
        memberKeys: st.map(({ e }) => `e${e.id}`), key: `column:${g.id}:${k}`, name: g.name, level: m.levelAt ? m.levelAt(zOf(m.nodes.get(nBot))) : g.level,
        b: sec.b, h: sec.h, length: L, lu, psiTop, psiBot, cases, nodes: { bottom: nBot, top: nTop }, joints: { bottom: jb.depth, top: jt.depth, bottomRise: jb.rise, topRise: jt.rise }, ...((sh) => (sh ? { shift: sh } : {}))(columnShiftOf(m, bottom.e, nBot)),
        ...(axes && pBot ? { plan: { ...standingAt(m, bottom.e, nBot, pBot), z: zOf(pBot), ey: [axes.ey[0], axes.ey[1]] as [number, number], ez: [axes.ez[0], axes.ez[1]] as [number, number] } } : {}),
        ...(sway ? { sway } : {}),
        ...(raisedShear ? { amplifiedShear: { x: raisedShear[0], y: raisedShear[1] } } : {}),
        ...(missing.length ? { missing } : {}),
      });
    });
  }
  return out;
}

/**
 * The columns and point supports a slab rests on, each with its reach c/2 + d: within it the shear
 * is two-way and punching checks it (§22.6); one-way shear is read from d beyond the face.
 */
function slabPosts(m: DemandInput, keys: ReadonlySet<string>, h: number): Array<{ p: Pt; r: number }> {
  const nodesOfKey = (k: string) => (k[0] === 'q' ? m.shells.quads?.get(Number(k.slice(1)))?.nodes : m.shells.plates?.get(Number(k.slice(1)))?.nodes) ?? [];
  const inSlab = new Set([...keys].flatMap(nodesOfKey));
  const posts: Array<{ p: Pt; r: number }> = [];
  const d = Math.max(0.05, h - 0.03);
  for (const e of m.elements.values()) {
    if (!isVertical(m, e)) continue;
    for (const n of [e.nodeI, e.nodeJ]) {
      const p = m.nodes.get(n);
      const sec = m.sections.get(e.sectionId);
      if (p && inSlab.has(n)) posts.push({ p, r: Math.max(sec?.b ?? 0.3, sec?.h ?? 0.3) / 2 + d });
    }
  }
  for (const n of m.supportNodes) { const p = m.nodes.get(n); if (p && inSlab.has(n)) posts.push({ p, r: 0.15 + d }); }
  return posts;
}

/**
 * A slab on posts checked in one-way shear as a wide beam (§22.5, §8.4.3.2): the shear across a
 * whole cut of the panel, averaged along it, on every cut farther than c/2 + d from the posts.
 * Its largest |qx| and |qy|, kN/m; null for a slab with no posts, which reads its elements' peak, and
 * null in a direction whose every cut runs within reach of a post, which reads its elements there.
 */
export function wideBeamShear(rows: ReadonlyArray<{ key: string; q: readonly number[] }>, boxes: ReadonlyMap<string, { x0: number; x1: number; y0: number; y1: number }>, posts: ReadonlyArray<{ p: Pt; r: number }>): { qx: number | null; qy: number | null } | null {
  if (!posts.length) return null;
  const cut = (axis: 'x' | 'y', comp: 0 | 1) => {
    const bins = new Map<number, { sum: number; width: number }>();
    for (const r of rows) {
      const box = boxes.get(r.key);
      if (!box) continue;
      const at = Math.round((axis === 'x' ? (box.x0 + box.x1) / 2 : (box.y0 + box.y1) / 2) * 1000) / 1000;
      if (posts.some(({ p, r: reach }) => Math.abs(at - p[axis]) < reach)) continue;
      const w = axis === 'x' ? box.y1 - box.y0 : box.x1 - box.x0;
      const b = bins.get(at) ?? { sum: 0, width: 0 };
      b.sum += Math.abs(r.q[comp]!) * w; b.width += w;
      bins.set(at, b);
    }
    const means = [...bins.values()].filter((b) => b.width > 1e-12).map((b) => b.sum / b.width);
    return means.length ? Math.max(0, ...means) : null;
  };
  return { qx: cut('x', 0), qy: cut('y', 1) };
}

/**
 * The shell elements within d of a column's footprint at the slab: the shear there belongs to
 * punching or to the beam–column joint, not to one-way shear. Each footprint lies as its member's axes turn it.
 */
export function shellsNearColumns(m: Pick<DemandInput, 'elements' | 'nodes' | 'sections'>, boxes: ReadonlyMap<string, { x0: number; x1: number; y0: number; y1: number }>, ext: { x0: number; x1: number; y0: number; y1: number; z: number }, d: number): Set<string> {
  const feet = [];
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ), sec = m.sections.get(e.sectionId);
    if (!a || !b || !sec?.b || !sec.h || (sec.shape && sec.shape !== 'rect')) continue;
    const line = memberReferenceLine(e, a, b, m.sections);
    if (Math.hypot(line.i.x - line.j.x, line.i.y - line.j.y) > 1e-9 || Math.abs(line.i.z - line.j.z) < 1e-9) continue;
    const { h } = planAxes(e, a, b, m.sections);
    for (const p of [line.i, line.j]) {
      if (Math.abs(p.z - ext.z) <= 0.05) feet.push({ p, c: h[0], s: h[1], x: sec.h / 2 + d, y: sec.b / 2 + d });
    }
  }
  const out = new Set<string>();
  for (const [key, box] of boxes) {
    const x = (box.x0 + box.x1) / 2, y = (box.y0 + box.y1) / 2;
    const hx = (box.x1 - box.x0) / 2, hy = (box.y1 - box.y0) / 2;
    if (feet.some(f => {
      const dx = x - f.p.x, dy = y - f.p.y;
      const maxX = Math.abs(dx * f.c + dy * f.s) + hx * Math.abs(f.c) + hy * Math.abs(f.s);
      const maxY = Math.abs(dy * f.c - dx * f.s) + hx * Math.abs(f.s) + hy * Math.abs(f.c);
      return maxX < f.x - 1e-9 && maxY < f.y - 1e-9;
    })) out.add(key);
  }
  return out;
}

/**
 * One-way shear of a slab where the code reads it, d beyond the support face (§22.5, §7.4.3.2): the
 * largest of the shear interpolated at d between the rows of elements on either side, and the
 * shear of every row farther in. Samples are each element's distance from the face, m, and |q|.
 */
export function shearAtCritical(samples: ReadonlyArray<{ dist: number; q: number }>, d: number): number {
  const bands = new Map<number, number>();
  for (const s of samples) { const k = Math.round(s.dist * 1000) / 1000; bands.set(k, Math.max(bands.get(k) ?? 0, s.q)); }
  const sorted = [...bands.entries()].sort((p, q) => p[0] - q[0]);
  if (!sorted.length) return 0;
  const beyond = sorted.filter(([x]) => x >= d - 1e-9);
  const before = sorted.filter(([x]) => x < d - 1e-9);
  const far = Math.max(0, ...beyond.map(([, q]) => q));
  if (!before.length || !beyond.length) return beyond.length ? far : Math.max(...before.map(([, q]) => q));
  const [x1, q1] = before[before.length - 1]!, [x2, q2] = beyond[0]!;
  return Math.max(far, q1 + ((q2 - q1) * (d - x1)) / Math.max(x2 - x1, 1e-9));
}

type WallStrip = { a: Pt; c: Pt; z0: number; z1: number; half: number; off: { x: number; y: number } };
const wallStripMemo = new WeakMap<object, WallStrip[]>();

/** Every vertical shell as its horizontal run, height range and half thickness. */
function wallStrips(m: DemandInput): WallStrip[] {
  const hit = wallStripMemo.get(m.shells);
  if (hit) return hit;
  const out: WallStrip[] = [];
  for (const map of [m.shells.quads, m.shells.plates]) for (const sh of map?.values() ?? []) {
    const p = sh.nodes.map((n) => m.nodes.get(n)).filter((q): q is Pt => !!q);
    if (p.length < 3) continue;
    const zs = p.map(zOf), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
    const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
    if (z1 - z0 < 1e-6 || Math.min(dx, dy) > 1e-3 || Math.max(dx, dy) < 1e-6) continue;
    out.push({ a: { ...p[0]!, x: Math.min(...xs), y: Math.min(...ys) }, c: { ...p[0]!, x: Math.max(...xs), y: Math.max(...ys) }, z0, z1, half: sh.thickness / 2, off: shellOff(m, sh) });
  }
  wallStripMemo.set(m.shells, out);
  return out;
}

/**
 * The largest shear averaged over a window `width` wide along one cut, kN/m: what a design strip
 * of that width carries (§8.4.1.5's column strip, a quarter of the shorter span each side). Cells
 * are their centre along the cut, their width and |q|; a cut narrower than the window is averaged whole.
 */
export function stripShear(cells: ReadonlyArray<{ at: number; w: number; q: number }>, width: number): number {
  const span = [...cells].map((c) => ({ lo: c.at - c.w / 2, hi: c.at + c.w / 2, q: c.q })).sort((p, q) => p.lo - q.lo);
  if (!span.length) return 0;
  const total = span.reduce((s, c) => s + (c.hi - c.lo), 0);
  if (!(width > 0) || total <= width + 1e-9) return span.reduce((s, c) => s + c.q * (c.hi - c.lo), 0) / Math.max(total, 1e-12);
  let best = 0;
  for (const start of [...span.map((c) => c.lo), ...span.map((c) => c.hi - width)]) {
    const lo = Math.min(Math.max(start, span[0]!.lo), span[span.length - 1]!.hi - width), hi = lo + width;
    let sum = 0, covered = 0;
    for (const c of span) { const o = Math.min(hi, c.hi) - Math.max(lo, c.lo); if (o > 0) { sum += c.q * o; covered += o; } }
    if (covered > 1e-9) best = Math.max(best, sum / covered);
  }
  return best;
}

/** Half the width of the beam or wall along each edge of a panel's extent, m: where its face, not its axis, stands. */
function edgeFaces(m: DemandInput, b: { x0: number; x1: number; y0: number; y1: number; z: number }): { x0: number; x1: number; y0: number; y1: number } {
  const out = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const on = (v: number, w: number) => Math.abs(v - w) < 0.02;
  for (const w of wallStrips(m)) {
    if (w.z0 > b.z + 1e-6 || w.z1 < b.z - 1e-6) continue;
    if (on(w.a.x, w.c.x) && w.c.y > b.y0 + 1e-6 && w.a.y < b.y1 - 1e-6) {
      if (on(w.a.x, b.x0)) out.x0 = Math.max(out.x0, w.half + w.off.x);
      if (on(w.a.x, b.x1)) out.x1 = Math.max(out.x1, w.half - w.off.x);
    }
    if (on(w.a.y, w.c.y) && w.c.x > b.x0 + 1e-6 && w.a.x < b.x1 - 1e-6) {
      if (on(w.a.y, b.y0)) out.y0 = Math.max(out.y0, w.half + w.off.y);
      if (on(w.a.y, b.y1)) out.y1 = Math.max(out.y1, w.half - w.off.y);
    }
  }
  for (const e of m.elements.values()) {
    if (isVertical(m, e) || e.type === 'truss') continue;
    const a = m.nodes.get(e.nodeI), c = m.nodes.get(e.nodeJ);
    if (!a || !c || Math.abs(zOf(a) - b.z) > 0.6 || Math.abs(zOf(c) - b.z) > 0.6) continue;
    const half = (m.sections.get(e.sectionId)?.b ?? 0) / 2, [ox, oy] = memberOff(m, e).off ?? [0, 0];
    if (on(a.x, c.x) && Math.max(a.y, c.y) > b.y0 + 1e-6 && Math.min(a.y, c.y) < b.y1 - 1e-6) {
      if (on(a.x, b.x0)) out.x0 = Math.max(out.x0, half + ox);
      if (on(a.x, b.x1)) out.x1 = Math.max(out.x1, half - ox);
    }
    if (on(a.y, c.y) && Math.max(a.x, c.x) > b.x0 + 1e-6 && Math.min(a.x, c.x) < b.x1 - 1e-6) {
      if (on(a.y, b.y0)) out.y0 = Math.max(out.y0, half + oy);
      if (on(a.y, b.y1)) out.y1 = Math.max(out.y1, half - oy);
    }
  }
  return out;
}

export function slabDemands(m: DemandInput, thickness: (g: DemandGroup) => number | null): SlabDemand[] {
  const out: SlabDemand[] = [];
  const quadNodes = (id: number) => m.shells.quads?.get(id)?.nodes ?? [];
  const plateNodes = (id: number) => m.shells.plates?.get(id)?.nodes ?? [];
  for (const g of m.groups) {
    if (g.kind === 'wall' || (!g.quads.length && !g.plates.length)) continue;
    const keys = new Set([...g.quads.map((q) => `q${q}`), ...g.plates.map((p) => `p${p}`)]);
    const pts = [...g.quads.flatMap(quadNodes), ...g.plates.flatMap(plateNodes)].map((n) => m.nodes.get(n)).filter((p): p is Pt => !!p);
    if (!pts.length) continue;
    const flipOf = new Map<string, number>();
    let horizontal = true;
    for (const [kind, ids, nodesOf] of [['quad', g.quads, quadNodes], ['plate', g.plates, plateNodes]] as const) {
      for (const id of ids) {
        const ax = shellLocalAxes(kind, nodesOf(id).map((n) => m.nodes.get(n)!).filter(Boolean));
        if (!ax) continue;
        if (Math.abs(ax.ez[2]) < VERTICAL) horizontal = false;
        // With the element's local z up, a positive engine moment sags (checked against a downward load).
        flipOf.set(`${kind === 'quad' ? 'q' : 'p'}${id}`, ax.ez[2] >= 0 ? 1 : -1);
      }
    }
    if (!horizontal && (g.kind !== 'slab' || g.stair)) continue;
    const h = thickness(g);
    if (!h) continue;
    const ribbed = g.typology === 'joist' || g.typology === 'waffle';
    const posts = slabPosts(m, keys, h);
    const boxOf = new Map([...keys].map((k) => {
      const pts = (k[0] === 'q' ? quadNodes(Number(k.slice(1))) : plateNodes(Number(k.slice(1)))).map((n) => m.nodes.get(n)).filter((p): p is Pt => !!p);
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return [k, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }] as const;
    }));
    const centre = new Map([...boxOf].map(([k, b]) => [k, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }] as const));
    const best: Record<SlabFace, Signed> = { bottomX: { value: 0 }, bottomY: { value: 0 }, topX: { value: 0 }, topY: { value: 0 } };
    const q = { x: { value: 0 } as Signed, y: { value: 0 } as Signed };
    const xs0 = pts.map((p) => p.x), ys0 = pts.map((p) => p.y);
    const ext = { x0: Math.min(...xs0), x1: Math.max(...xs0), y0: Math.min(...ys0), y1: Math.max(...ys0), z: pts.reduce((a, p) => a + zOf(p), 0) / pts.length };
    const faces = edgeFaces(m, ext);
    const dSlab = Math.max(0.05, h - 0.03);
    const nearColumn = shellsNearColumns(m, boxOf, ext, dSlab);
    const fromFace = (c: { x: number; y: number }, axis: 'x' | 'y') =>
      axis === 'x' ? Math.min(c.x - ext.x0 - faces.x0, ext.x1 - faces.x1 - c.x) : Math.min(c.y - ext.y0 - faces.y0, ext.y1 - faces.y1 - c.y);
    const combos: SlabComboForces[] = [];
    const missing: string[] = [];
    const field = new Map<string, NonNullable<SlabDemand['topField']>[number]>();
    const moments: Record<string, readonly [number, number, number]> = {};
    const peaks = new Map<string, [number, number, number, number]>();
    for (const set of m.sets) {
      const c: SlabComboForces = { combo: set.name, bottomX: 0, bottomY: 0, topX: 0, topY: 0, qx: 0, qy: 0 };
      const shears: Array<{ key: string; q: readonly number[] }> = [];
      const tops: Array<{ key: string; topX: number; topY: number }> = [];
      const all: Array<[string, Record<SlabFace, number>]> = [];
      const read = new Set<string>();
      for (const row of shellRowsIn(set, m.shells, keys)) {
        const key = `${row.kind === 'quad' ? 'q' : 'p'}${row.id}`;
        if (!keys.has(key) || !row.global) continue;
        read.add(key);
        const k = flipOf.get(key) ?? 1;
        const mo = row.global.moment;
        if (m.sets.length === 1) moments[key] = [k * mo.xx, k * mo.yy, k * mo.xy];
        const wa = woodArmer(k * mo.xx, k * mo.yy, k * mo.xy);
        for (const f of SLAB_FACE_KEYS) c[f] = Math.max(c[f], wa[f]);
        all.push([key, wa]);
        if (wa.topX > 1e-6 || wa.topY > 1e-6) tops.push({ key, topX: wa.topX, topY: wa.topY });
        const sh = row.global.shear;
        if (sh && !nearColumn.has(key)) { shears.push({ key, q: sh }); c.qx = Math.max(c.qx, Math.abs(sh[0])); c.qy = Math.max(c.qy, Math.abs(sh[1])); }
      }
      // A shell within an edge beam's or wall's width carries that support's shear, not the slab's: the slab's section starts at its face.
      const underSupport = (ct: { x: number; y: number }) => ct.x < ext.x0 + faces.x0 - 1e-9 || ct.x > ext.x1 - faces.x1 + 1e-9 || ct.y < ext.y0 + faces.y0 - 1e-9 || ct.y > ext.y1 - faces.y1 + 1e-9;
      const slabShears = shears.filter((r) => { const ct = centre.get(r.key); return !ct || !underSupport(ct); });
      const wide = wideBeamShear(slabShears, boxOf, posts);
      const strip = 0.5 * Math.min(ext.x1 - ext.x0, ext.y1 - ext.y0);
      const along = (axis: 'x' | 'y', comp: 0 | 1) => {
        const cuts = new Map<number, { dist: number; cells: Array<{ at: number; w: number; q: number }> }>();
        for (const r of slabShears) {
          const ct = centre.get(r.key), box = boxOf.get(r.key);
          if (!ct || !box) continue;
          const k = Math.round(ct[axis] * 1000) / 1000;
          const cut = cuts.get(k) ?? cuts.set(k, { dist: fromFace(ct, axis), cells: [] }).get(k)!;
          cut.cells.push(axis === 'y' ? { at: ct.x, w: box.x1 - box.x0, q: Math.abs(r.q[comp]!) } : { at: ct.y, w: box.y1 - box.y0, q: Math.abs(r.q[comp]!) });
        }
        return shearAtCritical([...cuts.values()].map((c) => ({ dist: c.dist, q: stripShear(c.cells, strip) })), dSlab);
      };
      if (wide || slabShears.length) {
        c.qx = wide?.qx ?? (slabShears.length ? along('x', 0) : c.qx);
        c.qy = wide?.qy ?? (slabShears.length ? along('y', 1) : c.qy);
      }
      if (read.size < keys.size || (!shears.length && !ribbed)) { missing.push(set.name); continue; }
      for (const f of SLAB_FACE_KEYS) if (c[f] > best[f].value) best[f] = { value: c[f], source: { combo: set.name } };
      for (const [key, wa] of all) {
        const p = peaks.get(key);
        if (!p) peaks.set(key, SLAB_FACE_KEYS.map((f) => Math.max(0, wa[f])) as [number, number, number, number]);
        else for (let i = 0; i < 4; i++) p[i] = Math.max(p[i]!, wa[SLAB_FACE_KEYS[i]!]);
      }
      for (const t of tops) {
        const ct = centre.get(t.key);
        const fe = field.get(t.key) ?? (ct ? { x: ct.x, y: ct.y, topX: 0, topY: 0, box: boxOf.get(t.key)! } : undefined);
        if (fe) { fe.topX = Math.max(fe.topX, t.topX); fe.topY = Math.max(fe.topY, t.topY); field.set(t.key, fe); }
      }
      if (c.qx > q.x.value) q.x = { value: c.qx, source: { combo: set.name } };
      if (c.qy > q.y.value) q.y = { value: c.qy, source: { combo: set.name } };
      combos.push(c);
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const bounds = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z: pts.reduce((a, p) => a + zOf(p), 0) / pts.length };
    const moved = g.quads.map((id) => (m.shells.quads?.get(id) as { offset?: import('../model/element-3d-metadata').ShellOffset } | undefined)?.offset).find((o) => o?.frame === 'global' && o.z);
    out.push({
      memberKeys: [...flipOf.keys()], key: `slab:${g.id}`, name: g.name, level: g.level, ...(moved ? { mid: moved.z } : {}),
      lx: bounds.x1 - bounds.x0, ly: bounds.y1 - bounds.y0, bounds, h, m: best, q, combos,
      ...(field.size ? { topField: [...field.values()] } : {}),
      ...(peaks.size && !ribbed ? { faceField: [...peaks].map(([key, p]) => ({ box: boxOf.get(key)!, m: p })) } : {}),
      ...(g.holes?.length ? { openings: g.holes.map((hl) => hl.map((p) => ({ x: p.x, y: p.y }))) } : {}),
      ...(m.sets.length === 1 && !missing.length ? { moments } : {}),
      ...(missing.length ? { missing } : {}),
    });
  }
  return out;
}

type V3 = [number, number, number];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tensorAlong = (t: { xx: number; yy: number; zz: number; xy: number; yz: number; zx: number }, a: V3, b: V3) =>
  dot3(a, [t.xx * b[0] + t.xy * b[1] + t.zx * b[2], t.xy * b[0] + t.yy * b[1] + t.yz * b[2], t.zx * b[0] + t.yz * b[1] + t.zz * b[2]]);

const planOff = (o: { x: number; y: number }): { off?: readonly [number, number] } => (Math.abs(o.x) + Math.abs(o.y) > 1e-9 ? { off: [o.x, o.y] } : {});

/** The beams, walls and columns a level's slabs rest on, in plan at elevation `z`. */
export function levelGeometry(m: DemandInput, level: string, z: number): LevelGeometry {
  const at = (p: Pt | undefined) => !!p && Math.abs(zOf(p) - z) < 0.05;
  const beams: PlanBeam[] = [];
  const columns: PlanColumn[] = [];
  for (const e of m.elements.values()) {
    if (e.type === 'truss') continue;
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    const sec = m.sections.get(e.sectionId);
    if (isVertical(m, e)) {
      const top = at(a) ? a : at(b) ? b : undefined;
      if (top && !columns.some((k) => Math.hypot(k.x - top.x, k.y - top.y) < 0.05)) {
        const [ex, ey] = planExtent(planAxes(e, a!, b!, m.sections as never), sec?.b ?? 0.3, sec?.h ?? 0.3);
        columns.push({ x: top.x, y: top.y, b: ex, h: ey, ...memberOff(m, e) });
      }
    } else if (at(a) && at(b)) beams.push({ x1: a!.x, y1: a!.y, x2: b!.x, y2: b!.y, b: sec?.b ?? 0.2, ...(sec?.h ? { h: sec.h } : {}), kind: 'beam', ...memberOff(m, e) });
  }
  const held = [...m.supportNodes].map((n) => m.nodes.get(n)).filter((p): p is Pt => at(p));
  const inLine = new Set<Pt>();
  for (const axis of ['x', 'y'] as const) {
    const along = axis === 'x' ? 'y' : 'x';
    const rows = new Map<number, Pt[]>();
    for (const p of held) { const k = Math.round(p[axis] * 100); rows.set(k, [...(rows.get(k) ?? []), p]); }
    for (const row of rows.values()) {
      const sorted = row.sort((p, q) => p[along] - q[along]);
      let start = 0;
      for (let i = 1; i <= sorted.length; i++) {
        if (i < sorted.length && sorted[i]![along] - sorted[i - 1]![along] <= 1.5) continue;
        if (i - start >= 2) {
          const a = sorted[start]!, b = sorted[i - 1]!;
          beams.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, b: 0, kind: 'wall' });
          for (let k = start; k < i; k++) inLine.add(sorted[k]!);
        }
        start = i;
      }
    }
  }
  for (const p of held) if (!inLine.has(p) && !columns.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < 0.05)) columns.push({ x: p.x, y: p.y, b: 0, h: 0 });
  for (const g of m.groups) {
    if (g.kind !== 'wall') continue;
    const shells = [...g.quads.map((id) => m.shells.quads?.get(id)), ...g.plates.map((id) => m.shells.plates?.get(id))].filter((x): x is NonNullable<typeof x> => !!x);
    const pts = shells.flatMap((x) => x.nodes.map((n) => m.nodes.get(n))).filter((p): p is Pt => at(p));
    if (pts.length < 2) continue;
    const dx = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)), dy = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    const key = (p: Pt) => (dx >= dy ? p.x : p.y);
    const sorted = [...pts].sort((p, q) => key(p) - key(q));
    const w: PlanBeam = { x1: sorted[0]!.x, y1: sorted[0]!.y, x2: sorted[sorted.length - 1]!.x, y2: sorted[sorted.length - 1]!.y, b: shells[0]!.thickness, kind: 'wall', ...planOff(shellOff(m, shells[0]!)) };
    if (!beams.some((o) => o.kind === 'wall' && Math.hypot(o.x1 - w.x1, o.y1 - w.y1) + Math.hypot(o.x2 - w.x2, o.y2 - w.y2) < 0.05)) beams.push(w);
  }
  return { level, beams, columns, z };
}

export function wallDemands(m: DemandInput): WallDemand[] {
  const out: WallDemand[] = [];
  const nodesOf = (kind: 'quad' | 'plate', id: number) => (kind === 'quad' ? m.shells.quads?.get(id) : m.shells.plates?.get(id))?.nodes ?? [];
  const thicknessOf = (kind: 'quad' | 'plate', id: number) => (kind === 'quad' ? m.shells.quads?.get(id) : m.shells.plates?.get(id))?.thickness ?? 0;
  const framed = new Set([...m.elements.values()].flatMap((e) => [e.nodeI, e.nodeJ]));
  const shellsAt = new Map<number, Array<{ key: string; minZ: number; flat: boolean }>>();
  for (const [kind, map] of [['q', m.shells.quads], ['p', m.shells.plates]] as const) for (const sh of map?.values() ?? []) {
    const z = sh.nodes.map((n) => zOf(m.nodes.get(n)));
    const info = { key: `${kind}${sh.id}`, minZ: Math.min(...z), flat: Math.max(...z) - Math.min(...z) < 1e-3 };
    for (const n of sh.nodes) shellsAt.set(n, [...(shellsAt.get(n) ?? []), info]);
  }
  for (const g of m.groups) {
    if (!g.quads.length && !g.plates.length) continue;
    const own = new Set([...g.quads.map((id) => `q${id}`), ...g.plates.map((id) => `p${id}`)]);
    const shells = [...g.quads.map((id) => ({ kind: 'quad' as const, id })), ...g.plates.map((id) => ({ kind: 'plate' as const, id }))];
    const geo = shells.map((sh) => {
      const own = (sh.kind === 'quad' ? m.shells.quads : m.shells.plates)?.get(sh.id), off = own ? shellOff(m, own) : { x: 0, y: 0 };
      const pts = nodesOf(sh.kind, sh.id).map((n) => m.nodes.get(n)).filter((p): p is Pt => !!p).map((p) => (off.x || off.y ? { ...p, x: p.x + off.x, y: p.y + off.y } : p));
      return { ...sh, key: `${sh.kind === 'quad' ? 'q' : 'p'}${sh.id}`, pts, axes: shellLocalAxes(sh.kind, pts), t: thicknessOf(sh.kind, sh.id) };
    }).filter((x) => x.pts.length >= 3 && x.axes);
    if (!geo.length) continue;
    const vertical = geo.every((x) => Math.abs(x.axes!.ez[2]) < 1 - VERTICAL);
    if (g.kind !== 'wall' && !(vertical && g.kind !== 'slab')) continue;
    if (!vertical) continue;
    const n = geo[0]!.axes!.ez;
    const ul = Math.hypot(n[0], n[1]) || 1;
    const u: V3 = [-n[1] / ul, n[0] / ul, 0], v: V3 = [0, 0, 1];
    const uOf = (p: Pt) => p.x * u[0] + p.y * u[1];
    const zs = [...new Set(geo.flatMap((x) => x.pts.map((p) => Math.round(zOf(p) * 1000) / 1000)))].sort((a, b) => a - b);
    const z0 = zs[0]!, z1 = zs[zs.length - 1]!;
    const cuts = [z0, ...(m.levelZs ?? []).filter((z) => z > z0 + 1e-3 && z < z1 - 1e-3), z1];
    for (let k = 0; k < cuts.length - 1; k++) {
      const lo = cuts[k]!, hi = cuts[k + 1]!;
      const inside = geo.filter((x) => { const zc = x.pts.reduce((s, p) => s + zOf(p), 0) / x.pts.length; return zc > lo && zc < hi; });
      const base = inside.flatMap(piece => {
        const edges = wallBaseEdges(piece.pts, lo, 1e-3, uOf);
        return edges.length ? [{ ...piece, edges }] : [];
      });
      if (!base.length) continue;
      const thickness = Math.min(...inside.map((x) => x.t).filter((t) => t > 0));
      if (!(thickness > 0)) continue;
      const allPts = inside.flatMap((x) => x.pts);
      const first = allPts.reduce((a, p) => (p.x < a.x - 1e-6 || (Math.abs(p.x - a.x) <= 1e-6 && p.y < a.y) ? p : a));
      const far = allPts.reduce((a, p) => (Math.abs(uOf(p) - uOf(first)) > Math.abs(uOf(a) - uOf(first)) ? p : a));
      const sign = uOf(far) >= uOf(first) ? 1 : -1;
      const along = (p: Pt) => sign * (uOf(p) - uOf(first));
      const centroid = (x: { pts: Pt[] }) => ({ s: x.pts.reduce((t, p) => t + along(p), 0) / x.pts.length, z: x.pts.reduce((t, p) => t + zOf(p), 0) / x.pts.length - lo });
      /** The shells above a cut at `zc` (from the base) with their edges on it, and the stretches of wall those edges make. */
      const cutAt = (zc: number) => {
        const pieces = inside.filter((x) => centroid(x).z > zc).flatMap((piece) => {
          const edges = wallBaseEdges(piece.pts, lo + zc, 1e-3, uOf);
          return edges.length ? [{ ...piece, edges }] : [];
        });
        const stretches = joinedIntervals(pieces.flatMap((pc) => pc.edges.map((e) => [along(e.start), along(e.end)] as const)));
        return { pieces, stretches };
      };
      const atBase = cutAt(0);
      const geometric = atBase.stretches.slice(1).map((st, i) => {
        const u0 = atBase.stretches[i]![1], u1 = st[0];
        const over = inside.filter((x) => { const c = centroid(x); return c.s > u0 && c.s < u1; });
        const head = over.length ? Math.min(...over.map((x) => Math.min(...x.pts.map((p) => zOf(p))) - lo)) : hi - lo;
        return { u0, u1, z0: 0, z1: head };
      });
      const boxes = g.openings?.length ? openingBoxes(g.openings) : geometric;
      /** P, M and V at a cut through some of its stretches, by combination; the shells' forces read for each set. */
      const softWall = (set: DemandSet) => (set.seismic ? m.softStorey?.('wall', hi) : null) ?? NO_FACTOR;
      const readCut = (pieces: typeof atBase.pieces, centre: number, zc: number, keys: ReadonlySet<string>) => {
        const by = new Map(pieces.map((x) => [x.key, x]));
        const combos: WallComboForces[] = [];
        const missing: string[] = [];
        for (const set of m.sets) {
          let muV = 0, muH = 0;
          const gl: CutForces = { n: 0, mx: 0, my: 0, vx: 0, vy: 0 };
          const strips: Parameters<typeof wallBaseResultants>[0][number][] = [];
          const read = new Set<string>();
          for (const row of shellRowsIn(set, m.shells, keys)) {
            const key = `${row.kind === 'quad' ? 'q' : 'p'}${row.id}`;
            if (!keys.has(key) || !row.global) continue;
            read.add(key);
            muV = Math.max(muV, Math.abs(tensorAlong(row.global.moment, v, v)));
            muH = Math.max(muH, Math.abs(tensorAlong(row.global.moment, u, u)));
            const b = by.get(key);
            if (!b) continue;
            const dz = b.pts.reduce((t, pt) => t + zOf(pt), 0) / b.pts.length - (lo + zc);
            const sigma = tensorAlong(row.global.stress, v, v);
            const tau = sign * tensorAlong(row.global.stress, u, v);
            const plate = plateTraction(row.global, b.axes!.ez, v);
            for (const { width, start, end, x, y } of b.edges) {
              strips.push({ u: (along(start) + along(end)) / 2, width, thickness: row.thickness, sigma, tau, dz });
              const area = row.thickness * width;
              const f = -sigma * area;
              const vx = -tensorAlong(row.global.stress, [1, 0, 0], v) * area + plate.force[0] * width;
              const vy = -tensorAlong(row.global.stress, [0, 1, 0], v) * area + plate.force[1] * width;
              gl.n += f;
              gl.mx += f * y - vy * dz + plate.couple[0] * width;
              gl.my += -f * x + vx * dz + plate.couple[1] * width;
              gl.vx += vx;
              gl.vy += vy;
            }
          }
          if (read.size < keys.size) { missing.push(set.name); continue; }
          const { pu, mu, vu } = wallBaseResultants(strips, centre);
          const within = momentWithinShells(strips);
          gl.mx += within * sign * u[1];
          gl.my -= within * sign * u[0];
          const k = softWall(set);
          combos.push({ combo: set.name, ...(set.seismic ? { seismic: true } : {}), pu, mu: Math.abs(mu + within) * k.moment, vu: Math.abs(vu) * k.shear, muV: muV * k.moment, muH: muH * k.moment, global: { n: gl.n, mx: gl.mx * k.moment, my: gl.my * k.moment, vx: gl.vx * k.shear, vy: gl.vy * k.shear } });
        }
        return { combos, missing };
      };
      const planOf = (s0: number, s1: number) => {
        const at = (s: number) => ({ x: first.x + sign * u[0] * s, y: first.y + sign * u[1] * s });
        const a = at(s0), b = at(s1);
        return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      };
      const heldOf = (nodes: number[]) => nodes.filter((nd) => m.supportNodes.has(nd) || framed.has(nd) || (shellsAt.get(nd) ?? []).some((x) => x.minZ < lo - 1e-3 || (!own.has(x.key) && x.flat)));
      const storeyKey = `wall:${g.id}:${k}`;
      const level = m.levelAt ? m.levelAt(lo) : g.level;
      const lintels = boxes.flatMap((box, i) => {
        const l = lintelOf(box, boxes, hi - lo);
        if (!l) return [];
        const mid = (l.z0 + l.z1) / 2;
        const over = inside.filter((x) => { const c = centroid(x); return c.s > box.u0 + 1e-3 && c.s < box.u1 - 1e-3 && c.z > l.z0 && c.z < l.z1; });
        const keys = new Set(over.map((x) => x.key));
        const edgesAt = (s: number) => over.filter((x) => s <= box.u0 + 1e-3 || centroid(x).s < s).flatMap((x) => x.pts.flatMap((p, j) => {
          const q = x.pts[(j + 1) % x.pts.length]!;
          return Math.abs(along(p) - s) < 1e-3 && Math.abs(along(q) - s) < 1e-3 && Math.abs(zOf(p) - zOf(q)) > 1e-6 ? [{ key: x.key, z: (zOf(p) + zOf(q)) / 2 - lo, height: Math.abs(zOf(q) - zOf(p)), ds: centroid(x).s - s }] : [];
        }));
        const ends = [edgesAt(box.u0), edgesAt(box.u1)];
        const inner = [...new Set(over.flatMap((x) => x.pts.map((p) => Math.round(along(p) * 1000) / 1000)))].filter((sv) => sv > box.u0 + 1e-3 && sv < box.u1 - 1e-3);
        const midS = inner.length ? inner.reduce((a, sv) => (Math.abs(sv - (box.u0 + box.u1) / 2) < Math.abs(a - (box.u0 + box.u1) / 2) ? sv : a)) : null;
        const middle = midS === null ? [] : edgesAt(midS);
        const combos: LintelCombo[] = [];
        for (const set of m.sets) {
          const rows = new Map(shellRowsIn(set, m.shells, keys).filter((r) => r.global).map((r) => [`${r.kind === 'quad' ? 'q' : 'p'}${r.id}`, r]));
          if (rows.size < keys.size) continue;
          const [a, b, c] = [...ends, middle].map((list) => lintelCut(list.map((e) => { const r = rows.get(e.key)!; return { z: e.z, height: e.height, ds: e.ds, thickness: r.thickness, sigma: tensorAlong(r.global!.stress, u, u), tau: sign * tensorAlong(r.global!.stress, u, v) }; }), mid));
          const k = softWall(set);
          combos.push({ combo: set.name, ...(set.seismic ? { seismic: true } : {}), vStart: a!.v * k.shear, mStart: a!.m * k.moment, nStart: a!.n, vEnd: b!.v * k.shear, mEnd: b!.m * k.moment, nEnd: b!.n, ...(middle.length ? { mSpan: c!.m * k.moment, nSpan: c!.n, xSpan: midS! - box.u0 } : {}) });
        }
        return combos.length && ends.every((e) => e.length) ? [{ key: `${storeyKey}:l${i}`, name: `${g.name}-D${i + 1}`, box, span: l.span, depth: l.depth, thickness, memberKeys: [...keys], depthElements: Math.min(...ends.map((e) => e.length)), combos }] : [];
      });
      const lintelKeys = new Set(lintels.flatMap((l) => l.memberKeys));
      const pierDemands = (zc: number, cut: ReturnType<typeof cutAt>, n: number): WallDemand[] => cut.stretches.map(([s0, s1], j) => {
        const pieces = cut.pieces.map((pc) => ({ ...pc, edges: pc.edges.filter((e) => { const sm = (along(e.start) + along(e.end)) / 2; return sm > s0 - 1e-6 && sm < s1 + 1e-6; }) })).filter((pc) => pc.edges.length);
        const h = pierHeight(boxes, zc, hi - lo, [s0, s1]);
        // A pier at the base answers for the whole wall over its stretch but the lintels; one at a sill only for its own height.
        const keys = new Set(inside.filter((x) => { const c = centroid(x); return c.s > s0 - 1e-6 && c.s < s1 + 1e-6 && c.z > zc && (zc === 0 || c.z < zc + h) && !lintelKeys.has(x.key); }).map((x) => x.key));
        const nodes = [...new Set(pieces.flatMap((pc) => pc.edges.flatMap((e) => [e.start.id, e.end.id])))];
        const read = readCut(pieces, (s0 + s1) / 2, zc, keys);
        return {
          memberKeys: [...keys], key: `${storeyKey}:p${n}-${j}`, name: `${g.name}-P${n === 0 ? j + 1 : `${n}.${j + 1}`}`, level,
          length: s1 - s0, height: h, unsupported: hi - lo, thickness, baseElements: pieces.reduce((t, pc) => t + pc.edges.length, 0), plan: planOf(s0, s1), z: lo + zc,
          base: { nodes: nodes.length, held: heldOf(nodes).length, unheld: nodes.filter((nd) => !heldOf([nd]).length) }, baseNodes: nodes, combos: read.combos,
          segment: { of: storeyKey, cut: zc, index: j }, ...(read.missing.length ? { missing: read.missing } : {}),
        };
      });
      const length = atBase.stretches.length ? atBase.stretches[atBase.stretches.length - 1]![1] - atBase.stretches[0]![0] : 0;
      if (!(length > 0)) continue;
      if (atBase.stretches.length > 1) {
        const piers = pierDemands(0, atBase, 0);
        if (piers[0]) Object.assign(piers[0], { openings: boxes, storey: { length, height: hi - lo }, ...(lintels.length ? { lintels } : {}) });
        out.push(...piers);
      } else {
        const keys = new Set(inside.map((x) => x.key));
        const baseNodes = [...new Set(atBase.pieces.flatMap((pc) => pc.edges.flatMap((e) => [e.start.id, e.end.id])))];
        const held = heldOf(baseNodes);
        const read = readCut(atBase.pieces, (atBase.stretches[0]![0] + atBase.stretches[0]![1]) / 2, 0, keys);
        out.push({
          memberKeys: [...keys], key: storeyKey, name: g.name, level,
          length, height: hi - lo, thickness, baseElements: atBase.pieces.length, plan: planOf(atBase.stretches[0]![0], atBase.stretches[0]![1]), z: lo, base: { nodes: baseNodes.length, held: held.length, unheld: baseNodes.filter((nd) => !held.includes(nd)) }, baseNodes, combos: read.combos,
          ...(boxes.length ? { openings: boxes, storey: { length, height: hi - lo } } : {}), ...(lintels.length ? { lintels } : {}),
          ...(read.missing.length ? { missing: read.missing } : {}),
        });
      }
      pierCuts(boxes, hi - lo).slice(1).forEach((zc, n) => {
        const cut = cutAt(zc);
        if (cut.stretches.length > 1) out.push(...pierDemands(zc, cut, n + 1));
      });
    }
  }
  return out;
}

function plateTraction(global: NonNullable<ShellCentreRow['global']>, normal: V3, v: V3): { force: V3; couple: V3 } {
  const q = global.shear ? -(global.shear[0] * v[0] + global.shear[1] * v[1] + global.shear[2] * v[2]) : 0;
  const mv: V3 = [tensorAlong(global.moment, [1, 0, 0], v), tensorAlong(global.moment, [0, 1, 0], v), tensorAlong(global.moment, [0, 0, 1], v)];
  return {
    force: [q * normal[0], q * normal[1], q * normal[2]],
    couple: [normal[1] * mv[2] - normal[2] * mv[1], normal[2] * mv[0] - normal[0] * mv[2], normal[0] * mv[1] - normal[1] * mv[0]],
  };
}


type PunchingShell = { kind: 'quad' | 'plate'; id: number };
type SheetPunchingDemand = PunchingDemand & { slab: readonly PunchingShell[] };

/** Level frame beams reach the joint along two perpendicular directions: they, not the slab around the column, take its load. */
/**
 * Whether two members square to each other within 10° lie in the slab's plane at the joint, `normal`
 * the slab's: an inclined tier is framed by its rakers and ring beams as a floor by its beams, and
 * a stand's radial frames by ring beams a few degrees off square.
 */
function framedBothWays(m: DemandInput, at: readonly El[], normal: readonly number[]): boolean {
  const len = (v: readonly number[]) => Math.hypot(v[0]!, v[1]!, v[2]!);
  const dot = (u: readonly number[], v: readonly number[]) => u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  const inPlane = at.filter((o) => o.type !== 'truss').map((o) => direction(m, o)).filter((v) => len(v) > 0 && Math.abs(dot(v, normal)) <= FRAMED_SQUARE * len(v) * len(normal));
  return inPlane.some((u, i) => inPlane.slice(i + 1).some((v) => Math.abs(dot(u, v)) <= FRAMED_SKEW * len(u) * len(v)));
}

/** The column standing on the joint, whatever group it was drawn in. */
function columnAbove(m: DemandInput, at: readonly El[], node: number, below: El): { e: El; forward: boolean } | undefined {
  const z = zOf(m.nodes.get(node));
  const e = at.find((o) => o !== below && isVertical(m, o) && zOf(m.nodes.get(o.nodeI === node ? o.nodeJ : o.nodeI)) > z + 1e-6);
  return e ? { e, forward: e.nodeI === node } : undefined;
}

function slabTransfer(m: DemandInput, below: { e: El; forward: boolean }, above: { e: El; forward: boolean } | undefined, plan: PlanSection) {
  const axB = axesOf(m, below.e), axA = above ? axesOf(m, above.e) : null;
  if (!axB || (above && !axA)) return null;
  const sB = below.forward ? 1 : -1, sA = above?.forward === false ? -1 : 1;
  const world = (f: StationForces | undefined, ax: { ex: V3; ey: V3; ez: V3 }, s: number): V3 =>
    f ? [0, 1, 2].map((k) => s * (f.torsion * ax.ex[k]! + f.my * ax.ey[k]! + f.mz * ax.ez[k]!)) as V3 : [0, 0, 0];
  return (b: StationForces | undefined, a: StationForces | undefined): Pick<SlabJointForce, 'unbalancedMomentX' | 'unbalancedMomentY'> => {
    const hb = world(b, axB, sB), ha = a && axA ? world(a, axA, sA) : [0, 0, 0];
    const d = [0, 1, 2].map((k) => hb[k]! - ha[k]!);
    const on = (u: [number, number]) => d[0]! * u[0] + d[1]! * u[1];
    return { unbalancedMomentX: on(plan.x), unbalancedMomentY: on(plan.y) };
  };
}

export function punchingDemands(m: DemandInput): SheetPunchingDemand[] {
  const inc = incidence(m);
  type Shell = PunchingShell & { nodes: readonly number[]; thickness: number; normal: readonly number[] };
  const shellsAt = new Map<number, Shell[]>(), walled = new Set<number>();
  for (const [kind, map] of [['quad', m.shells.quads], ['plate', m.shells.plates]] as const) {
    for (const sh of map?.values() ?? []) {
      const pts = sh.nodes.map(n => m.nodes.get(n)).filter((p): p is Pt => !!p);
      if (pts.length < 3) continue;
      const ax = shellLocalAxes(kind, pts);
      if (!ax || Math.abs(ax.ez[2]) < VERTICAL) { for (const n of sh.nodes) walled.add(n); continue; }
      const shell = { ...sh, kind, normal: ax.ez };
      for (const n of sh.nodes) {
        const local = shellsAt.get(n) ?? [];
        if (!shellsAt.has(n)) shellsAt.set(n, local);
        local.push(shell);
      }
    }
  }
  const connected = new Map<Shell, readonly PunchingShell[]>();
  const slabOf = (shells: Shell[]) => {
    const first = shells[0]!;
    const cached = connected.get(first);
    if (cached) return cached;
    const members = new Set([first]);
    for (const shell of members) {
      for (const n of shell.nodes) {
        for (const neighbour of shellsAt.get(n) ?? []) members.add(neighbour);
      }
    }
    const slab = [...members].map(({ kind, id }) => ({ kind, id }));
    for (const shell of members) connected.set(shell, slab);
    return slab;
  };
  const contours = new Map<readonly PunchingShell[], ContourEdge[]>();
  const contourOf = (slab: readonly PunchingShell[]) => {
    const known = contours.get(slab);
    if (known) return known;
    const made = slabContour(slab.map(({ kind, id }) => {
      const sh = (kind === 'quad' ? m.shells.quads : m.shells.plates)!.get(id)!, off = shellOff(m, sh);
      return sh.nodes.map((n) => m.nodes.get(n)).filter((q): q is Pt => !!q).map((q) => ({ x: q.x + off.x, y: q.y + off.y, z: zOf(q) }));
    }));
    contours.set(slab, made);
    return made;
  };
  const beams = new Set(m.groups.filter((g) => g.kind === 'beam').flatMap((g) => g.elements));
  const out: SheetPunchingDemand[] = [], columns = new Map<readonly PunchingShell[], Array<{ x: number; y: number }>>();
  for (const g of m.groups) {
    if (g.kind !== 'column') continue;
    const run = chain(m, g.elements);
    if (!run || !run.every(({ e }) => isVertical(m, e))) continue;
    run.forEach((r, i) => {
      const node = r.forward ? r.e.nodeJ : r.e.nodeI;
      const shells = shellsAt.get(node);
      if (!shells?.length) return;
      const own = slabOf(shells), { x, y } = m.nodes.get(node)!;
      columns.set(own, [...(columns.get(own) ?? []), { x, y }]);
      if (shells.some((sh) => framedBothWays(m, inc.get(node) ?? [], sh.normal))) return;
      const above = run[i + 1] ?? columnAbove(m, inc.get(node) ?? [], node, r.e);
      const p = m.nodes.get(node)!, thickness = Math.min(...shells.map((sh) => sh.thickness)), slab = own;
      const ax = axesOf(m, r.e), sec = m.sections.get(r.e.sectionId), plan = planSection(ax ? { b: [ax.ey[0], ax.ey[1]], h: [ax.ez[0], ax.ez[1]] } : { b: [0, 1], h: [1, 0] }, sec?.b ?? 0.3, sec?.h ?? 0.3);
      const centre = standingAt(m, r.e, node, p);
      const edgeBeams = (inc.get(node) ?? []).filter((o) => beams.has(o.id)).flatMap((o) => {
        const u = direction(m, o), k = o.nodeI === node ? 1 : -1, width = m.sections.get(o.sectionId)?.b;
        return width ? [{ way: [k * u[0], k * u[1]] as const, at: standingAt(m, o, node, p), width }] : [];
      });
      const upper = above ? standingAt(m, above.e, node, p) : centre;
      const alone = Math.hypot(upper.x - centre.x, upper.y - centre.y) < 1e-3 && !walled.has(node) && !m.supportNodes.has(node) && !m.actedNodes?.has(node) && (inc.get(node) ?? []).every((o) => o === r.e || o === above?.e);
      const transfer = slabTransfer(m, r, above, plan);
      const forces: SlabJointForce[] = !transfer ? [] : m.sets.map((set, k) => {
        const by = forcesOf(set);
        const fb = by.get(r.e.id), fa = above ? by.get(above.e.id) : undefined;
        const b = fb ? extractForcesAtStation(fb, r.forward ? 1 : 0) : undefined;
        const a = fa && above ? extractForcesAtStation(fa, above.forward ? 0 : 1) : undefined;
        return {
          combinationId: k, combinationName: set.name,
          axialBelow: b ? -b.n : null, axialAbove: a ? -a.n : above ? null : 0, directlyDelivered: 0,
          ...transfer(b, a),
        };
      });
      out.push({
        key: `punching:${g.id}:${i}`, name: g.name, level: m.levelAt ? m.levelAt(zOf(p)) : g.level,
        thickness, slab,
        joint: withSlabEdges({
          nodeId: node, at: { x: p.x, y: p.y }, columnElementId: r.e.id, b: plan.b, h: plan.h, ...(isRectangle(sec) ? {} : { notRectangular: true as const }), ...(alone ? { alone } : {}), ...(edgeBeams.length ? { edgeBeams } : {}),
          ...(Math.hypot(centre.x - p.x, centre.y - p.y) > 1e-9 ? { centre } : {}), ...(plan.turn ? { turn: plan.turn } : {}),
          elementBelow: r.e.id, elementAbove: above?.e.id ?? null, forces,
        }, contourOf(slab), thickness, zOf(p)),
        adjoining: shells.map((sh) => ({ elementId: sh.id, nodeIds: sh.nodes, points: sh.nodes.map((n) => m.nodes.get(n)!).map((q) => ({ id: q.id, x: q.x, y: q.y, z: q.z ?? 0 })) })),
      });
    });
  }
  return out.map((k) => ({ ...k, joint: withSlabOpenings(k.joint, contourOf(k.slab), { z: zOf(m.nodes.get(k.joint.nodeId)!), columns: columns.get(k.slab) }) }));
}
