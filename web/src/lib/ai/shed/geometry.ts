import type { PlannedDistributed, PlannedNodal } from '../../engine/loads/load-plan';

export interface ShedLoadModel {
  nodes: ReadonlyMap<number, { id: number; x: number; y: number; z?: number }>;
  elements: ReadonlyMap<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>;
  sections: ReadonlyMap<number, { id: number; a: number }>;
  materials: ReadonlyMap<number, { id: number; rho: number }>;
}

export type RoleOf = (elementId: number) => string | undefined;

export const TOL = 1e-3;
export const Z = (n: { z?: number }) => n.z ?? 0;

export type Station = { x: number; z: number };
export type Segment = { a: Station; b: Station; length: number; nx: number; nz: number; mid: number };

/** Two edges of roof one over the other, on the column line where one span ends higher than the next one starts. */
export const isStep = (a: Station, b: Station): boolean => Math.abs(b.x - a.x) < TOL;
/** Across the building, and at a step the edge of the span that ends there before the one that starts. */
const across = (a: Station, b: Station): number => (isStep(a, b) ? b.z - a.z : a.x - b.x);
const stationKey = (n: { x: number; z?: number }): string => `${n.x.toFixed(3)}:${Z(n).toFixed(3)}`;
/** The station a node of the roof is on. */
export function stationAt(stations: readonly Station[]): (n: { x: number; z?: number }) => number | undefined {
  const index = new Map(stations.map((st, k) => [stationKey(st), k]));
  return (n) => index.get(stationKey(n));
}

/** Each station's share of the roof: half of each segment beside it, in slope and in plan. */
export function shares(stations: readonly Station[]) {
  const at = stations.slice(1).map((b, k): Segment | null => {
    const a = stations[k]!, dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    return isStep(a, b) ? null : { a, b, length, nx: -dz / length, nz: dx / length, mid: (a.x + b.x) / 2 };
  });
  return {
    segs: at.filter((s): s is Segment => !!s),
    around: (k: number) => [at[k - 1], at[k]].filter((s): s is Segment => !!s),
    /** From where to where, in plan, the station takes the roof. */
    reach: (k: number): [number, number] => [at[k - 1]?.mid ?? stations[k]!.x, at[k]?.mid ?? stations[k]!.x],
  };
}

/** Half the distance to each neighbour, along a sorted list. */
export function halfSpans(xs: number[]): number[] {
  return xs.map((x, k) => ((k > 0 ? x - xs[k - 1]! : 0) + (k < xs.length - 1 ? xs[k + 1]! - x : 0)) / 2);
}

export function shedGeometry(m: ShedLoadModel, roleOf: RoleOf, clearHeight: number) {
  const purlins = [...m.elements.values()].filter((e) => roleOf(e.id) === 'purlin');
  const nodes = [...m.nodes.values()];
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  const stationOf = new Map<string, Station>();
  const frameYs = new Set<number>();
  for (const e of purlins) {
    for (const id of [e.nodeI, e.nodeJ]) {
      const n = m.nodes.get(id)!;
      stationOf.set(stationKey(n), { x: n.x, z: Z(n) });
      frameYs.add(+n.y.toFixed(3));
    }
  }
  const stations = [...stationOf.values()].sort(across);
  const frames = [...frameYs].sort((a, b) => a - b);
  const vertical = (e: { nodeI: number; nodeJ: number }) => {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const l = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    return l > 0 && Math.abs(Z(b) - Z(a)) / l > 0.99;
  };
  const top = (e: { nodeI: number; nodeJ: number }) => Math.max(Z(m.nodes.get(e.nodeI)!), Z(m.nodes.get(e.nodeJ)!));
  const columns = [...m.elements.values()].filter((e) => roleOf(e.id) !== 'bracing' && roleOf(e.id) !== undefined && vertical(e) && (top(e) <= clearHeight + TOL || roleOf(e.id) === 'column' || roleOf(e.id) === 'chord'));
  const eave = clearHeight;
  const edgeZ = stations.length ? Math.min(stations[0]!.z, stations.at(-1)!.z) : eave;
  const ridgeZ = stations.length ? Math.max(...stations.map((s) => s.z)) : eave;
  const { segs } = shares(stations);
  const slopeDeg = Math.max(0, ...segs.map((s) => (Math.atan2(Math.abs(s.b.z - s.a.z), Math.abs(s.b.x - s.a.x)) * 180) / Math.PI));
  // Each long wall rises to its own roof edge: a single slope has a low and a high one.
  const faceTop = { min: stations[0]?.z ?? eave, max: stations.at(-1)?.z ?? eave };
  // And its columns to where the roof bears on them, which the high side of a single slope has higher.
  const wallTop = (x: number) => Math.max(eave, ...columns.filter((e) => Math.abs(m.nodes.get(e.nodeI)!.x - x) < TOL).map(top));
  const columnTop = { min: wallTop(box.minX), max: wallTop(box.maxX) };
  // The roof's mean height over its plan, Fig. 2.4-1's h above 10°: (eave + ridge)/2 on two slopes.
  const run = segs.reduce((sum, s) => sum + Math.abs(s.b.x - s.a.x), 0);
  const meanRoofZ = run > 0 ? segs.reduce((sum, s) => sum + Math.abs(s.b.x - s.a.x) * (s.a.z + s.b.z) / 2, 0) / run : edgeZ;
  return { purlins, stations, frames, box, columns, eave, edgeZ, ridgeZ, slopeDeg, faceTop, columnTop, meanRoofZ };
}

export type Geometry = ReturnType<typeof shedGeometry>;

export type Axis = 'x' | 'y';
export type Sense = 1 | -1;
export const dirText = (axis: Axis, s: Sense) => `${s > 0 ? '+' : '−'}${axis.toUpperCase()}`;

export interface CaseLoads { distributed: Omit<PlannedDistributed, 'caseType' | 'caseIndex'>[]; nodal: Omit<PlannedNodal, 'caseType' | 'caseIndex'>[] }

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
export function nodeAt(m: ShedLoadModel, x: number, y: number, z: number): number | undefined {
  for (const n of m.nodes.values()) if (Math.abs(n.x - x) < TOL && Math.abs(n.y - y) < TOL && Math.abs(Z(n) - z) < TOL) return n.id;
  return undefined;
}

/** The members' own weight, kN, half at each end node. */
export function selfWeightAtNodes(m: ShedLoadModel): Map<number, number> {
  const out = new Map<number, number>();
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const w = (m.sections.get(e.sectionId)?.a ?? 0) * (m.materials.get(e.materialId)?.rho ?? 0) * Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    out.set(a.id, (out.get(a.id) ?? 0) + w / 2);
    out.set(b.id, (out.get(b.id) ?? 0) + w / 2);
  }
  return out;
}
