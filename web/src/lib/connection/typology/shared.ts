/** What every typology uses: vectors, bolt and weld strengths from the clause modules, parts, the state. */
import { jointProvisions, type BoltGrade, type JointCodeId } from '../provisions';
import { designFilletWeld } from '../fillet-weld';
import type { JointMember, Part, TypologyCheck, TypologyState, V3 } from './types';

export const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => v(a.x + b.x, a.y + b.y, a.z + b.z);
export const scale = (a: V3, k: number): V3 => v(a.x * k, a.y * k, a.z * k);
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const norm = (a: V3): V3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return scale(a, 1 / l); };
/** A horizontal unit vector across `d` (the lateral of a member), or global Y for a vertical one. */
export const lateral = (d: V3): V3 => { const h = cross(v(0, 0, 1), d); return Math.hypot(h.x, h.y, h.z) < 1e-6 ? v(0, 1, 0) : norm(h); };
export const Z = v(0, 0, 1);

/** A point of a plane model standing in X–Z, where the model keeps it: turned about X onto X–Y. */
export const laid = (a: V3): V3 => v(a.x, a.z, -a.y);
/** The turn back: a point of a plane model, standing. */
export const stood = (a: V3): V3 => v(a.x, -a.z, a.y);

/** Standard hole, Tabla J.3.3: d + 2 mm up to Ø22, d + 3 mm from Ø24. */
export const holeOf = (d: number) => d + (d <= 22 ? 2 : 3);

/** One bolt's design shear over its planes and its tension, kN, threads in the shear plane. */
export function boltStrength(d: number, grade: BoltGrade, code: JointCodeId | undefined, planes = 1) {
  const cp = jointProvisions(code);
  return { shear: (cp.boltShear(d, grade, 'included') ?? 0) * planes, tension: cp.boltTension(d, grade) };
}

/**
 * Bearing and tear-out of a bolt group on a part, per bolt, kN: deformation at service a concern,
 * each bolt min(1,2·Lc·t·Fu; 2,4·d·t·Fu), Lc the clear distance to the edge for the `lines` end
 * bolts and to the next hole for the rest, along the force. `across` is the share of the force
 * square to the line of bolts (0 along it, 1 square to it), where every bolt has an edge at `le`.
 */
export function bearing(o: { d: number; t: number; Fu: number; n: number; lines: number; le: number; pitch: number; across?: number; code?: JointCodeId }): number {
  const dh = holeOf(o.d);
  const rn = (lc: number) => Math.min(1.2 * Math.max(0, lc) * o.t * o.Fu, 2.4 * o.d * o.t * o.Fu) / 1000;
  const ends = Math.min(o.n, o.lines), s = o.across ?? 0, side = o.le / s, end = o.le / Math.sqrt(1 - s * s);
  return (jointProvisions(o.code).rupture * (ends * rn(Math.min(end, side) - dh / 2) + (o.n - ends) * rn(Math.min(o.pitch - dh, side - dh / 2)))) / o.n;
}

/**
 * A fillet weld's strength and size checks, as rows (designFilletWeld, §J.2). The maximum size of
 * J.2.2(b) is a rule for fillets along the EDGE of a part (a lap joint); the joints here are T-joints,
 * where it does not apply, so it is asked for only when `alongEdge`.
 */
export function weldRows(i: { leg: number; length: number; runs: number; thicker: number; thinner: number; demand: number; label: string; alongEdge?: boolean; code?: JointCodeId }): TypologyCheck[] {
  const cp = jointProvisions(i.code);
  const w = designFilletWeld({ legMm: i.leg, lengthMm: i.length, runs: i.runs, fexxMPa: cp.electrode, code: i.code, thickerPartMm: i.thicker, thinnerPartMm: i.thinner, demandKN: i.demand });
  const out: TypologyCheck[] = [];
  for (const c of w.checks) {
    if (c.value === null || c.limit === null) continue;
    if (c.id === 'strength') out.push(row(c.clause, i.label, c.value, c.limit, 'kN'));
    if (c.id === 'minimumSize') out.push(row(cp.clause.weldTable, 'joint.typ.check.weldMin', c.limit, c.value, 'mm'));
    if (c.id === 'maximumSize' && i.alongEdge) out.push(row(c.clause, 'joint.typ.check.weldMax', c.value, c.limit, 'mm'));
  }
  return out;
}

/** A member's largest end moment at the joint about either axis, kN·m; 0 where it is the round-off of its own forces acting at a metre. */
export function endMoment(m: JointMember): number {
  const M = Math.max(m.M, m.Mw ?? 0);
  return M > 1e-6 * Math.max(1, Math.abs(m.N), m.V) ? M : 0;
}

export const row = (key: string, labelKey: string, demand: number, capacity: number, unit: string): TypologyCheck =>
  ({ key, labelKey, demand, capacity, unit, ratio: capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0 });

/** Of several designs of one detail, each check where it is closest to its limit. */
export function governing(designs: ReadonlyArray<readonly TypologyCheck[]>): TypologyCheck[] {
  const worst = new Map<string, TypologyCheck>();
  for (const checks of designs) {
    const nth = new Map<string, number>();
    for (const c of checks) {
      const k = (nth.get(c.labelKey) ?? 0) + 1, key = `${c.labelKey}#${k}`, was = worst.get(key);
      nth.set(c.labelKey, k);
      if (!was || c.ratio > was.ratio) worst.set(key, c);
    }
  }
  return [...worst.values()];
}

/** Of several rows, the one closest to its limit. */
export const worstRow = (rows: readonly TypologyCheck[]): TypologyCheck => rows.reduce((a, b) => (b.ratio > a.ratio ? b : a));

export const stateOf = (checks: readonly TypologyCheck[]): TypologyState => (checks.every((c) => c.ratio <= 1 + 1e-9) ? 'designed' : 'exceeded');

export const box = (kind: Part['kind'], center: V3, u: V3, w: V3, size: [number, number, number]): Part => ({ kind, center, u, v: w, size });

/** Bolts as small boxes along the plate normal: a shank of the plate stack and the head. */
export function boltParts(centres: V3[], normal: V3, d: number, grip: number): Part[] {
  const u = lateral(normal), w = norm(cross(normal, u));
  return centres.map((c) => box('bolt', c, u, w, [d / 1000, d / 1000, grip / 1000 + 2 * 0.7 * d / 1000]));
}

export const assumed = (keys: string[]): { assumptions?: string[] } => (keys.length ? { assumptions: keys } : {});
