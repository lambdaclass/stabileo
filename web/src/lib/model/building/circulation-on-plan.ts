/**
 * A stair or ramp laid out on the plan (`circulation.ts`) built into the model: each flight and
 * ramp an inclined plate, each landing a flat one, joined where they meet. The steps' weight goes
 * on the dead case (the waist's comes from the material), the beams their edges land on are cut
 * so the plates share their nodes, and each flight of steps is designed as a stair, linked to its
 * plates. Declared one physical stair (or ramp), with its layout kept to be read again.
 */
import { modelStore } from '../../store/model.svelte';
import { buildFlightInto } from '../stair-convert';
import { stepWeightPerInclinedArea, type Vec3 } from '../stair';
import { splitAtNodes } from '../edit/cut-members';
import { designStairFromFlight, detachDesigns, type FlightDesigns } from '../../store/stair-link';
import { createUseZone, deadCaseId, liveCaseId } from '../../store/use-zones';
import { addFloorLoadDef, removeFloorLoadDef, removeLoadZone } from '../../store/defined-loads';
import { sortedLevels } from '../grid';
import type { FloorLoadDef } from '../loads/floor-definitions';
import { endMark, type AsLoadsRecord } from './stair-transfer';
import { declare, nextName } from './declare';
import { flightCorners3, layoutCirculation, type CirculationLayout, type CirculationSpec } from './circulation';
import { framesLevel, type P2, nodeZ } from './draw-on-plan';
import { REACH_M, wallsAtLevel } from './plan-supports';
import { restLandings, type LandingRest, type LandingRested } from './landing-rest';
import { slabOutlines } from './slab-outlines';
import { insidePolygon } from './slab-panels';

/** What a stair or ramp keeps of how it was drawn, to be laid out again (`storedCirculations`). */
export type StoredCirculation = Pick<CirculationSpec, 'path' | 'kinds' | 'width' | 'zFrom' | 'zTo' | 'risers' | 'firstRiser' | 'lastRiser'> & Partial<Pick<CirculationSpec, 'riserTarget' | 'maxSlope' | 'landingRun'>> & {
  /**
   * The physical stair the group is part of. In PRO each plane of a stair becomes a plate of its
   * own, every one carrying this same data (`platesFromShells`): they are one stair. Absent in
   * projects from before it, where the walking line and levels tell the parts apart (`circulationKey`).
   */
  uid?: string;
  /**
   * Put on its supports as loads: the line loads on beams, the strips of slab that take an end
   * (`zones`, each loaded by the definitions `defs`), and what each end, foot and head, rests on.
   * Projects from before `ends` say nothing of it: their ends are read as they are now (`asLoadsEnds`).
   */
  asLoads?: { loads: number[]; live: number; waist: number; ends?: [CirculationEnd, CirculationEnd]; zones?: number[]; defs?: number[] } & Pick<AsLoadsRecord, 'tag' | 'expected' | 'cases' | 'strips' | 'materialId'>;
  /** What its landings rest on besides the flights (`landing-rest.ts`); absent, nothing. */
  landing?: LandingRest;
  /** Its live load as plates, kN/m² of plan; written whenever it is placed, 0 included. Absent only in older projects, where its plates' loads say it (`circulationLive`). */
  live?: number;
  /** Meshed with the slab it rests on before every analysis (`stair-join.ts`). */
  joined?: boolean;
};

const stored = (spec: CirculationSpec): StoredCirculation => ({
  path: spec.path, kinds: spec.kinds ?? [], width: spec.width, zFrom: spec.zFrom, zTo: spec.zTo, riserTarget: spec.riserTarget, maxSlope: spec.maxSlope,
  ...(spec.risers ? { risers: spec.risers } : {}), ...(spec.firstRiser !== undefined ? { firstRiser: spec.firstRiser } : {}), ...(spec.lastRiser !== undefined ? { lastRiser: spec.lastRiser } : {}),
  ...(spec.landingRun !== undefined ? { landingRun: spec.landingRun } : {}),
});

/** Whether a group is a stair or a ramp. */
export function isCirculation(g: { data?: unknown }): boolean {
  const k = (g.data as { kind?: string } | undefined)?.kind;
  return k === 'stair' || k === 'ramp';
}

/** The shells of the model's stairs and ramps («q12»), which the plan draws as stairs rather than as plates. */
export function circulationShellKeys(): Set<string> {
  const out = new Set<string>();
  for (const g of modelStore.model.groups.values()) if (isCirculation(g)) for (const q of g.members.quads ?? []) out.add(`q${q}`);
  return out;
}

/**
 * Which physical stair or ramp a group is part of, or null for any other group: its `uid`, or in
 * projects from before it, its kind, walking line, levels and width, which every part repeats.
 */
export function circulationKey(g: { data?: unknown }): string | null {
  const d = g.data as { kind?: string; circulation?: StoredCirculation } | undefined;
  if ((d?.kind !== 'stair' && d?.kind !== 'ramp') || !d.circulation) return null;
  const c = d.circulation;
  return c.uid ?? `${d.kind}|${JSON.stringify(c.path.map((p) => [p.x, p.y]))}|${c.zFrom}|${c.zTo}|${c.width}`;
}

/** Every group of the stair or ramp `groupId` is part of, by id; none when it is no stair. */
export function circulationParts(groupId: number): number[] {
  const g = modelStore.model.groups.get(groupId);
  const key = g ? circulationKey(g) : null;
  if (key === null) return [];
  return [...modelStore.model.groups.values()].filter((x) => circulationKey(x) === key).map((x) => x.id).sort((a, b) => a - b);
}

let uidSeq = 0;
/** A stair's `uid`, unlike any other in the model. */
function newUid(): string {
  const taken = new Set([...modelStore.model.groups.values()].map(circulationKey));
  let id: string;
  do id = `c-${Date.now().toString(36)}-${(++uidSeq).toString(36)}`; while (taken.has(id));
  return id;
}

/**
 * The model's stairs and ramps, each once however many plates PRO made of it, laid out again from
 * what it keeps: `id` its first group (the one it was declared as), `groups` all of them, `quads`
 * the plates of every one.
 */
export function storedCirculations(): Array<{ id: number; groups: number[]; kind: 'stair' | 'ramp'; quads: number[]; circulation: StoredCirculation; layout: CirculationLayout }> {
  const out: ReturnType<typeof storedCirculations> = [];
  const byKey = new Map<string, (typeof out)[number]>();
  for (const g of [...modelStore.model.groups.values()].sort((a, b) => a.id - b.id)) {
    const key = circulationKey(g);
    if (key === null) continue;
    const seen = byKey.get(key);
    if (seen) { seen.groups.push(g.id); seen.quads.push(...(g.members.quads ?? [])); continue; }
    const d = g.data as { kind: 'stair' | 'ramp'; circulation: StoredCirculation };
    const c = d.circulation;
    const entry = { id: g.id, groups: [g.id], kind: d.kind, quads: [...(g.members.quads ?? [])], circulation: c, layout: layoutCirculation({ riserTarget: 0.175, maxSlope: 0.08, ...c, kinds: c.kinds ?? [] }) };
    byKey.set(key, entry);
    out.push(entry);
  }
  return out;
}

/** The slope's cosine of a shell, from its first three nodes: 1 level, 0 upright. */
function shellCos(nodes: readonly number[]): number {
  const p = nodes.slice(0, 3).map((n) => modelStore.nodes.get(n));
  if (p.length < 3 || p.some((x) => !x)) return 1;
  const [a, b, c] = p as Array<{ x: number; y: number; z?: number }>;
  const u = [b!.x - a!.x, b!.y - a!.y, (b!.z ?? 0) - (a!.z ?? 0)], v = [c!.x - a!.x, c!.y - a!.y, (c!.z ?? 0) - (a!.z ?? 0)];
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const L = Math.hypot(n[0]!, n[1]!, n[2]!);
  return L > 0 ? Math.abs(n[2]!) / L : 1;
}

/**
 * A stair's live load, kN/m² of plan: as it was stated (as plates, or as loads), or, in a project
 * from before it was written down, as its plates carry it on the live case (the plates' own loads
 * or their plate's definitions, per m² of shell, back to the plan); 0 when they carry none. Never
 * a value from elsewhere: a stair that was given 7 is laid out again with 7.
 */
export function circulationLive(st: { circulation: StoredCirculation; quads: readonly number[]; groups?: readonly number[] }): number {
  const c = st.circulation;
  if (c.live !== undefined) return c.live;
  if (c.asLoads) return c.asLoads.live;
  const live = liveCaseId();
  if (live === null || live === undefined) return 0;
  const found: number[] = [];
  const mine = new Set(st.quads);
  for (const l of modelStore.loads) {
    if (l.type !== 'surface3d') continue;
    const d = l.data as { quadId: number; q: number; caseId?: number; on?: string };
    if (d.on || (d.caseId ?? 1) !== live || !mine.has(d.quadId)) continue;
    const q = modelStore.quads.get(d.quadId);
    if (q) found.push(d.q / Math.max(shellCos(q.nodes), 1e-6));
  }
  for (const gid of st.groups ?? []) for (const g of modelStore.model.groups.values()) {
    const def = g.kind === 'floorLoad' ? (g.data as unknown as FloorLoadDef | undefined) : undefined;
    if (!def || def.caseId !== live || def.target.by !== 'group' || def.target.groupId !== gid) continue;
    const owner = modelStore.model.groups.get(gid);
    const q0 = owner?.members.quads?.[0] !== undefined ? modelStore.quads.get(owner.members.quads[0]) : undefined;
    found.push(def.perPlanArea ? def.q : def.q / Math.max(q0 ? shellCos(q0.nodes) : 1, 1e-6));
  }
  return found.length ? Math.max(...found) : 0;
}

export interface CirculationPlaced { created: number; groupId?: number; quads: number; stairs: string[]; landing?: LandingRested }

/**
 * The stair with its foot and head carried on along the walking line to what bears them at their
 * level, a beam, a wall or a slab's edge (a hole's too), when that is `REACH_M` away at most: drawn
 * from the template, a stair often stops a few centimetres into the stairwell, touching nothing.
 * The same stair where both ends already meet something or nothing is in reach.
 */
export function reachEnds(spec: CirculationSpec): CirculationSpec {
  const n = spec.path.length;
  if (n < 2) return spec;
  const unit = (p: P2, q: P2): P2 => { const L = Math.hypot(p.x - q.x, p.y - q.y) || 1; return { x: (p.x - q.x) / L, y: (p.y - q.y) / L }; };
  const foot = reachFrom(spec.path[0]!, unit(spec.path[0]!, spec.path[1]!), spec.zFrom);
  const head = reachFrom(spec.path[n - 1]!, unit(spec.path[n - 1]!, spec.path[n - 2]!), spec.zTo);
  if (foot === 0 && head === 0) return spec;
  const path = spec.path.map((p) => ({ ...p }));
  const d0 = unit(spec.path[0]!, spec.path[1]!), d1 = unit(spec.path[n - 1]!, spec.path[n - 2]!);
  path[0] = { x: path[0]!.x + d0.x * foot, y: path[0]!.y + d0.y * foot };
  path[n - 1] = { x: path[n - 1]!.x + d1.x * head, y: path[n - 1]!.y + d1.y * head };
  return { ...spec, path };
}

/** How far from `at`, going `dir`, a line of level `z` that carries a stair is: 0 when `at` is on one or inside a slab, or none is in reach. */
function reachFrom(at: P2, dir: P2, z: number): number {
  const lines: Array<[P2, P2]> = [];
  const onZ = (id: number) => Math.abs(nodeZ(id) - z) < 1e-6;
  for (const e of modelStore.elements.values()) {
    if (!framesLevel(e) || !onZ(e.nodeI) || !onZ(e.nodeJ)) continue;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    lines.push([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
  }
  for (const w of wallsAtLevel(z)) lines.push([w.A, w.B]);
  for (const o of slabOutlines()) {
    if (Math.abs(o.z - z) > 1e-6) continue;
    if (insidePolygon(at, o.pts) && !(o.holes ?? []).some((h) => insidePolygon(at, h))) return 0;
    for (const loop of [o.pts, ...(o.holes ?? [])]) loop.forEach((p, i) => lines.push([p, loop[(i + 1) % loop.length]!]));
  }
  let best = Infinity;
  for (const [a, b] of lines) {
    const e = { x: b.x - a.x, y: b.y - a.y }, den = dir.x * e.y - dir.y * e.x;
    if (Math.abs(den) < 1e-9) continue;
    const w = { x: a.x - at.x, y: a.y - at.y };
    const t = (w.x * e.y - w.y * e.x) / den, u = (w.x * dir.y - w.y * dir.x) / den;
    if (u < -1e-6 || u > 1 + 1e-6 || t < -1e-6 || t > REACH_M) continue;
    best = Math.min(best, Math.max(0, t));
  }
  return Number.isFinite(best) ? best : 0;
}

/** `live`: the live load on its plates, kN/m² of plan, on the live case; none when absent. */
export function placeCirculation(drawn: CirculationSpec, drawnLayout: CirculationLayout, o: { materialId: number; waist: number; landing?: LandingRest; live?: number; joined?: boolean; uid?: string; designs?: FlightDesigns }): CirculationPlaced {
  const out: CirculationPlaced = { created: 0, quads: 0, stairs: [] };
  const spec = reachEnds(drawn);
  const layout = spec === drawn ? drawnLayout : layoutCirculation(spec);
  if (!layout.flights.length) return out;
  const dead = deadCaseId() ?? modelStore.model.loadCases[0]?.id ?? 1;
  const liveCase = liveCaseId();
  const live = o.live && o.live > 0 && liveCase !== null && liveCase !== undefined ? { q: o.live, caseId: liveCase } : null;
  const density = modelStore.materials.get(o.materialId)?.rho ?? 25;
  modelStore.batch(() => {
    const uid = o.uid ?? newUid();
    const quads: number[] = [];
    const flat = (corners: Array<{ x: number; y: number; z: number }>) => corners.map((c) => ({ x: c.x, y: c.y, z: c.z })) as [Vec3, Vec3, Vec3, Vec3];
    for (const f of layout.flights) {
      const steps = f.kind === 'stairs' && f.risers && f.riser && f.tread ? { riser: f.riser, tread: f.tread, steps: f.risers, waist: o.waist } : null;
      const stepLoad = steps ? stepWeightPerInclinedArea(steps, density) : 0;
      const divisions = Math.max(1, Math.round(f.length / 1));
      const made = buildFlightInto(flat(flightCorners3(f, spec.width)), { divisions, materialId: o.materialId, waist: o.waist, stepLoad, deadCase: dead });
      // A surface load is per m² of the inclined shell: the plan's load times the slope's cosine.
      if (live !== null) { const cos = f.length / Math.hypot(f.length, f.zB - f.zA); for (const q of made) modelStore.addSurfaceLoad3D(q, live.q * cos, live.caseId); }
      quads.push(...made);
      const k = layout.flights.indexOf(f);
      if (steps && made.length) out.stairs.push(designStairFromFlight(steps, spec.width, made, { live: o.live ?? 0, stair: uid, flight: k, landings: [layout.landings[k - 1]?.run ?? 0, layout.landings[k]?.run ?? 0], ...(o.designs?.[k] ? { reuse: o.designs[k] } : {}) }));
    }
    for (const l of layout.landings) for (const part of l.parts) {
      const corners = part.map((c) => ({ x: c.x, y: c.y, z: l.z }));
      const made = buildFlightInto(flat(corners), { divisions: 1, materialId: o.materialId, waist: o.waist, stepLoad: 0, deadCase: dead });
      if (live !== null) for (const q of made) modelStore.addSurfaceLoad3D(q, live.q, live.caseId);
      quads.push(...made);
    }
    if (!quads.length) return;
    // The plates' nodes that lie on a beam of their level cut it there, so the stair bears on it.
    const nodes = [...new Set(quads.flatMap((q) => modelStore.quads.get(q)?.nodes ?? []))];
    const zs = new Set(nodes.map((n) => modelStore.nodes.get(n)?.z ?? 0));
    for (const z of zs) {
      const at = nodes.filter((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - z) < 1e-6);
      const bars = [...modelStore.elements.values()].filter((e) => framesLevel(e) && [e.nodeI, e.nodeJ].every((n) => Math.abs(nodeZ(n) - z) < 1e-6)).map((e) => e.id);
      if (bars.length && at.length) splitAtNodes(bars, at);
    }
    const landing = o.landing ?? 'free';
    if (landing !== 'free') out.landing = restLandings(layout, spec.width, landing, nodes, modelStore.grid?.levels ?? [], o.materialId);
    const kind = layout.flights.some((f) => f.kind === 'stairs') ? 'stair' : 'ramp';
    out.groupId = declare(nextName(kind === 'stair' ? 'E' : 'R')(), { quads }, { kind, provenance: 'declared', circulation: { ...stored(spec), uid, ...(landing !== 'free' ? { landing } : {}), live: o.live ?? 0, ...(o.joined ? { joined: true } : {}) } } as never);
    out.created = 1;
    out.quads = quads.length;
  });
  return out;
}

/**
 * What an end of a stair put as loads rests on, and so where its reaction goes: a beam that runs
 * under it (`covered`, the share of its width beams take, 1 all of it), a strip of a slab, the
 * ground at the building's lowest level (the reaction goes into the soil, not into the structure),
 * or nothing: then the share of its reaction no beam takes is on nothing, and the model lacks it.
 */
export type CirculationEnd =
  | { on: 'beam'; covered: number }
  | { on: 'slab'; slab: string }
  | { on: 'ground'; covered: number }
  | { on: 'nothing'; covered: number; slab?: string };

/** Whether every end's reaction goes somewhere: on beams across its whole width, on a slab, or into the ground. */
export function endsCarried(ends: readonly CirculationEnd[]): boolean {
  return ends.every((e) => e.on === 'slab' || e.on === 'ground' || (e.on === 'beam' && e.covered >= 1 - COVER_TOL));
}

/** Share of an end's width under no beam taken as all of it under one, for the bars' rounding. */
const COVER_TOL = 1e-3;
/** How deep into the slab the strip that takes a stair's end goes, m: the slab carries the line load over it. */
const STRIP = 0.2;

export interface CirculationLoads { groupId?: number; foot: number; head: number; supported: [boolean, boolean]; loads: number; ends: [CirculationEnd, CirculationEnd] }

/** The stair's walk unrolled: each piece's plan length and weight per m² of plan, and its reactions per metre of width. */
function asLoadsReactions(layout: CirculationLayout, o: { materialId: number; waist: number; live: number }) {
  const rho = modelStore.materials.get(o.materialId)?.rho ?? 25;
  type Piece = { s0: number; s1: number; g: number };
  const pieces: Piece[] = [];
  let s = 0;
  layout.flights.forEach((f, i) => {
    const dz = Math.abs(f.zB - f.zA), cos = f.length > 1e-9 ? f.length / Math.hypot(f.length, dz) : 1;
    const g = rho * o.waist / cos + (f.kind === 'stairs' && f.riser ? rho * f.riser / 2 : 0);
    pieces.push({ s0: s, s1: s + f.length, g });
    s += f.length;
    const l = layout.landings[i];
    if (l) { pieces.push({ s0: s, s1: s + l.run, g: rho * o.waist }); s += l.run; }
  });
  const S = s;
  // Reactions per metre of width, at the foot and at the head, of a beam of span S.
  const react = (q: (p: Piece) => number) => {
    let W = 0, M = 0;
    for (const p of pieces) { const w = q(p) * (p.s1 - p.s0); W += w; M += w * (p.s0 + p.s1) / 2; }
    return S > 1e-9 ? { head: M / S, foot: W - M / S } : { head: 0, foot: 0 };
  };
  return { S, g: react((p) => p.g), q: react(() => o.live) };
}

/** An end of the walk: the edge across its width at its level, and the way out of the stair there (onto what it lands on). */
function walkEnds(spec: CirculationSpec, layout: CirculationLayout): Array<{ edge: { a: P2; b: P2 }; z: number; out: P2 }> {
  const first = layout.flights[0]!, last = layout.flights[layout.flights.length - 1]!;
  const unit = (p: P2, q: P2): P2 => { const L = Math.hypot(q.x - p.x, q.y - p.y) || 1; return { x: (q.x - p.x) / L, y: (q.y - p.y) / L }; };
  const edgeAt = (at: P2, toward: P2) => {
    const u = unit(at, toward);
    const v = { x: -u.y * spec.width / 2, y: u.x * spec.width / 2 };
    return { a: { x: at.x - v.x, y: at.y - v.y }, b: { x: at.x + v.x, y: at.y + v.y } };
  };
  return [
    { edge: edgeAt(first.a, first.b), z: first.zA, out: unit(first.b, first.a) },
    { edge: edgeAt(last.b, last.a), z: last.zB, out: unit(last.a, last.b) },
  ];
}

/** The level the building stands on: its lowest storey, else its lowest support. */
function groundZ(): number | null {
  const levels = sortedLevels(modelStore.grid);
  if (levels.length) return levels[0]!.z;
  const zs = [...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)?.z ?? 0);
  return zs.length ? Math.min(...zs) : null;
}

type EndPlan = { end: CirculationEnd; runs: Array<{ id: number; a: number; b: number }>; strip?: P2[] };

/** What one end rests on, as `asLoadsEnds` reads it, and the stretches of beam or the strip of slab that take it. */
function planEnd(e: { edge: { a: P2; b: P2 }; z: number; out: P2 }): EndPlan {
  const spans = beamSpansUnder(e.edge, e.z);
  const W = Math.hypot(e.edge.b.x - e.edge.a.x, e.edge.b.y - e.edge.a.y) || 1;
  const covered = Math.min(1, spans.reduce((t, r) => t + r.s1 - r.s0, 0) / W);
  const runs = spans.map(({ id, a, b }) => ({ id, a, b }));
  if (covered >= 1 - COVER_TOL) return { end: { on: 'beam', covered: 1 }, runs };
  const strip = [e.edge.a, e.edge.b, { x: e.edge.b.x + e.out.x * STRIP, y: e.edge.b.y + e.out.y * STRIP }, { x: e.edge.a.x + e.out.x * STRIP, y: e.edge.a.y + e.out.y * STRIP }];
  const inSlab = (p: P2, o: { pts: P2[]; holes?: P2[][] }) => insideOrOn(p, o.pts) && !(o.holes ?? []).some((h) => insidePolygon(p, h) && !onLoop(p, h));
  const under = slabOutlines().filter((o) => Math.abs(o.z - e.z) < 1e-6);
  const slab = under.find((o) => strip.every((p) => inSlab(p, o)) && inSlab({ x: (e.edge.a.x + e.edge.b.x) / 2 + e.out.x * STRIP / 2, y: (e.edge.a.y + e.edge.b.y) / 2 + e.out.y * STRIP / 2 }, o));
  if (slab) return { end: { on: 'slab', slab: slab.name ?? `#${slab.id}` }, runs: [], strip };
  const ground = groundZ();
  if (ground !== null && e.z <= ground + 1e-6) return { end: { on: 'ground', covered }, runs };
  const touched = under.find((o) => strip.some((p) => inSlab(p, o)));
  return { end: { on: 'nothing', covered, ...(touched ? { slab: touched.name ?? `#${touched.id}` } : {}) }, runs };
}

function onLoop(p: P2, loop: readonly P2[]): boolean {
  return loop.some((a, i) => {
    const b = loop[(i + 1) % loop.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)) : 0;
    return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) < 1e-3;
  });
}
const insideOrOn = (p: P2, loop: readonly P2[]) => insidePolygon(p, loop) || onLoop(p, loop);

/**
 * What the foot and the head of a stair would rest on put as loads, with the model as it is: read
 * before anything is taken out, so that a stair whose reaction would go nowhere stays as it was.
 */
export function asLoadsEnds(drawn: CirculationSpec, drawnLayout: CirculationLayout): [CirculationEnd, CirculationEnd] | null {
  const spec = reachEnds(drawn);
  const layout = spec === drawn ? drawnLayout : layoutCirculation(spec);
  if (!layout.flights.length) return null;
  const [foot, head] = walkEnds(spec, layout).map(planEnd) as [EndPlan, EndPlan];
  return [foot.end, head.end];
}

/**
 * The other way CYPECAD offers: the stair solved apart, as one slab simply supported along its
 * walking line from the foot to the head, and its reactions put on what carries it at each end as
 * line loads, dead and live, across its width: on the beams under that edge (each stretch on one
 * beam only, the nearest, so beams drawn over each other are not loaded twice), else on a strip of
 * the slab it lands on (as a wall carried as a load is), else, at the building's lowest level,
 * into the ground. An end on none of these has its reaction, or the share of it no beam takes, on
 * nothing: `ends` says so, and the review and the analysis's diagnostics with it. Its weight is the
 * waist's and the steps' per m² of plan; the live load is given per m² of plan. Declared one
 * physical stair with no plates, which keeps its loads to be removed with it.
 */
export function placeCirculationAsLoads(drawn: CirculationSpec, drawnLayout: CirculationLayout, o: { materialId: number; waist: number; live: number; uid?: string }): CirculationLoads {
  const out: CirculationLoads = { foot: 0, head: 0, supported: [false, false], loads: 0, ends: [{ on: 'nothing', covered: 0 }, { on: 'nothing', covered: 0 }] };
  // Its ends carried on to what bears them, as with plates: the span it is solved over is the one it has.
  const spec = reachEnds(drawn);
  const layout = spec === drawn ? drawnLayout : layoutCirculation(spec);
  if (!layout.flights.length) return out;
  const cases = modelStore.model.loadCases;
  const dead = deadCaseId() ?? cases[0]?.id;
  const live = liveCaseId() ?? dead;
  if (dead === undefined) return out;
  const r = asLoadsReactions(layout, o);
  if (r.S < 1e-6) return out;
  out.foot = r.g.foot + r.q.foot; out.head = r.g.head + r.q.head;
  const ends = walkEnds(spec, layout);
  const values = [{ g: r.g.foot, q: r.q.foot }, { g: r.g.head, q: r.q.head }];
  const loadIds: number[] = [], zones: number[] = [], defs: number[] = [];
  const strips: Array<{ end: 0 | 1; zone: number; defs: number[] }> = [];
  const uid = o.uid ?? newUid(), tag = `circulation:${uid}`;
  const W = spec.width;
  modelStore.batch(() => {
    const kind = layout.flights.some((f) => f.kind === 'stairs') ? 'stair' : 'ramp';
    const name = nextName(kind === 'stair' ? 'E' : 'R')();
    ends.forEach((e, k) => {
      const plan = planEnd(e);
      out.ends[k] = plan.end;
      const v = values[k]!;
      const byCase: Array<[number, number]> = [[dead, v.g], ...(live !== undefined && v.q > 1e-9 ? [[live, v.q] as [number, number]] : [])];
      if (plan.end.on === 'slab' && plan.strip) {
        const zone = createUseZone(plan.strip, e.z, `${name} · ${k ? 'head' : 'foot'}`);
        if (zone < 0) { out.ends[k] = { on: 'nothing', covered: 0, slab: plan.end.slab }; return; }
        const zg = modelStore.model.groups.get(zone);
        if (zg) modelStore.setGroupData(zone, { ...(zg.data ?? {}), internal: true });
        zones.push(zone);
        const mine = byCase.map(([caseId, w]) => addFloorLoadDef(`${name} · ${k ? 'head' : 'foot'}`, { caseId, q: w / STRIP, target: { by: 'zone', zoneId: zone }, distribution: 'slab' } as FloorLoadDef));
        defs.push(...mine);
        strips.push({ end: k as 0 | 1, zone, defs: mine });
        out.supported[k] = true;
        return;
      }
      // Each line load carries the stair's mark and its end: it survives the beam cut by a mesh, and is taken out with the stair.
      for (const run of plan.runs) for (const [caseId, w] of byCase) loadIds.push(modelStore.addDistributedLoad3D(run.id, 0, 0, -w, -w, run.a, run.b, caseId, { frame: 'global', generatedBy: endMark(tag, k as 0 | 1) }));
      out.supported[k] = plan.end.on === 'beam' || plan.end.on === 'ground';
    });
    out.groupId = declare(name, {}, {
      kind, provenance: 'declared', circulation: { ...stored(spec), uid, asLoads: {
        loads: loadIds, live: o.live, waist: o.waist, materialId: o.materialId, ends: out.ends, tag, cases: [dead, live ?? dead],
        expected: values.map((v) => [v.g * W, v.q * W]), ...(zones.length ? { zones, defs, strips } : {}),
      } },
    } as never);
  });
  out.loads = loadIds.length + defs.length;
  return out;
}

/**
 * The beams of level `z` under `edge`, each stretch of the edge given to one beam only: the nearest
 * to it, the lower id among beams as near (two beams drawn over each other take the load once). Each
 * with where along it (from its node I, m) and where along the edge (from `edge.a`, m) it is.
 */
export function beamSpansUnder(edge: { a: P2; b: P2 }, z: number): Array<{ id: number; a: number; b: number; s0: number; s1: number }> {
  const W = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
  if (W < 1e-6) return [];
  const u = { x: (edge.b.x - edge.a.x) / W, y: (edge.b.y - edge.a.y) / W };
  const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 };
  const found: Array<{ id: number; off: number; t0: number; k: number; len: number; ni: P2; d: P2; s0: number; s1: number }> = [];
  for (const e of modelStore.elements.values()) {
    const ni = modelStore.nodes.get(e.nodeI), nj = modelStore.nodes.get(e.nodeJ);
    if (!framesLevel(e) || !ni || !nj || Math.abs((ni.z ?? 0) - z) > 1e-6 || Math.abs((nj.z ?? 0) - z) > 1e-6) continue;
    const len = Math.hypot(nj.x - ni.x, nj.y - ni.y);
    if (len < 1e-6) continue;
    const d = { x: (nj.x - ni.x) / len, y: (nj.y - ni.y) / len };
    const k = d.x * u.x + d.y * u.y;
    if (Math.abs(k) < 0.94) continue;
    const off = Math.abs((mid.x - ni.x) * -d.y + (mid.y - ni.y) * d.x);
    if (off > 0.6) continue;
    // Along the beam a point of the edge at s is at t0 + k·s: the stretch of the edge over the beam.
    const t0 = (edge.a.x - ni.x) * d.x + (edge.a.y - ni.y) * d.y;
    const lo = Math.max(0, Math.min((0 - t0) / k, (len - t0) / k)), hi = Math.min(W, Math.max((0 - t0) / k, (len - t0) / k));
    if (hi - lo >= 1e-3) found.push({ id: e.id, off, t0, k, len, ni: { x: ni.x, y: ni.y }, d, s0: lo, s1: hi });
  }
  if (!found.length) return [];
  const nearest = Math.min(...found.map((f) => f.off));
  const near = found.filter((f) => f.off <= nearest + 0.05).sort((p, q) => p.off - q.off || p.id - q.id);
  const cuts = [...new Set(near.flatMap((f) => [f.s0, f.s1]))].sort((p, q) => p - q);
  const out: Array<{ id: number; a: number; b: number; s0: number; s1: number }> = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s0 = cuts[i]!, s1 = cuts[i + 1]!;
    if (s1 - s0 < 1e-6) continue;
    const by = near.find((f) => f.s0 <= s0 + 1e-9 && f.s1 >= s1 - 1e-9);
    if (!by) continue;
    const last = out[out.length - 1];
    if (last && last.id === by.id && Math.abs(last.s1 - s0) < 1e-9) { last.s1 = s1; continue; }
    out.push({ id: by.id, a: 0, b: 0, s0, s1 });
  }
  // Where along the beam: the edge's own ends projected on it, a beam's end as itself, so one beam under a whole edge is loaded exactly as it always was.
  const along = (f: (typeof found)[number], s: number): number => {
    const p = s <= 1e-12 ? edge.a : s >= W - 1e-12 ? edge.b : { x: edge.a.x + u.x * s, y: edge.a.y + u.y * s };
    const t = (p.x - f.ni.x) * f.d.x + (p.y - f.ni.y) * f.d.y;
    return Math.abs(t) < 1e-9 ? 0 : Math.abs(t - f.len) < 1e-9 ? f.len : Math.max(0, Math.min(f.len, t));
  };
  for (const r of out) {
    const f = found.find((x) => x.id === r.id)!;
    const ta = along(f, r.s0), tb = along(f, r.s1);
    r.a = Math.min(ta, tb); r.b = Math.max(ta, tb);
  }
  return out;
}

/** The beams of level `z` that run under `edge`, each with the stretch of it under the edge (from its node I, m); each stretch of the edge on one beam. */
export function beamRunsUnder(edge: { a: P2; b: P2 }, z: number): Array<{ id: number; a: number; b: number }> {
  return beamSpansUnder(edge, z).map(({ id, a, b }) => ({ id, a, b }));
}

/** The share of `edge`'s length that beams of level `z` run under, 0 to 1. */
export function beamCover(edge: { a: P2; b: P2 }, z: number): number {
  const W = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
  return W < 1e-6 ? 0 : Math.min(1, beamSpansUnder(edge, z).reduce((t, r) => t + r.s1 - r.s0, 0) / W);
}

/** Line loads `w` (kN/m, by case) along `edge` on the beams of level `z` that run under it, each stretch once; the ids, or none without a beam. */
export function loadOnBeam(edge: { a: P2; b: P2 }, z: number, byCase: Array<[number, number]>): number[] {
  const ids: number[] = [];
  for (const r of beamRunsUnder(edge, z)) for (const [caseId, w] of byCase) ids.push(modelStore.addDistributedLoad3D(r.id, 0, 0, -w, -w, r.a, r.b, caseId, { frame: 'global' }));
  return ids;
}

/** The nodes among `candidates` that nothing holds any more (a member, a shell, a support, a nodal load, a group's outline) taken out. */
export function dropUnusedNodes(candidates: Iterable<number>): void {
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) used.add(n);
  for (const s of modelStore.supports.values()) used.add(s.nodeId);
  for (const l of modelStore.loads) { const n = (l.data as { nodeId?: number }).nodeId; if (n !== undefined) used.add(n); }
  // A plate drawn but not yet meshed holds its outline's nodes as group members only.
  for (const other of modelStore.model.groups.values()) for (const n of other.members.nodes ?? []) used.add(n);
  for (const n of candidates) if (!used.has(n) && modelStore.nodes.has(n)) modelStore.removeNode(n);
}

/**
 * Delete a stair or ramp, every part of it PRO made a plate (`circulationParts`): its plates (and
 * the nodes only they used), or the loads, strips and definitions it was placed as, and the
 * definitions its plates' loads were lifted into; one undo step. The desk's stairs designed from
 * its flights are marked as of no stair in the model (`detachDesigns`), unless `keepDesigns`
 * (the stair laid out again, which takes them over).
 */
export function deleteCirculation(groupId: number, opts: { keepDesigns?: boolean } = {}): boolean {
  const g = modelStore.model.groups.get(groupId);
  if (!g || !isCirculation(g)) return false;
  const parts = circulationParts(groupId).map((id) => modelStore.model.groups.get(id)!).filter(Boolean);
  const uid = (g.data as { circulation?: StoredCirculation } | undefined)?.circulation?.uid;
  modelStore.batch(() => {
    const nodes = new Set<number>();
    for (const part of parts) {
      const d = part.data as { circulation?: StoredCirculation } | undefined;
      const a = d?.circulation?.asLoads;
      // Its loads by their mark, whatever ids cutting the beams gave them; an older stair's by the ids it kept.
      const marked = a?.tag ? `${a.tag}:` : null;
      const gone = new Set(a?.loads ?? []);
      for (const l of modelStore.loads) if (marked && (l.data as { generatedBy?: string }).generatedBy?.startsWith(marked)) gone.add(l.data.id);
      for (const id of gone) modelStore.removeLoad(id);
      for (const id of a?.defs ?? []) if (modelStore.model.groups.has(id)) removeFloorLoadDef(id);
      for (const id of a?.zones ?? []) if (modelStore.model.groups.has(id)) {
        // The strip's corners were made for it: they go with it unless something else holds them.
        for (const n of modelStore.model.groups.get(id)!.members.nodes ?? []) nodes.add(n);
        removeLoadZone(id);
      }
      for (const def of [...modelStore.model.groups.values()]) {
        const t = def.kind === 'floorLoad' ? (def.data as unknown as FloorLoadDef | undefined)?.target : undefined;
        if (t?.by === 'group' && t.groupId === part.id) removeFloorLoadDef(def.id);
      }
      for (const q of part.members.quads ?? []) for (const n of modelStore.quads.get(q)?.nodes ?? []) nodes.add(n);
      modelStore.removeGroup(part.id);
      for (const q of part.members.quads ?? []) if (modelStore.quads.has(q)) modelStore.removeQuad(q);
    }
    dropUnusedNodes(nodes);
    if (!opts.keepDesigns) detachDesigns(uid, parts.flatMap((p) => p.members.quads ?? []));
  });
  return true;
}
