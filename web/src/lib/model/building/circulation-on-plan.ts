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
import { designStairFromFlight } from '../../store/stair-link';
import { deadCaseId, liveCaseId } from '../../store/use-zones';
import { declare, nextName } from './declare';
import { flightCorners3, layoutCirculation, type CirculationLayout, type CirculationSpec } from './circulation';
import { framesLevel, type P2, nodeZ } from './draw-on-plan';
import { REACH_M, wallsAtLevel } from './plan-supports';
import { restLandings, type LandingRest, type LandingRested } from './landing-rest';
import { slabOutlines } from './slab-outlines';
import { insidePolygon } from './slab-panels';

/** What a stair or ramp keeps of how it was drawn, to be laid out again (`storedCirculations`). */
export type StoredCirculation = Pick<CirculationSpec, 'path' | 'kinds' | 'width' | 'zFrom' | 'zTo' | 'risers' | 'firstRiser' | 'lastRiser'> & Partial<Pick<CirculationSpec, 'riserTarget' | 'maxSlope' | 'landingRun'>> & {
  asLoads?: { loads: number[]; live: number; waist: number };
  /** What its landings rest on besides the flights (`landing-rest.ts`); absent, nothing. */
  landing?: LandingRest;
  /** Its live load as plates, kN/m² of plan. */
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

/** The model's stairs and ramps, each laid out again from what it keeps. */
export function storedCirculations(): Array<{ id: number; kind: 'stair' | 'ramp'; quads: number[]; circulation: StoredCirculation; layout: CirculationLayout }> {
  const out: ReturnType<typeof storedCirculations> = [];
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { kind?: string; circulation?: StoredCirculation } | undefined;
    if ((d?.kind !== 'stair' && d?.kind !== 'ramp') || !d.circulation) continue;
    const c = d.circulation;
    out.push({ id: g.id, kind: d.kind, quads: g.members.quads ?? [], circulation: c, layout: layoutCirculation({ riserTarget: 0.175, maxSlope: 0.08, ...c, kinds: c.kinds ?? [] }) });
  }
  return out;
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
export function placeCirculation(drawn: CirculationSpec, drawnLayout: CirculationLayout, o: { materialId: number; waist: number; landing?: LandingRest; live?: number; joined?: boolean }): CirculationPlaced {
  const out: CirculationPlaced = { created: 0, quads: 0, stairs: [] };
  const spec = reachEnds(drawn);
  const layout = spec === drawn ? drawnLayout : layoutCirculation(spec);
  if (!layout.flights.length) return out;
  const dead = deadCaseId() ?? modelStore.model.loadCases[0]?.id ?? 1;
  const liveCase = liveCaseId();
  const live = o.live && o.live > 0 && liveCase !== null && liveCase !== undefined ? { q: o.live, caseId: liveCase } : null;
  const density = modelStore.materials.get(o.materialId)?.rho ?? 25;
  modelStore.batch(() => {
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
      if (steps && made.length) out.stairs.push(designStairFromFlight(steps, spec.width, made));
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
    out.groupId = declare(nextName(kind === 'stair' ? 'E' : 'R')(), { quads }, { kind, provenance: 'declared', circulation: { ...stored(spec), ...(landing !== 'free' ? { landing } : {}), ...(live ? { live: live.q } : {}), ...(o.joined ? { joined: true } : {}) } } as never);
    out.created = 1;
    out.quads = quads.length;
  });
  return out;
}

export interface CirculationLoads { groupId?: number; foot: number; head: number; supported: [boolean, boolean]; loads: number }

/**
 * The other way CYPECAD offers: the stair solved apart, as one slab simply supported along its
 * walking line from the foot to the head, and its reactions put on what carries it there as line
 * loads, dead and live, across its width: on the beam along that edge, or else on the slab. Its
 * weight is the waist's and the steps' per m² of plan; the live load is given per m² of plan.
 * Declared one physical stair with no plates, which keeps its loads to be removed with it.
 */
export function placeCirculationAsLoads(spec: CirculationSpec, layout: CirculationLayout, o: { materialId: number; waist: number; live: number }): CirculationLoads {
  const out: CirculationLoads = { foot: 0, head: 0, supported: [false, false], loads: 0 };
  if (!layout.flights.length) return out;
  const cases = modelStore.model.loadCases;
  const dead = deadCaseId() ?? cases[0]?.id;
  const live = liveCaseId() ?? dead;
  if (dead === undefined) return out;
  const rho = modelStore.materials.get(o.materialId)?.rho ?? 25;
  // The pieces unrolled along the walking line: each one's plan length, weight per m² and where it lies.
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
  if (S < 1e-6) return out;
  // Reactions per metre of width, at the foot and at the head, of a beam of span S.
  const react = (q: (p: Piece) => number) => {
    let W = 0, M = 0;
    for (const p of pieces) { const w = q(p) * (p.s1 - p.s0); W += w; M += w * (p.s0 + p.s1) / 2; }
    return { head: M / S, foot: W - M / S };
  };
  const gR = react((p) => p.g), qR = react(() => o.live);
  out.foot = gR.foot + qR.foot; out.head = gR.head + qR.head;
  const first = layout.flights[0]!, last = layout.flights[layout.flights.length - 1]!;
  const edgeAt = (at: P2, toward: P2) => {
    const L = Math.hypot(toward.x - at.x, toward.y - at.y) || 1;
    const v = { x: -(toward.y - at.y) / L * spec.width / 2, y: (toward.x - at.x) / L * spec.width / 2 };
    return { a: { x: at.x - v.x, y: at.y - v.y }, b: { x: at.x + v.x, y: at.y + v.y } };
  };
  const ends = [
    { edge: edgeAt(first.a, first.b), z: first.zA, g: gR.foot, q: qR.foot },
    { edge: edgeAt(last.b, last.a), z: last.zB, g: gR.head, q: qR.head },
  ];
  const loadIds: number[] = [];
  modelStore.batch(() => {
    ends.forEach((e, k) => {
      const placed = loadOnBeam(e.edge, e.z, [[dead, e.g], ...(live !== undefined && e.q > 1e-9 ? [[live, e.q] as [number, number]] : [])]);
      if (placed.length) { out.supported[k] = true; loadIds.push(...placed); }
    });
    const kind = layout.flights.some((f) => f.kind === 'stairs') ? 'stair' : 'ramp';
    out.groupId = declare(nextName(kind === 'stair' ? 'E' : 'R')(), {}, {
      kind, provenance: 'declared', circulation: { ...stored(spec), asLoads: { loads: loadIds, live: o.live, waist: o.waist } },
    } as never);
  });
  out.loads = loadIds.length;
  return out;
}

/** The beams of level `z` that run under `edge`, each with the stretch of it under the edge (from its node I, m). */
export function beamRunsUnder(edge: { a: P2; b: P2 }, z: number): Array<{ id: number; a: number; b: number }> {
  const L = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
  if (L < 1e-6) return [];
  const u = { x: (edge.b.x - edge.a.x) / L, y: (edge.b.y - edge.a.y) / L };
  const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 };
  const found: Array<{ id: number; a: number; b: number; off: number }> = [];
  for (const e of modelStore.elements.values()) {
    const ni = modelStore.nodes.get(e.nodeI), nj = modelStore.nodes.get(e.nodeJ);
    if (!framesLevel(e) || !ni || !nj || Math.abs((ni.z ?? 0) - z) > 1e-6 || Math.abs((nj.z ?? 0) - z) > 1e-6) continue;
    const len = Math.hypot(nj.x - ni.x, nj.y - ni.y);
    if (len < 1e-6) continue;
    const d = { x: (nj.x - ni.x) / len, y: (nj.y - ni.y) / len };
    if (Math.abs(d.x * u.x + d.y * u.y) < 0.94) continue;
    const off = Math.abs((mid.x - ni.x) * -d.y + (mid.y - ni.y) * d.x);
    if (off > 0.6) continue;
    const t = (p: P2) => (p.x - ni.x) * d.x + (p.y - ni.y) * d.y;
    const [t0, t1] = [t(edge.a), t(edge.b)].sort((p, q) => p - q) as [number, number];
    const a = Math.max(0, t0), b = Math.min(len, t1);
    if (b - a >= 1e-3) found.push({ id: e.id, a, b, off });
  }
  const nearest = Math.min(...found.map((f) => f.off));
  return found.filter((f) => f.off <= nearest + 0.05).map(({ id, a, b }) => ({ id, a, b }));
}

/** Line loads `w` (kN/m, by case) along `edge` on the beam of level `z` that runs under it; the ids, or none without a beam. */
export function loadOnBeam(edge: { a: P2; b: P2 }, z: number, byCase: Array<[number, number]>): number[] {
  const ids: number[] = [];
  for (const r of beamRunsUnder(edge, z)) for (const [caseId, w] of byCase) ids.push(modelStore.addDistributedLoad3D(r.id, 0, 0, -w, -w, r.a, r.b, caseId, { frame: 'global' }));
  return ids;
}

/** Delete a stair or ramp: its plates (and the nodes only they used), or the loads it was placed as; one undo step. */
export function deleteCirculation(groupId: number): boolean {
  const g = modelStore.model.groups.get(groupId);
  const d = g?.data as { circulation?: { asLoads?: { loads: number[] } } } | undefined;
  if (!g || !isCirculation(g)) return false;
  modelStore.batch(() => {
    for (const id of d?.circulation?.asLoads?.loads ?? []) modelStore.removeLoad(id);
    const nodes = new Set((g.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)?.nodes ?? []));
    modelStore.removeGroup(groupId);
    for (const q of g.members.quads ?? []) if (modelStore.quads.has(q)) modelStore.removeQuad(q);
    const used = new Set<number>();
    for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
    for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
    for (const p of modelStore.plates.values()) for (const n of p.nodes) used.add(n);
    for (const s of modelStore.supports.values()) used.add(s.nodeId);
    // A plate drawn but not yet meshed holds its outline's nodes as group members only.
    for (const other of modelStore.model.groups.values()) for (const n of other.members.nodes ?? []) used.add(n);
    for (const n of nodes) if (!used.has(n) && modelStore.nodes.has(n)) modelStore.removeNode(n);
  });
  return true;
}
