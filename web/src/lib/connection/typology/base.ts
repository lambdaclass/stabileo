/**
 * Column base, pinned or fixed: a plate welded to the column and anchored to the concrete
 * (`base-plate.ts` for J.8, the plate, the anchors and the breakout), for everything that reaches
 * the joint in each combination, braces and beams with the column: the reaction, with its signs.
 * The column is welded all round for its own forces; what joins the others is not designed here.
 * The concrete is not read from the model: under CIRSOC 301 the anchors are checked at the distance
 * from its edge that the joint gives, or at 1,5·hef; under NBR 8800, with what Tabela 18 asks of it.
 */
import { checkBasePlate } from '../base-plate';
import { baseWeld, baseWeldForce } from '../base-weld';
import { checkBasePlateNbr, nbrAnchorRow } from '../base-plate-nbr8800';
import { depthFor, headPlateThickness, nutFlats } from '../anchor-concrete';
import { jointProvisions } from '../provisions';
import { add, assumed, box, dot, governing, norm, row, scale, stateOf, weldRows, v } from './shared';
import type { JointActions, JointMember, Part, TypologyCheck, TypologyContext, TypologyDesign, TypologyParams, V3 } from './types';

const NAME: Record<string, string> = { 'J.8': 'bearing', placa: 'plate', 'J.9 tracción': 'anchorTension', 'J.9 corte': 'anchorShear', '201 §17.6.1': 'anchorSteelTension', '201 §17.6.2': 'breakout', '201 §17.6.3': 'pullout', '201 §17.6.4': 'sideFace', '201 §17.7.1': 'anchorSteelShear', '201 §17.7.2': 'breakoutShear', '201 §17.7.3': 'pryout', '201 §17.8.3': 'interaction' };

/** What the base passes to the concrete in one combination: `P` down (negative, it is lifted), `V` along the plate, kN, `M` and `Mw` about the column's strong and weak axes and `T` about the vertical, kN·m. */
interface BaseLoad { P: number; V: number; M: number; Mw: number; T: number }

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

/** Round-off of a solve about the weak axis, kN·m. */
const WEAK_FLOOR = 1e-3;

const PLATE_EDGE = 50;
export const embedOf = (p: TypologyParams) => p.anchorEmbed ?? 300;
export const concreteEdgeOf = (p: TypologyParams) => p.anchorEdge ?? 1.5 * embedOf(p);

/** From a face of the column to the line of anchors: half a nut across its corners, the weld and 5 mm. */
const clearOfColumn = (p: TypologyParams) => nutFlats(p.anchorD ?? 20) / Math.sqrt(3) + p.weldLeg + 5;

/** The anchors in the plate, two lines of half of them each, each from -1 to 1 along N and along B. */
function anchorPlaces(count: number): Array<[number, number]> {
  const n = Math.max(1, Math.floor(count / 2));
  return [-1, 1].flatMap((x) => Array.from({ length: n }, (_, k): [number, number] => [x, n === 1 ? 0 : -1 + (2 * k) / (n - 1)]));
}

function baseLoads(ctx: TypologyContext, col: JointMember, fixed: boolean): BaseLoad[] {
  const all = sums(ctx), axis = strongAxis(col);
  if (!all || !axis) return [{ P: -col.N, V: col.V, M: fixed ? col.M : 0, Mw: fixed ? col.Mw ?? 0 : 0, T: 0 }];
  const across = v(-axis.y, axis.x, 0), some = (m: number) => (m > WEAK_FLOOR ? m : 0);
  return all.map((r) => ({ P: r.force.z, V: Math.hypot(r.force.x, r.force.y), M: fixed ? Math.abs(dot(r.moment, axis)) : 0, Mw: fixed ? some(Math.abs(dot(r.moment, across))) : 0, T: Math.abs(r.moment.z) }));
}

/** The shear of a base as if every anchor took what the one sheared most does, kN: its share of `V` and that of the turn about the vertical, by its distance from the centre, the two in line. */
function shearOf(load: BaseLoad, count: number, a: number, b: number): number {
  const r = anchorPlaces(count).map(([x, y]) => Math.hypot(x * a, y * b) / 1000);
  return load.V + (count * load.T * Math.max(...r)) / r.reduce((s, q) => s + q * q, 0);
}

/** What a column brings about its weak axis in one combination, kN·m. */
function turnAcross(a: JointActions, col: JointMember): number {
  const axis = strongAxis(col);
  return axis && a.moment ? Math.abs(dot(a.moment, v(-axis.y, axis.x, 0))) : col.Mw ?? 0;
}

function cirsocBase(ctx: TypologyContext, col: JointMember, p: TypologyParams, load: BaseLoad, N: number, B: number): TypologyCheck[] {
  const s = col.section!, cp = jointProvisions(ctx.code);
  const r = checkBasePlate({
    column: { d: s.d, bf: s.bf, tf: s.tf }, plate: { N, B, t: p.plateT, Fy: cp.plate.Fy }, concrete: { fc: ctx.concreteFc ?? 25 },
    anchors: { count: p.anchors ?? 4, diameter: p.anchorD ?? 20, Fu: cp.plate.Fu, Fy: cp.plate.Fy, edge: PLATE_EDGE, hef: embedOf(p), headPlate: p.anchorHead, concreteEdge: concreteEdgeOf(p) },
    Pu: load.P, Mu: load.M, Mw: load.Mw, Vu: load.V,
  });
  const name = (key: string) => (key === 'J.9 tracción' && load.P < -LIFT_FLOOR ? 'uplift' : NAME[key] ?? 'other');
  return r.checks.map((c) => row(c.key, `joint.typ.check.base.${name(c.key)}`, c.demand, c.capacity, c.unit));
}

function nbrBase(ctx: TypologyContext, col: JointMember, p: TypologyParams, load: BaseLoad, N: number, B: number, edge: number): TypologyCheck[] {
  const s = col.section!, cp = jointProvisions(ctx.code);
  const r = checkBasePlateNbr({
    column: { d: s.d, bf: s.bf, tf: s.tf }, plate: { N, B, t: p.plateT, Fy: cp.plate.Fy }, concrete: { fc: ctx.concreteFc ?? 25 },
    anchors: { count: p.anchors ?? 4, diameter: p.anchorD ?? 20, Fu: cp.plate.Fu, edge },
    Pu: load.P, Mu: load.M, Mw: load.Mw, Vu: load.V,
  });
  const checks = r.checks.map((c) => row(c.key, `joint.typ.check.base.${c.id}`, c.demand, c.capacity, c.unit));
  return r.anchorTensionKN > LIFT_FLOOR ? [...checks, row('Tabela 18', 'joint.typ.check.base.anchorConcrete', nbrAnchorRow(p.anchorD ?? 20).fck, ctx.concreteFc ?? 25, 'MPa')] : checks;
}

const LACKS: Record<string, string> = {
  weld: 'baseWeld', weldMin: 'baseWeld', weldMax: 'baseWeld', 'base.plate': 'basePlateThick', 'base.bearing': 'baseBearing', 'base.breakoutShear': 'baseEdge', 'base.anchorConcrete': 'baseConcrete',
};

/** What a base that does not pass needs, by the check farthest from its limit. */
function lacking(col: JointMember, checks: readonly TypologyCheck[]): string {
  if (largeTube(col)) return 'joint.typ.unresolved.baseLarge';
  const worst = checks.reduce((m, c) => (c.ratio > m.ratio ? c : m)).labelKey.replace('joint.typ.check.', '');
  return `joint.typ.unresolved.${LACKS[worst] ?? 'baseAnchors'}`;
}

/** The side of a tube, mm, from which a foot that two lines of anchors do not hold is taken as another kind of base: a criterion of this design. */
const LARGE_TUBE = 900;
const largeTube = (col: JointMember) => (col.section?.shape === 'CHS' || col.section?.shape === 'RHS') && Math.max(col.section.d, col.section.bf) >= LARGE_TUBE;

export function designBase(ctx: TypologyContext, col: JointMember, given: TypologyParams, fixed: boolean): TypologyDesign {
  const nbr = ctx.code === 'nbr8800', anchor = nbrAnchorRow(given.anchorD ?? 20), edge = nbr ? anchor.a1 : PLATE_EDGE;
  const p = nbr ? { ...given, anchorD: anchor.d } : given, count = p.anchors ?? 4, d = p.anchorD ?? 20;
  const s = col.section!, up = (x: number) => Math.ceil(x / 10) * 10;
  const least = nbr
    ? { N: up(s.d + 4 * edge), B: up(Math.max((0.5 * count - 1) * anchor.a2 + 2 * edge, s.bf + 25)) }
    : { N: up(s.d + 2 * (PLATE_EDGE + clearOfColumn(p))), B: up(Math.max((0.5 * count - 1) * 4 * d + 2 * edge, s.bf + 100)) };
  const N = Math.max(p.plateN ?? 0, least.N), B = Math.max(p.plateB ?? 0, least.B);
  const loads = baseLoads(ctx, col, fixed).map((l) => ({ ...l, V: shearOf(l, count, N / 2 - edge, B / 2 - edge) }));
  const checks = governing(loads.map((load) => (nbr ? nbrBase(ctx, col, p, load, N, B, edge) : cirsocBase(ctx, col, p, load, N, B))));
  const ends = col.actions?.length ? col.actions.map((a) => ({ N: a.N, V: a.V, M: Math.hypot(a.M.x, a.M.y, a.M.z), Mw: turnAcross(a, col), T: Math.abs(a.moment?.z ?? 0) })) : [{ N: col.N, V: col.V, M: col.M, Mw: col.Mw ?? 0, T: 0 }];
  const weld = baseWeld(s), most = Math.max(...ends.map((e) => baseWeldForce(weld, fixed ? e : { ...e, M: 0, Mw: 0 })));
  checks.push(...weldRows({ leg: p.weldLeg, length: weld.length, runs: 1, thicker: p.plateT, thinner: s.tf, demand: most * weld.length, label: 'joint.typ.check.weld', code: ctx.code }));
  const embed = nbr ? anchor.h1 : embedOf(p), top = 2 * d, bottom = -(p.plateT + embed);
  const strong = strongAxis(col), across = strong ?? v(0, 1, 0), along = strong ? v(strong.y, -strong.x, 0) : v(1, 0, 0);
  const parts: Part[] = [box('plate', add(ctx.origin, v(0, 0, -p.plateT / 2000)), along, across, [N / 1000, B / 1000, p.plateT / 1000])];
  for (const [x, y] of anchorPlaces(count)) {
    parts.push(box('anchor', add(ctx.origin, add(scale(along, (x * (N / 2 - edge)) / 1000), add(scale(across, (y * (B / 2 - edge)) / 1000), v(0, 0, (top + bottom) / 2000)))), along, across, [d / 1000, d / 1000, (top - bottom) / 1000]));
  }
  const inConcrete = !nbr && checks.some((c) => c.labelKey.endsWith('.breakout') || c.labelKey.endsWith('.pryout'));
  return {
    kind: fixed ? 'baseFixed' : 'basePinned', params: { ...p, plateN: N, plateB: B, ...(nbr ? {} : { anchorEmbed: embed }) }, checks, parts, state: stateOf(checks), mainId: col.id,
    ...(stateOf(checks) === 'exceeded' ? { unresolvedKey: lacking(col, checks) } : {}),
    ...assumed([
      ...(ctx.concreteFc ? [] : ['joint.typ.assume.concrete']),
      ...(nbr ? ['joint.typ.assume.nbrAnchors'] : inConcrete ? ['joint.typ.assume.anchorage', `joint.typ.assume.${p.anchorHead ? 'anchorPlate' : 'anchorNut'}`] : []),
      ...(loads.some((l) => l.Mw) ? ['joint.typ.assume.baseTwoAxes'] : []),
      ...(ctx.members.some((m) => m.kind !== 'column') ? ['joint.typ.assume.baseOthers'] : []),
    ]),
    ...(inConcrete ? { assumptionValues: { embed, edge: concreteEdgeOf(p), depth: depthFor(embed), ...(p.anchorHead ? { side: p.anchorHead, thickness: headPlateThickness(d, p.anchorHead) } : {}) } } : {}),
  };
}
