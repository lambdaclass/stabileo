/**
 * The loads of a generated shed, where the generator knows what carries them: the roof sheeting
 * spans between purlins, the long walls between the frames' columns, and the gable walls on posts
 * from the ground to the end trusses. The general generator (`load-plan.ts`) reads a bare frame
 * and loads every roof member with one width, purlins and top chords alike.
 *
 * Built as a `LoadPlan`, so it is applied, marked and combined as the load generator's own.
 * Pure: no store.
 */
import {
  CP_SIDE_WALL, CP_WINDWARD_WALL, G_RIGID, cpLeewardWall, flatRoofCp, internalPressureCoefficient, roofCp, velocityPressure,
  type WindProject,
} from '../codes/cirsoc102/wind';
import { SIMULTANEITY_F1, designSpectrum, isBlocked } from '../codes/cirsoc103/spectrum';
import { designPeriod, designSeismicCoefficient } from '../codes/cirsoc103/static-method';
import { findBehaviour } from '../codes/cirsoc103/behaviour';
import { fromProject } from '../codes/regulation';
import { msg, round, type EngineMessage } from '../codes/message';
import type { CombinationInputs } from '../codes/cirsoc101/combinations';
import { withOrigin } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import type { LoadPlan, PlannedCase, PlannedDistributed, PlannedNodal } from '../engine/loads/load-plan';
import type { Site } from './site';
import { craneImpact, horizontalForces, cranePatterns, craneSelfWeightKn, craneStations, leastWheelLoadKn, DEFAULT_WHEEL_BASE_M, type CraneInput, type CranePlan, type Runway } from './crane-loads';

export interface ShedLoadModel {
  nodes: ReadonlyMap<number, { id: number; x: number; y: number; z?: number }>;
  elements: ReadonlyMap<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>;
  sections: ReadonlyMap<number, { id: number; a: number }>;
  materials: ReadonlyMap<number, { id: number; rho: number }>;
}

export interface ShedLoadInput {
  model: ShedLoadModel;
  /** The generator's role of each member. */
  roleOf: (elementId: number) => string | undefined;
  /** Ground to the column heads, m: what stands below it carries the walls. */
  clearHeight: number;
  /** Superimposed roof dead load, kN/m² of roof; roof live load Lr, kN/m² of plan. */
  dead: number;
  live: number;
  site?: Site;
  basis: CombinationCode;
  /** The overhead crane, when the shed has one and its wheel load is known. */
  crane?: CraneInput;
  /** The spans (1-based) with a crane each; all spans when absent. */
  craneSpans?: readonly number[];
  /** The spans' width and the rail's height, m: which span each runway line serves, and where the crane's horizontal forces act. */
  craneLayout?: { spanM: number; railHeightM: number };
}

/** Tabla 5.1 rows a light steel shed stands on: frames across, concentric braces along. */
export const SHED_SYSTEMS = { across: 'steel_moment_ordinary', along: 'steel_braced_concentric_ordinary' } as const;

const TOL = 1e-3;
const Z = (n: { z?: number }) => n.z ?? 0;

type Station = { x: number; z: number };
type Segment = { a: Station; b: Station; length: number; nx: number; nz: number; mid: number };

/** Each station's share of the roof: half of each segment beside it, in slope and in plan. */
function shares(stations: Station[]) {
  const segs: Segment[] = stations.slice(1).map((b, k) => {
    const a = stations[k]!, dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    return { a, b, length, nx: -dz / length, nz: dx / length, mid: (a.x + b.x) / 2 };
  });
  return { segs, around: (k: number) => [segs[k - 1], segs[k]].filter((s): s is Segment => !!s) };
}

/** Half the distance to each neighbour, along a sorted list. */
function halfSpans(xs: number[]): number[] {
  return xs.map((x, k) => ((k > 0 ? x - xs[k - 1]! : 0) + (k < xs.length - 1 ? xs[k + 1]! - x : 0)) / 2);
}

export function shedGeometry(m: ShedLoadModel, roleOf: ShedLoadInput['roleOf'], clearHeight: number) {
  const purlins = [...m.elements.values()].filter((e) => roleOf(e.id) === 'purlin');
  const nodes = [...m.nodes.values()];
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  const stationOf = new Map<string, Station>();
  const frameYs = new Set<number>();
  for (const e of purlins) {
    for (const id of [e.nodeI, e.nodeJ]) {
      const n = m.nodes.get(id)!;
      stationOf.set(n.x.toFixed(3), { x: n.x, z: Z(n) });
      frameYs.add(+n.y.toFixed(3));
    }
  }
  const stations = [...stationOf.values()].sort((a, b) => a.x - b.x);
  const frames = [...frameYs].sort((a, b) => a - b);
  const vertical = (e: { nodeI: number; nodeJ: number }) => {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const l = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    return l > 0 && Math.abs(Z(b) - Z(a)) / l > 0.99;
  };
  const top = (e: { nodeI: number; nodeJ: number }) => Math.max(Z(m.nodes.get(e.nodeI)!), Z(m.nodes.get(e.nodeJ)!));
  const columns = [...m.elements.values()].filter((e) => roleOf(e.id) !== 'bracing' && roleOf(e.id) !== undefined && vertical(e) && top(e) <= clearHeight + TOL);
  const eave = clearHeight;
  const edgeZ = stations.length ? Math.min(stations[0]!.z, stations.at(-1)!.z) : eave;
  const ridgeZ = stations.length ? Math.max(...stations.map((s) => s.z)) : eave;
  const { segs } = shares(stations);
  const slopeDeg = Math.max(0, ...segs.map((s) => (Math.atan2(Math.abs(s.b.z - s.a.z), Math.abs(s.b.x - s.a.x)) * 180) / Math.PI));
  // Each long wall rises to its own roof edge: a single slope has a low and a high one.
  const faceTop = { min: stations[0]?.z ?? eave, max: stations.at(-1)?.z ?? eave };
  // The roof's mean height over its plan, Fig. 2.4-1's h above 10°: (eave + ridge)/2 on two slopes.
  const run = segs.reduce((sum, s) => sum + Math.abs(s.b.x - s.a.x), 0);
  const meanRoofZ = run > 0 ? segs.reduce((sum, s) => sum + Math.abs(s.b.x - s.a.x) * (s.a.z + s.b.z) / 2, 0) / run : edgeZ;
  return { purlins, stations, frames, box, columns, eave, edgeZ, ridgeZ, slopeDeg, faceTop, meanRoofZ };
}

type Geometry = ReturnType<typeof shedGeometry>;

type Axis = 'x' | 'y';
type Sense = 1 | -1;
const dirText = (axis: Axis, s: Sense) => `${s > 0 ? '+' : '−'}${axis.toUpperCase()}`;

interface CaseLoads { distributed: Omit<PlannedDistributed, 'caseType' | 'caseIndex'>[]; nodal: Omit<PlannedNodal, 'caseType' | 'caseIndex'>[] }

/**
 * One wind direction with one sign of the internal pressure (Fig. 2.4-8 case 1): walls on the
 * columns of the long walls and on the end trusses' panel points through the gable posts, the
 * roof on the purlins, normal to each slope. Pressures in kPa, positive toward the surface.
 */
function windCase(m: ShedLoadModel, g: Geometry, site: Site, axis: Axis, s: Sense, gcpiSign: 1 | -1, h: number): CaseLoads & { horizontal: number } {
  const across = axis === 'x' ? g.box.maxY - g.box.minY : g.box.maxX - g.box.minX;
  const along = axis === 'x' ? g.box.maxX - g.box.minX : g.box.maxY - g.box.minY;
  const project: WindProject = {
    basicSpeed: site.windSpeed, exposure: site.exposure, siteAltitudeM: site.altitudeM, kzt: 1, kztSurveyed: false,
    structureKind: 'building', enclosure: site.enclosure, meanRoofHeight: h, L: along, B: across,
    roofSlopeDeg: axis === 'x' ? g.slopeDeg : 0, rigid: true,
  };
  const qh = velocityPressure(h, project) / 1000;
  const qi = gcpiSign * internalPressureCoefficient(site.enclosure) * qh;
  const qz = (z: number) => velocityPressure(Math.max(z, 0), project) / 1000;
  const windward = (z: number) => qz(z) * G_RIGID * CP_WINDWARD_WALL - qi;
  const leeward = qh * G_RIGID * cpLeewardWall(along / Math.max(across, 1e-9)) - qi;
  const side = qh * G_RIGID * CP_SIDE_WALL - qi;
  const hOverL = h / Math.max(along, 1e-9);
  const out: CaseLoads = { distributed: [], nodal: [] };
  const push = (d: CaseLoads['distributed'][number]) => { out.distributed.push(d); };

  // Walls carried by the columns of a long wall: x = minX or maxX, each frame's share of the bay.
  const bays = halfSpans(g.frames);
  const bayOf = (y: number) => bays[g.frames.findIndex((f) => Math.abs(f - y) < 0.01 + TOL)] ?? 0;
  const longWall = (face: 'min' | 'max', p: (z: number) => number, dir: 1 | -1) => {
    const x0 = face === 'min' ? g.box.minX : g.box.maxX;
    for (const e of g.columns) {
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      if (Math.abs(a.x - x0) > TOL || Math.abs(b.x - x0) > TOL) continue;
      const w = bayOf(a.y);
      const qa = p(Z(a)) * w * dir, qb = p(Z(b)) * w * dir;
      push({ elementId: e.id, q: 0, qJ: 0, frame: 'global', qX: qa, qXJ: qb });
    }
    // The band of wall from the column heads to the roof's edge, on the edge purlin's frame node.
    const top = g.faceTop[face];
    const band = top - g.eave;
    if (band > TOL) {
      for (const f of g.frames) {
        const node = nodeAt(m, x0, f, top);
        if (node === undefined) continue;
        const fx = p((g.eave + top) / 2) * bayOf(f) * band * dir;
        out.nodal.push({ nodeId: node, fx, fy: 0, fz: 0 });
      }
    }
  };
  // A gable wall on posts from the ground to the end truss: half of each post's load at its head.
  const widths = halfSpans(g.stations.map((st) => st.x));
  const gable = (face: 'min' | 'max', p: (z: number) => number, dir: 1 | -1) => {
    const y0 = face === 'min' ? g.box.minY : g.box.maxY;
    g.stations.forEach((st, k) => {
      const node = nodeAt(m, st.x, y0, st.z);
      if (node === undefined) return;
      const fy = (p(st.z) * widths[k]! * st.z) / 2 * dir;
      out.nodal.push({ nodeId: node, fx: 0, fy, fz: 0 });
    });
  };
  if (axis === 'x') {
    longWall(s > 0 ? 'min' : 'max', windward, s);
    longWall(s > 0 ? 'max' : 'min', () => leeward, (-s) as 1 | -1);
    gable('min', () => side, 1);
    gable('max', () => side, -1);
  } else {
    gable(s > 0 ? 'min' : 'max', windward, s);
    gable(s > 0 ? 'max' : 'min', () => leeward, (-s) as 1 | -1);
    longWall('min', () => side, 1);
    longWall('max', () => side, -1);
  }

  // The roof, on the purlins. Across the ridge a slope facing the wind is windward (Fig. 2.4-1);
  // below 10°, and along the ridge on any roof, the coefficient is read by the distance from the
  // windward edge. Of each cell's two values, the suction goes with the internal pressure and the
  // other with the internal suction, the two that load the purlins most.
  const choose = (cps: readonly number[]) => (gcpiSign > 0 ? Math.min(...cps) : Math.max(...cps));
  const gable10 = axis === 'x' && g.slopeDeg >= 10 ? roofCp(hOverL, g.slopeDeg) : null;
  const { around } = shares(g.stations);
  const stationIndex = new Map(g.stations.map((st, k) => [st.x.toFixed(3), k]));
  const edge = axis === 'x' ? (s > 0 ? g.box.minX : g.box.maxX) : (s > 0 ? g.box.minY : g.box.maxY);
  const pressure = (cp: number) => qh * G_RIGID * cp - qi;
  for (const e of g.purlins) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const k = stationIndex.get(a.x.toFixed(3));
    if (k === undefined) continue;
    const segs = around(k);
    const lineLoad = (cpOf: (seg: Segment) => number) => segs.reduce((f, seg) => {
      const p = pressure(cpOf(seg));
      return { x: f.x - p * (seg.length / 2) * seg.nx, z: f.z - p * (seg.length / 2) * seg.nz };
    }, { x: 0, z: 0 });
    if (axis === 'x') {
      const f = lineLoad((seg) => {
        if (gable10 && Math.abs(seg.nx) > 1e-6) return choose(s * seg.nx < 0 ? gable10.windward : gable10.leeward);
        return choose(flatRoofCp(hOverL, Math.abs(seg.mid - edge), h).cp);
      });
      push({ elementId: e.id, q: f.z, qJ: f.z, frame: 'global', qX: f.x, qXJ: f.x });
      continue;
    }
    // Along the ridge the coefficient changes along the purlin: a stretch per band of distance.
    const y0 = a.y, len = Math.abs(b.y - a.y), dirY = Math.sign(b.y - a.y) || 1;
    const dist = (t: number) => Math.abs(y0 + dirY * t - edge);
    // Where the bands of Fig. 2.4-1 (h/2, h, 2h from the windward edge) cross this purlin, from node I.
    const inside = [h / 2, h, 2 * h].map((d) => ((s > 0 ? edge + d : edge - d) - y0) * dirY).filter((t) => t > TOL && t < len - TOL);
    const cuts = [0, ...inside, len].sort((p, q) => p - q).filter((t, j, all) => j === 0 || t - all[j - 1]! > TOL);
    for (let j = 1; j < cuts.length; j++) {
      const lo = cuts[j - 1]!, hi = cuts[j]!;
      const f = lineLoad(() => choose(flatRoofCp(hOverL, dist((lo + hi) / 2), h).cp));
      out.distributed.push({ elementId: e.id, q: f.z, qJ: f.z, a: lo, b: hi, frame: 'global', qX: f.x, qXJ: f.x });
    }
  }
  return { ...out, horizontal: totalAlong(m, out, axis) };
}

/** The resultant of a case along an axis, kN. */
export function totalAlong(m: ShedLoadModel, c: CaseLoads, axis: Axis): number {
  let total = 0;
  for (const n of c.nodal) total += axis === 'x' ? n.fx : n.fy;
  for (const d of c.distributed) {
    const e = m.elements.get(d.elementId)!;
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const length = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    const [qi, qj] = axis === 'x' ? [d.qX ?? 0, d.qXJ ?? d.qX ?? 0] : [d.qY ?? 0, d.qYJ ?? d.qY ?? 0];
    total += ((qi + qj) / 2) * ((d.b ?? length) - (d.a ?? 0));
  }
  return total;
}

/**
 * Whether the structure is its own mirror image across the middle plane normal to an axis: then
 * the wind from the other side loads each member as this one loads its mirror, which is in the
 * same group, and adds nothing to design for.
 */
export function symmetric(m: ShedLoadModel, axis: Axis): boolean {
  const nodes = [...m.nodes.values()];
  const values = nodes.map((n) => n[axis]);
  const sum = Math.min(...values) + Math.max(...values);
  const key = (x: number, y: number, z: number) => `${x.toFixed(3)}:${y.toFixed(3)}:${z.toFixed(3)}`;
  const at = new Map(nodes.map((n) => [key(n.x, n.y, Z(n)), n.id]));
  const image = new Map<number, number>();
  for (const n of nodes) {
    const id = at.get(axis === 'x' ? key(sum - n.x, n.y, Z(n)) : key(n.x, sum - n.y, Z(n)));
    if (id === undefined) return false;
    image.set(n.id, id);
  }
  const pair = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
  const members = new Map([...m.elements.values()].map((e) => [pair(e.nodeI, e.nodeJ), e.sectionId]));
  for (const e of m.elements.values()) {
    if (members.get(pair(image.get(e.nodeI)!, image.get(e.nodeJ)!)) !== e.sectionId) return false;
  }
  return true;
}

/** A node at a point, within a millimetre. */
function nodeAt(m: ShedLoadModel, x: number, y: number, z: number): number | undefined {
  for (const n of m.nodes.values()) if (Math.abs(n.x - x) < TOL && Math.abs(n.y - y) < TOL && Math.abs(Z(n) - z) < TOL) return n.id;
  return undefined;
}

/** The members' own weight, kN, half at each end node. */
function selfWeightAtNodes(m: ShedLoadModel): Map<number, number> {
  const out = new Map<number, number>();
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const w = (m.sections.get(e.sectionId)?.a ?? 0) * (m.materials.get(e.materialId)?.rho ?? 0) * Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    out.set(a.id, (out.get(a.id) ?? 0) + w / 2);
    out.set(b.id, (out.get(b.id) ?? 0) + w / 2);
  }
  return out;
}

/**
 * The plan: roof dead load (by slope) and roof live load Lr (by plan) on the purlins; with a site,
 * the wind of CIRSOC 102-2025 in four directions with both internal pressures, its §2.1.5 minimum
 * where it governs, and the INPRES-CIRSOC 103 static earthquake along both axes outside zone 0; and
 * the basis code's strength combinations of all of them.
 */
export function shedLoadPlan(input: ShedLoadInput): LoadPlan {
  const { model: m, site } = input;
  const g = shedGeometry(m, input.roleOf, input.clearHeight);
  const cases: PlannedCase[] = [];
  const distributed: PlannedDistributed[] = [];
  const nodal: PlannedNodal[] = [];
  const derivation: EngineMessage[] = [];
  const assumptions: EngineMessage[] = [];
  const unsupportedKeys: EngineMessage[] = [];
  const addCase = (c: Omit<PlannedCase, 'existingId' | 'own' | 'category'>, loads: CaseLoads) => {
    const caseIndex = cases.length;
    cases.push({ ...c, existingId: null, own: true, category: input.basis.categoryOf(c.type) });
    for (const d of loads.distributed) distributed.push({ ...d, caseType: c.type, caseIndex });
    for (const n of loads.nodal) nodal.push({ ...n, caseType: c.type, caseIndex });
  };

  const { around } = shares(g.stations);
  const stationIndex = new Map(g.stations.map((st, k) => [st.x.toFixed(3), k]));
  const slopeWidth = (k: number) => around(k).reduce((w, s) => w + s.length / 2, 0);
  const planWidth = (k: number) => around(k).reduce((w, s) => w + Math.abs(s.b.x - s.a.x) / 2, 0);
  const gravity = (per: (k: number) => number) => ({
    distributed: g.purlins.flatMap((e) => {
      const k = stationIndex.get(m.nodes.get(e.nodeI)!.x.toFixed(3));
      const q = k === undefined ? 0 : per(k);
      return q > 0 ? [{ elementId: e.id, q: -q, qJ: -q, frame: 'global' as const }] : [];
    }),
    nodal: [],
  });
  addCase({ type: 'D', nameKey: 'autoLoad.deadCase' }, gravity((k) => input.dead * slopeWidth(k)));
  if (input.live > 0) addCase({ type: 'Lr', nameKey: 'autoLoad.roofLiveCase' }, gravity((k) => input.live * planWidth(k)));

  const crane = input.crane ? planCranes(m, input) : null;

  let windQh: LoadPlan['factors']['windQh'];
  let seismicWeight: LoadPlan['factors']['seismicWeight'];
  let baseShear: LoadPlan['factors']['baseShear'];
  let seismic: LoadPlan['seismic'];

  if (site) {
    // Below 10° h is the eave's height (Fig. 2.4-1), the mean of the two on a single slope.
    const h = g.slopeDeg < 10 ? (g.faceTop.min + g.faceTop.max) / 2 : g.meanRoofZ;
    const project: WindProject = {
      basicSpeed: site.windSpeed, exposure: site.exposure, siteAltitudeM: site.altitudeM, kzt: 1, kztSurveyed: false,
      structureKind: 'building', enclosure: site.enclosure, meanRoofHeight: h, L: 1, B: 1, roofSlopeDeg: 0, rigid: true,
    };
    const qh = velocityPressure(h, project);
    windQh = fromProject(qh, 'N/m²');
    derivation.push(msg('ai.site.windDerivation', { v: site.windSpeed, exposure: site.exposure, h: round(h, 2), qh: round(qh / 1000, 3) }));
    assumptions.push(msg('ai.site.windRigid'), msg('ai.site.windCase1'), msg('loads.cirsoc102.assumed.kzt'));
    // With cranes, a mirrored wind stands for the other only where the crane patterns are their own mirror image too.
    const mirrored = { x: symmetric(m, 'x') && (!crane || crane.closed.x), y: symmetric(m, 'y') && (!crane || crane.closed.y) };
    if (mirrored.x || mirrored.y) assumptions.push(msg('ai.site.windSymmetry'));
    for (const axis of ['x', 'y'] as const) {
      for (const s of (mirrored[axis] ? [1] : [1, -1]) as Sense[]) {
        let horizontal = 0;
        for (const sign of [1, -1] as const) {
          const loads = windCase(m, g, site, axis, s, sign, h);
          if (sign > 0) horizontal = Math.abs(loads.horizontal);
          addCase({ type: 'W', nameKey: 'autoLoad.windCase1Gcpi', nameParams: { dir: dirText(axis, s), v: site.windSpeed, gcpi: sign > 0 ? '+' : '−' } }, loads);
        }
        // §2.1.5: 0,75 kPa on the walls and 0,40 kPa on the roof, projected normal to the wind, read
        // as the structure takes it (a gable wall's posts give half to the foundations, as above).
        const least = minimumCase(m, g, axis, s);
        const minimum = Math.abs(totalAlong(m, least, axis));
        if (minimum > horizontal) {
          addCase({ type: 'W', nameKey: 'autoLoad.windMinimumCase', nameParams: { dir: dirText(axis, s), v: site.windSpeed } }, least);
          derivation.push(msg('ai.site.windMinimum', { dir: dirText(axis, s), minimum: round(minimum, 1), computed: round(horizontal, 1) }));
        }
      }
    }

    if (site.seismicZone === 0) {
      if (site.group === 'Ao') unsupportedKeys.push(msg('seismic.blocked.zone0'));
      else if (g.ridgeZ > 12) unsupportedKeys.push(msg('ai.site.zone0Tall'));
      else assumptions.push(msg('ai.site.zone0'));
    } else {
      const spectrum = designSpectrum({ zone: site.seismicZone, site: site.siteClass });
      if (isBlocked(spectrum)) {
        unsupportedKeys.push(spectrum.blocked);
      } else {
        const r = Math.min(findBehaviour(SHED_SYSTEMS.across)?.r ?? 3, findBehaviour(SHED_SYSTEMS.along)?.r ?? 3);
        const period = designPeriod({ heightM: g.ridgeZ, system: 'steelMomentFrame' }, spectrum.as);
        const c = designSeismicCoefficient({ spectrum, group: site.group, r, t: period.t });
        // The weight above the base: the members' own, half at each end, and the roof's dead load
        // at the purlins' ends. Cubiertas inaccesibles: no live load in it (Tabla 3.3).
        const weight = selfWeightAtNodes(m);
        // A crane's own weight is permanent (§3.1.1): bridge and trolley, half on each rail at the middle station; the hanging load is not.
        for (const at of crane?.mass ?? []) weight.set(at.nodeId, (weight.get(at.nodeId) ?? 0) + at.kn);
        for (const d of distributed.filter((x) => x.caseType === 'D')) {
          const e = m.elements.get(d.elementId)!;
          const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
          const w = -d.q * Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
          weight.set(a.id, (weight.get(a.id) ?? 0) + w / 2);
          weight.set(b.id, (weight.get(b.id) ?? 0) + w / 2);
        }
        const above = [...weight].filter(([id]) => Z(m.nodes.get(id)!) > TOL);
        const W = above.reduce((sum, [, w]) => sum + w, 0);
        for (const axis of ['x', 'y'] as const) {
          addCase({ type: 'E', nameKey: 'autoLoad.seismicCaseDir', nameParams: { dir: axis.toUpperCase() } }, {
            distributed: [],
            nodal: above.map(([nodeId, w]) => ({ nodeId, fx: axis === 'x' ? c.c * w : 0, fy: axis === 'y' ? c.c * w : 0, fz: 0 })),
          });
        }
        seismicWeight = fromProject(W, 'kN');
        baseShear = fromProject(c.c * W, 'kN');
        derivation.push(period.derivation, ...c.derivation, msg('loadPlan.derivation.seismic', { weight: round(W, 1), coefficient: round(c.c, 4), baseShear: round(c.c * W, 1) }));
        assumptions.push(msg('ai.site.seismicSystem', { r }), msg('ai.site.seismicMass'));
        if (crane?.mass.length) assumptions.push(msg(crane.selfWeight.estimated ? 'ai.crane.seismicMassEstimated' : 'ai.crane.seismicMass', { weight: round(crane.selfWeight.kn, 1), station: round(crane.middle, 2) }));
        seismic = { source: 'cirsoc103', stories: [], zone: spectrum.zone, spectralType: spectrum.type, ca: spectrum.ca, cv: spectrum.cv, t1: spectrum.t1, t2: spectrum.t2, t3: spectrum.t3, t: period.t, ta: period.ta, periodCapped: period.capped, r, gammaR: c.gammaR, c: c.c, floorApplied: c.floorApplied, f1: SIMULTANEITY_F1.exceptional };
      }
    }
  } else {
    assumptions.push(msg('ai.site.none'));
  }

  if (input.crane && crane) {
    const plan = crane.plan;
    const fromI = (r: Runway) => m.elements.get(r.elementId)!.nodeI === r.nodeAtY0;
    for (const p of plan.patterns) {
      const h = horizontalForces(input.crane);
      const config = p.cranes.map((c) => `${c.span}: ${c.heavy === 'low' ? 'x−' : 'x+'} ${h.lateral ? (c.lateral > 0 ? '+X' : '−X') : '0'} ${h.braking ? (c.along > 0 ? '+Y' : '−Y') : '0'}`).join(' · ');
      const nameParams: Record<string, string | number> = p.key === 'column'
        ? { y: round(p.at, 2), wheels: p.wheelsY.map((y) => round(y, 2)).join(', '), config }
        : { y0: round(p.at, 2), y1: round(p.at + crane.bay(p.at), 2), wheels: p.wheelsY.map((y) => round(y, 2)).join(', '), config };
      addCase({ type: 'L', nameKey: p.key === 'column' ? 'autoLoad.craneAtFrame' : 'autoLoad.craneForRunway', nameParams, alternatives: 'crane' }, {
        distributed: p.distributed.map((d) => {
          const r = crane.runways.find((x) => x.elementId === d.elementId)!;
          if (fromI(r) || d.a === undefined || d.b === undefined) return d;
          const L = r.y1 - r.y0;
          return { ...d, a: L - d.b, b: L - d.a };
        }),
        nodal: p.nodal,
      });
    }
    if (plan.refusal) assumptions.push(msg(plan.refusal.key, plan.refusal.params as never));
    else if (plan.coverage) {
      const least = leastWheelLoadKn(input.crane);
      const cov = plan.coverage;
      assumptions.push(
        msg('ai.crane.coverage', { cranes: cov.cranes.join(', '), states: cov.states, stations: cov.stations.map((y) => round(y, 2)).join(', '), column: cov.column, runway: cov.runway, total: cov.column + cov.runway }),
        input.crane.code === 'asce7' && input.crane.operation === 'hand' ? msg('ai.crane.loadsAsceHand') : input.crane.code === 'asce7' ? msg('ai.crane.loadsAsce', { impact: Math.round(100 * craneImpact(input.crane)), class: input.crane.operation === 'hand' ? '—' : input.crane.serviceClass ?? '—' }) : msg('ai.crane.loads'),
        msg(input.crane.leastWheelLoadKn !== undefined ? 'ai.crane.leastWheelGiven' : 'ai.crane.leastWheel', { least: round(least, 1) }),
        msg(input.crane.code === 'asce7' ? 'ai.crane.companionFullAsce' : 'ai.crane.companionFull'),
        msg('ai.crane.selfWeightInL', { weight: round(crane.selfWeight.kn, 1) }),
        msg('ai.crane.scope'),
      );
      if (input.crane.trolleyT === undefined) assumptions.push(msg('ai.crane.trolleyMissing', { capacity: input.crane.capacityT }));
      if (input.crane.wheelBaseM === undefined) assumptions.push(msg('ai.crane.wheelBaseAssumed', { base: DEFAULT_WHEEL_BASE_M }));
      if (plan.runwayReach) assumptions.push(msg('ai.crane.runwayReach', { percent: Math.round((100 * plan.runwayReach.reached) / plan.runwayReach.ideal) }));
    }
  }

  const has = (type: string) => cases.some((c) => c.type === type);
  const ci: CombinationInputs = {
    present: { L: has('L'), Lr: has('Lr'), S: false, R: false, W: has('W'), E: has('E'), F: false, H: false },
    // L here is the crane's alone (§4.9), which is no occupancy of Tabla 4.1: Exception 1 has no Lo to read, and L keeps 1,0.
    earthPressurePermanent: true,
    ...(has('E') ? { seismicCompanions: { f1: SIMULTANEITY_F1.exceptional } } : {}),
  };
  const strength = input.basis.strength(ci);
  // With the crane as the only L, the engine's «Lo unknown» reads as if an Lo could lower it: the crane's own reason instead.
  const craneOnly = cases.some((c) => c.alternatives === 'crane');
  const reason = (n: EngineMessage) => (craneOnly && n.key === 'loads.cirsoc101.exception1.unknownLo' ? msg('ai.crane.companionFull') : n);
  const combinations = strength.combinations.map((c) => withOrigin({ ...c, notes: c.notes.map(reason) }, input.basis));
  derivation.push(...strength.notes.map(reason), msg('loadPlan.derivation.combinationCount', { count: combinations.length }));

  return {
    outcome: 'READY',
    cases, distributed, nodal, surface: [], thermal: [], combinations,
    factors: {
      occupancy: fromProject(input.live, 'kN/m²'),
      liveReduced: fromProject(input.live, 'kN/m²'),
      deadTotal: fromProject(input.dead, 'kN/m²'),
      ...(windQh ? { windQh } : {}), ...(seismicWeight ? { seismicWeight } : {}), ...(baseShear ? { baseShear } : {}),
    },
    levels: [],
    ...(seismic ? { seismic, seismicGeneration: 'static' as const } : {}),
    generatedBy: input.basis.adapterId,
    assumptions, unsupportedKeys, refs: strength.refs, derivation, blockedKeys: [],
  };
}

/**
 * The crane's runways read off the model (each line's span from its x, as the building numbers them),
 * its patterns, whether they are their own mirror image across and along, and its own weight at the
 * middle station for the seismic mass.
 */
function planCranes(m: ShedLoadModel, input: ShedLoadInput) {
  const runways: Runway[] = [];
  const beams = [...m.elements.values()].filter((e) => input.roleOf(e.id) === 'craneBeam');
  const xs = [...new Set(beams.map((e) => m.nodes.get(e.nodeI)!.x.toFixed(3)))].sort((a, b) => +a - +b);
  for (const e of beams) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const [lo, hi] = a.y <= b.y ? [a, b] : [b, a];
    const layout = input.craneLayout;
    const k = xs.indexOf(a.x.toFixed(3));
    const span = layout ? Math.floor(a.x / layout.spanM + 1e-9) + 1 : Math.floor(k / 2) + 1;
    const side = layout ? (a.x - (span - 1) * layout.spanM < layout.spanM / 2 ? 'low' : 'high') : k % 2 === 0 ? 'low' : 'high';
    runways.push({ elementId: e.id, y0: lo.y, y1: hi.y, x: a.x, nodeAtY0: lo.id, nodeAtY1: hi.id, span, side, railAboveM: layout ? Math.max(layout.railHeightM - Z(a), 0) : 0 });
  }
  const frames = [...new Set(runways.flatMap((r) => [+r.y0.toFixed(3), +r.y1.toFixed(3)]))].sort((p, q) => p - q);
  const stations = craneStations(frames);
  const plan: CranePlan = cranePatterns(input.crane!, runways, stations, input.craneSpans);
  const cov = plan.coverage;
  const allSpans = input.craneLayout ? Math.round((Math.max(...[...m.nodes.values()].map((n) => n.x)) - Math.min(...[...m.nodes.values()].map((n) => n.x))) / input.craneLayout.spanM) : Math.max(0, ...runways.map((r) => r.span));
  const spansMirror = !cov || cov.cranes.every((s) => cov.cranes.includes(allSpans + 1 - s));
  const ends = frames.length ? frames[0]! + frames.at(-1)! : 0;
  const stationsMirror = !cov || cov.stations.every((y) => cov.stations.some((z) => Math.abs(ends - y - z) < TOL));
  const middle = frames[Math.floor((frames.length - 1) / 2)] ?? 0;
  const selfWeight = craneSelfWeightKn(input.crane!);
  const mass: Array<{ nodeId: number; kn: number }> = [];
  for (const span of cov?.cranes ?? []) {
    for (const side of ['low', 'high'] as const) {
      const r = runways.find((x) => x.span === span && x.side === side && (Math.abs(x.y0 - middle) < TOL || Math.abs(x.y1 - middle) < TOL));
      if (r) mass.push({ nodeId: Math.abs(r.y0 - middle) < TOL ? r.nodeAtY0 : r.nodeAtY1, kn: selfWeight.kn / 2 });
    }
  }
  const bay = (at: number) => { const r = runways.find((x) => Math.abs(x.y0 - at) < TOL); return r ? r.y1 - r.y0 : 0; };
  return { plan, runways, closed: { x: spansMirror, y: stationsMirror }, mass, selfWeight, middle, bay };
}

/** §2.1.5 on its own: horizontal pressures only, on the windward wall and the roof's silhouette. */
function minimumCase(m: ShedLoadModel, g: Geometry, axis: Axis, s: Sense): CaseLoads {
  const out: CaseLoads = { distributed: [], nodal: [] };
  const bays = halfSpans(g.frames);
  const bayOf = (y: number) => bays[g.frames.findIndex((f) => Math.abs(f - y) < 0.01 + TOL)] ?? 0;
  if (axis === 'x') {
    const x0 = s > 0 ? g.box.minX : g.box.maxX;
    const top = g.faceTop[s > 0 ? 'min' : 'max'];
    for (const e of g.columns) {
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      if (Math.abs(a.x - x0) > TOL || Math.abs(b.x - x0) > TOL) continue;
      const q = 0.75 * bayOf(a.y) * s;
      out.distributed.push({ elementId: e.id, q: 0, qJ: 0, frame: 'global', qX: q, qXJ: q });
    }
    for (const f of g.frames) {
      const node = nodeAt(m, x0, f, top);
      if (node !== undefined && top - g.eave > TOL) out.nodal.push({ nodeId: node, fx: 0.75 * bayOf(f) * (top - g.eave) * s, fy: 0, fz: 0 });
    }
    const { around } = shares(g.stations);
    const stationIndex = new Map(g.stations.map((st, k) => [st.x.toFixed(3), k]));
    for (const e of g.purlins) {
      const k = stationIndex.get(m.nodes.get(e.nodeI)!.x.toFixed(3));
      if (k === undefined) continue;
      const rise = around(k).filter((seg) => s * seg.nx < 0).reduce((sum, seg) => sum + Math.abs(seg.b.z - seg.a.z) / 2, 0);
      if (rise > 0) out.distributed.push({ elementId: e.id, q: 0, qJ: 0, frame: 'global', qX: 0.4 * rise * s, qXJ: 0.4 * rise * s });
    }
    return out;
  }
  const y0 = s > 0 ? g.box.minY : g.box.maxY;
  const widths = halfSpans(g.stations.map((st) => st.x));
  g.stations.forEach((st, k) => {
    const node = nodeAt(m, st.x, y0, st.z);
    if (node === undefined) return;
    const below = Math.min(st.z, g.edgeZ), above = st.z - below;
    out.nodal.push({ nodeId: node, fx: 0, fy: (widths[k]! * (0.75 * below + 0.4 * above)) / 2 * s, fz: 0 });
  });
  return out;
}
