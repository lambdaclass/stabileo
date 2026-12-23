/**
 * The stiffness of the connection of one member of a joint: the joint loaded with that member's
 * moment alone, grown step by step until the joint gives way, the member's end turning against
 * the moment. The turn of the stub itself between the node and its cut end, M·L/(E·I), is taken
 * off, so what is left is the connection's. From the curve: the initial rotational stiffness
 * Sj,ini, the moment the joint reaches its limit at (Mj,Rd, as the strength analysis finds it),
 * the rotation it reaches, and the classification of EN 1993-1-8 5.2.2 (rigid, semi-rigid,
 * nominally pinned, by kb·E·Ib/Lb and 0,5·E·Ib/Lb) and of AISC 360 B3.4 (Ks·L/(E·I) of 20 and 2).
 */
import type { FeCaseResult, FeJointInput, FeSection } from '../connection/fe/types';
import type { JointAnalyses, JointStudy } from './study';
import { heldBy } from './connections';
import { PIPE_FACETS } from '../connection/fe/layout-kit';

/** The engine looks for a limit up to ten times the forces: the joint is loaded with a tenth of 1.2·Mpl. */
const LIMIT_UP_TO = 10;

export type StiffnessSetting = NonNullable<JointAnalyses['stiffness']>;

type Wall = { from: [number, number]; to: [number, number]; t: number };

/** The section's walls along their mid-lines in (y, z), as the engine builds the stub of a member from them. */
export function sectionWalls(s: FeSection): Wall[] {
  const w = (from: [number, number], to: [number, number], t: number): Wall => ({ from, to, t });
  switch (s.shape) {
    case 'i': { const z = 0.5 * (s.h - s.tf); return [w([-0.5 * s.b, z], [0.5 * s.b, z], s.tf), w([-0.5 * s.b, -z], [0.5 * s.b, -z], s.tf), w([0, -z], [0, z], s.tw)]; }
    case 'channel': { const z = 0.5 * (s.h - s.tf), reach = s.b - 0.5 * s.tw; return [w([0, z], [reach, z], s.tf), w([0, -z], [reach, -z], s.tf), w([0, -z], [0, z], s.tw)]; }
    case 'angle': { const up = s.h - 0.5 * s.t, out = s.b - 0.5 * s.t; return [w([0, 0], [0, up], s.t), w([0, 0], [out, 0], s.t)]; }
    case 'tee': { const stem = s.h - 0.5 * s.tf; return [w([-0.5 * s.b, 0], [0.5 * s.b, 0], s.tf), w([0, -stem], [0, 0], s.tw)]; }
    case 'box': { const y = 0.5 * (s.b - s.t), z = 0.5 * (s.h - s.t); return [w([-y, z], [y, z], s.t), w([-y, -z], [y, -z], s.t), w([-y, -z], [-y, z], s.t), w([y, -z], [y, z], s.t)]; }
    case 'flat': return [w([0, -0.5 * s.b], [0, 0.5 * s.b], s.t)];
    case 'pipe': {
      const r = 0.5 * (s.d - s.t), at = (k: number): [number, number] => { const a = (2 * Math.PI * (k - 0.5)) / PIPE_FACETS; return [r * Math.cos(a), r * Math.sin(a)]; };
      return Array.from({ length: PIPE_FACETS }, (_, k) => w(at(k), at(k + 1), s.t));
    }
  }
}

/** Second moment of area and plastic modulus of the section's walls about its axis y (bending along z) or z (along y), m⁴ and m³. */
export function sectionBending(s: FeSection, axis: 'y' | 'z'): { i: number; z: number; area: number } {
  const c = axis === 'y' ? 1 : 0;
  const strips = sectionWalls(s).map((w) => {
    const along = w.from[c] !== w.to[c];
    const mid = 0.5 * (w.from[c] + w.to[c]);
    const [lo, hi] = along ? [Math.min(w.from[c], w.to[c]), Math.max(w.from[c], w.to[c])] : [mid - 0.5 * w.t, mid + 0.5 * w.t];
    const width = along ? w.t : Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
    return { lo, hi, width };
  });
  const area = strips.reduce((a, r) => a + r.width * (r.hi - r.lo), 0);
  const centre = strips.reduce((a, r) => a + r.width * (r.hi - r.lo) * 0.5 * (r.hi + r.lo), 0) / area;
  const i = strips.reduce((a, r) => a + (r.width * ((r.hi - centre) ** 3 - (r.lo - centre) ** 3)) / 3, 0);
  const below = (p: number) => strips.reduce((a, r) => a + r.width * Math.max(0, Math.min(r.hi, p) - r.lo), 0);
  let [lo, hi] = [Math.min(...strips.map((r) => r.lo)), Math.max(...strips.map((r) => r.hi))];
  for (let k = 0; k < 80; k++) { const m = 0.5 * (lo + hi); if (below(m) < 0.5 * area) lo = m; else hi = m; }
  const p = 0.5 * (lo + hi);
  const moment = (a: number, b: number) => (b <= a ? 0 : 0.5 * ((b - p) ** 2 - (a - p) ** 2));
  const z = strips.reduce((a, r) => a + r.width * (moment(Math.max(r.lo, p), r.hi) - moment(r.lo, Math.min(r.hi, p))), 0);
  return { i, z, area };
}

/** The members whose connection has a stiffness to find: not the one the joint stands on, nor one whose end the model holds from turning (a connection that carries shear alone). */
export function stiffnessMembers(input: FeJointInput): number[] {
  return input.members.filter((m) => m.id !== input.bearing && !m.rotationsHeld && /^m\d+$/.test(m.id)).map((m) => Number(m.id.slice(1)));
}

/** The members of a study whose connection's stiffness can be found: measurable, and held by a connection of their own. */
export function stiffnessCandidates(study: Pick<JointStudy, 'connections'>, input: FeJointInput): number[] {
  return stiffnessMembers(input).filter((id) => study.connections.some((c) => c.kind !== 'trussNode' && heldBy(c).includes(id)));
}

/** The analysis of the stiffness: the member's moment alone, grown until the joint reaches its limit, which it records step by step; `applied` is the moment at a load factor of one, kN·m. */
export function stiffnessInput(input: FeJointInput, setting: StiffnessSetting): { input: FeJointInput; applied: number } | null {
  const id = `m${setting.member}`;
  const member = input.members.find((m) => m.id === id);
  const steel = member && input.steels.find((s) => s.id === member.steel);
  if (!member || !steel || !stiffnessMembers(input).includes(setting.member)) return null;
  const plastic = sectionBending(member.section, setting.axis).z * steel.yieldStress;
  if (!(plastic > 0)) return null;
  const applied = (1.2 * plastic) / LIMIT_UP_TO;
  const forces: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  forces[setting.axis === 'y' ? 4 : 5] = applied;
  const control = { firstStep: 0.2, maxStep: 0.6, minStep: 1e-3, maxIterations: 25, tolerance: 1e-4, elasticWhenSingular: true };
  return { applied, input: { ...input, options: { ...input.options, control }, cases: [{ id: 'stiffness', forces: [{ member: id, forces }] }], limitUpTo: LIMIT_UP_TO } };
}

export type JointClass = 'rigid' | 'semiRigid' | 'pinned';

export interface StiffnessResult {
  member: number;
  axis: 'y' | 'z';
  /** A column on its base plate, classified as a base. */
  base: boolean;
  /** Sj,ini·L/(E·I) from which EN 1993-1-8 takes the joint as rigid. */
  rigid: number;
  /** Moment and the connection's rotation at each step, kN·m and rad. */
  curve: { moment: number; rotation: number }[];
  /** Initial rotational stiffness, kN·m/rad. */
  initial: number;
  /** Secant stiffness at two thirds of the moment it reaches its limit at, kN·m/rad: the service stiffness AISC 360 B3.4 classifies by. */
  secant: number;
  /** The moment at which the joint reaches its limit, kN·m; null when it reached none up to the end of the curve. */
  limit: number | null;
  /** The largest moment the curve reached, and the rotation then. */
  peak: number;
  rotation: number;
  /** The member's span Lb, m, and E·Ib/Lb, kN·m. */
  span: number;
  flexural: number;
  ec3: JointClass;
  aisc: JointClass;
  /** Sj,ini·Lb/(E·Ib), and the secant's for AISC 360. */
  ratio: number;
  secantRatio: number;
}

/**
 * The stiffness EN 1993-1-8 5.2.2.5 asks of a joint to be rigid, as a multiple of E·I/L of the
 * member: kb of 8 braced and 25 unbraced for a beam; for a column base, 30 unbraced, and braced
 * by the column's slenderness with its ends pinned, λ̄0: rigid at any stiffness to 0,5, then
 * 7·(2·λ̄0 − 1) up to 3,93 and 48 beyond.
 */
export function rigidFrom(base: boolean, braced: boolean, slenderness: number): number {
  if (!base) return braced ? 8 : 25;
  if (!braced) return 30;
  if (slenderness <= 0.5) return 0;
  return slenderness < 3.93 ? 7 * (2 * slenderness - 1) : 48;
}

/** The connection's rotation at each step of the analysis, and its stiffness and classification; `base` for a column on its base plate. */
export function stiffnessOf(input: FeJointInput, setting: StiffnessSetting, result: FeCaseResult, applied: number, base = false): StiffnessResult | null {
  const index = input.members.findIndex((m) => m.id === `m${setting.member}`);
  const member = input.members[index];
  const steel = member && input.steels.find((s) => s.id === member.steel);
  if (!member || !steel || index < 0) return null;
  const { i, area } = sectionBending(member.section, setting.axis);
  const stub = member.offset + member.length;
  const k = setting.axis === 'y' ? 4 : 5;
  const slenderness = Math.sqrt((area * steel.yieldStress) / ((Math.PI ** 2 * steel.e * i) / setting.span ** 2));
  const points = [{ moment: 0, rotation: 0 }];
  for (const h of result.analysis.history) {
    const end = h.ends[index];
    if (!end) continue;
    const moment = h.loadFactor * applied;
    points.push({ moment, rotation: Math.max(0, Math.abs(end[k]!) - (moment * stub) / (steel.e * i)) });
  }
  const flexural = (steel.e * i) / setting.span;
  const reached = result.limit?.reached ? result.limit.factor * applied : null;
  const top = Math.max(...points.map((p) => p.moment));
  const mjrd = reached ?? top;
  const first = points.find((p) => p.moment > 0);
  const initial = first && first.rotation > 0 ? first.moment / first.rotation : Infinity;
  const service = rotationAt(points, (2 / 3) * mjrd);
  const secant = service !== null && service > 0 ? ((2 / 3) * mjrd) / service : initial;
  const ratio = initial / flexural, secantRatio = secant / flexural;
  const rigid = rigidFrom(base, setting.braced, slenderness);
  const ec3: JointClass = ratio >= rigid ? 'rigid' : ratio <= 0.5 ? 'pinned' : 'semiRigid';
  const aisc: JointClass = secantRatio >= 20 ? 'rigid' : secantRatio <= 2 ? 'pinned' : 'semiRigid';
  const last = points[points.length - 1]!;
  return { member: setting.member, axis: setting.axis, base, curve: points, initial, secant, limit: reached, peak: top, rotation: last.rotation, span: setting.span, flexural, rigid, ec3, aisc, ratio, secantRatio };
}

/** The rotation of the curve at `moment`, between the points that bracket it; null beyond its end. */
export function rotationAt(curve: readonly { moment: number; rotation: number }[], moment: number): number | null {
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k - 1]!, b = curve[k]!;
    if (b.moment >= moment && b.moment > a.moment) return a.rotation + ((moment - a.moment) / (b.moment - a.moment)) * (b.rotation - a.rotation);
  }
  return null;
}
