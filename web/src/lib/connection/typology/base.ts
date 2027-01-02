/**
 * Column base, pinned or fixed: a plate welded to the column and anchored to the concrete
 * (`base-plate.ts` for J.8, the plate, the anchors and the breakout), for everything that reaches
 * the joint in each combination, braces and beams with the column: the reaction, with its signs.
 * The column is welded all round for its own forces; what joins the others is not designed here.
 * Lifted in any combination, it is sized but never `designed`: the bearing of the anchors' heads
 * (CIRSOC 201 17.6.3) and the edges of the concrete can govern and are not read.
 */
import { checkBasePlate } from '../base-plate';
import { baseWeld, baseWeldForce } from '../base-weld';
import { checkBasePlateNbr, nbrAnchorRow } from '../base-plate-nbr8800';
import { jointProvisions } from '../provisions';
import { add, assumed, box, dot, governing, norm, row, stateOf, weldRows, v } from './shared';
import type { JointMember, Part, TypologyCheck, TypologyContext, TypologyDesign, TypologyParams, V3 } from './types';

const NAME: Record<string, string> = { 'J.8': 'bearing', placa: 'plate', 'J.9 tracción': 'anchorTension', 'J.9 corte': 'anchorShear', '201 §17.6.2': 'breakout', '201 §17.7.3': 'pryout', '201 §17.8.3': 'interaction' };

/** What the base passes to the concrete in one combination: `P` against it, down under a column that stands and up over one that hangs (negative, pulled off), `V` along the plate, kN, `M` about the column's strong axis, kN·m. */
interface BaseLoad { P: number; V: number; M: number }

/** The sum of a joint's forces and moments in each combination, or null where they were not read as vectors. */
function sums(ctx: TypologyContext): Array<{ force: V3; moment: V3 }> | null {
  const n = ctx.members[0]?.actions?.length ?? 0;
  if (!n || ctx.members.some((m) => m.actions?.length !== n || m.actions.some((a) => !a.force || !a.moment))) return null;
  return Array.from({ length: n }, (_, i) => ({ force: ctx.members.reduce((a, m) => add(a, m.actions![i]!.force!), v(0, 0, 0)), moment: ctx.members.reduce((a, m) => add(a, m.actions![i]!.moment!), v(0, 0, 0)) }));
}

/** The level axis the plate turns about with the column's strong axis, across its depth. */
const strongAxis = (col: JointMember): V3 | null => {
  const d = col.depth && v(col.depth.x, col.depth.y, 0);
  return d && Math.hypot(d.x, d.y) > 1e-6 ? norm(v(-d.y, d.x, 0)) : null;
};

/** Round-off of a solve, kN. */
const LIFT_FLOOR = 0.01;

function baseLoads(ctx: TypologyContext, col: JointMember, fixed: boolean): BaseLoad[] {
  const all = sums(ctx), axis = strongAxis(col);
  if (!all || !axis) return [{ P: -col.N, V: col.V, M: fixed ? col.M : 0 }];
  const stands = col.dir.z < 0 ? -1 : 1;
  return all.map((r) => ({ P: stands * r.force.z, V: Math.hypot(r.force.x, r.force.y), M: fixed ? Math.abs(dot(r.moment, axis)) : 0 }));
}

/** Whether what reaches a fixed base also turns it about the column's weak axis, beyond the round-off of its strong one. */
export function turnedAcross(ctx: TypologyContext, floor: number, residual: number): boolean {
  const col = ctx.members.find((m) => m.kind === 'column'), axis = col && strongAxis(col), all = sums(ctx);
  if (!axis || !all || ctx.members.length < 2) return false;
  const across = v(-axis.y, axis.x, 0);
  return all.some((r) => Math.abs(dot(r.moment, across)) > Math.max(floor, residual * Math.abs(dot(r.moment, axis))));
}

function cirsocBase(ctx: TypologyContext, col: JointMember, p: TypologyParams, load: BaseLoad, N: number, B: number): TypologyCheck[] {
  const s = col.section!, cp = jointProvisions(ctx.code);
  const r = checkBasePlate({
    column: { d: s.d, bf: s.bf, tf: s.tf }, plate: { N, B, t: p.plateT, Fy: cp.plate.Fy }, concrete: { fc: ctx.concreteFc ?? 25 },
    anchors: { count: p.anchors ?? 4, diameter: p.anchorD ?? 20, Fu: cp.plate.Fu, edge: 50 },
    Pu: load.P, Mu: load.M, Vu: load.V,
  });
  const name = (key: string) => (key === 'J.9 tracción' && load.P < 0 ? 'uplift' : NAME[key] ?? 'other');
  return r.checks.map((c) => row(c.key, `joint.typ.check.base.${name(c.key)}`, c.demand, c.capacity, c.unit));
}

function nbrBase(ctx: TypologyContext, col: JointMember, p: TypologyParams, load: BaseLoad, N: number, B: number, edge: number): TypologyCheck[] {
  const s = col.section!, cp = jointProvisions(ctx.code);
  const r = checkBasePlateNbr({
    column: { d: s.d, bf: s.bf, tf: s.tf }, plate: { N, B, t: p.plateT, Fy: cp.plate.Fy }, concrete: { fc: ctx.concreteFc ?? 25 },
    anchors: { count: p.anchors ?? 4, diameter: p.anchorD ?? 20, Fu: cp.plate.Fu, edge },
    Pu: load.P, Mu: load.M, Vu: load.V,
  });
  return r.checks.map((c) => row(c.key, `joint.typ.check.base.${c.id}`, c.demand, c.capacity, c.unit));
}

export function designBase(ctx: TypologyContext, col: JointMember, p: TypologyParams, fixed: boolean): TypologyDesign {
  const nbr = ctx.code === 'nbr8800', anchor = nbrAnchorRow(p.anchorD ?? 20), edge = nbr ? anchor.a1 : 50;
  const s = col.section!, up = (x: number) => Math.ceil(x / 10) * 10;
  const least = nbr ? { N: up(s.d + 4 * edge), B: up(Math.max((0.5 * (p.anchors ?? 4) - 1) * anchor.a2 + 2 * edge, s.bf + 25)) } : { N: up(s.d + 100), B: up(s.bf + 100) };
  const N = Math.max(p.plateN ?? 0, nbr ? least.N : 0) || least.N, B = Math.max(p.plateB ?? 0, nbr ? least.B : 0) || least.B;
  const loads = baseLoads(ctx, col, fixed), lifted = loads.some((l) => l.P < -LIFT_FLOOR);
  const checks = governing(loads.map((load) => (nbr ? nbrBase(ctx, col, p, load, N, B, edge) : cirsocBase(ctx, col, p, load, N, B))));
  const ends = col.actions?.length ? col.actions.map((a) => ({ N: a.N, V: a.V, M: Math.hypot(a.M.x, a.M.y, a.M.z), Mw: 0, T: Math.abs(a.moment?.z ?? 0) })) : [{ N: col.N, V: col.V, M: col.M, Mw: 0, T: 0 }];
  const weld = baseWeld(s), most = Math.max(...ends.map((e) => baseWeldForce(weld, fixed ? e : { ...e, M: 0 })));
  checks.push(...weldRows({ leg: p.weldLeg, length: weld.length, runs: 1, thicker: p.plateT, thinner: s.tf, demand: most * weld.length, label: 'joint.typ.check.weld', code: ctx.code }));
  const parts: Part[] = [box('plate', add(ctx.origin, v(0, 0, -p.plateT / 2000)), v(1, 0, 0), v(0, 1, 0), [N / 1000, B / 1000, p.plateT / 1000])];
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].slice(0, p.anchors ?? 4)) {
    parts.push(box('anchor', add(ctx.origin, v((x! * (N / 2 - edge)) / 1000, (y! * (B / 2 - edge)) / 1000, -0.15)), v(1, 0, 0), v(0, 1, 0), [(p.anchorD ?? 20) / 1000, (p.anchorD ?? 20) / 1000, 0.32]));
  }
  return { kind: fixed ? 'baseFixed' : 'basePinned', params: { ...p, plateN: N, plateB: B }, checks, parts, ...(lifted && stateOf(checks) === 'designed' ? { state: 'unresolved' as const, unresolvedKey: 'joint.typ.unresolved.baseUplift' } : { state: stateOf(checks) }), mainId: col.id, ...assumed([...(ctx.concreteFc ? [] : ['joint.typ.assume.concrete']), ...(nbr ? ['joint.typ.assume.nbrAnchors'] : checks.some((c) => c.labelKey.endsWith('.breakout') || c.labelKey.endsWith('.pryout')) ? ['joint.typ.assume.anchorage'] : []), ...(ctx.members.some((m) => m.kind !== 'column') ? ['joint.typ.assume.baseOthers'] : [])]) };
}
