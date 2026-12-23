/**
 * A joint laid out as the engine's finite element analysis takes it: the members as stubs that
 * begin where their connection does, each connection's plates and bolts placed in space
 * (`layouts.ts`), every seam welded or bolted as its connection says, and the capacities the
 * clause modules give. What touches what is found by the engine from the geometry.
 */
import { heldBy, type Connection } from '../../joint-study/connections';
import { cutApex, layLap, layTrussNode } from './layout-truss';
import { forcesIn } from './walls';
import { END_COVER, MPA, cross, depthOf, dot, draftOf, lowest, neg, outOf, scale, splitClear, sameRun, sub, unit, type FeJointMember, type FeJointSpec } from './layout-kit';
import { layBasePlate, layCleat, layEndPlate, layFinPlate, laySplice, layWelded } from './layouts';
import { slipCritical } from './slip';
import { layOperations } from '../../joint-study/operations';
import { layGusset } from './layout-gusset';
import { laySeat } from './layout-seat';
import type { FeBoltInput, FeJointInput, FeSteel } from './types';

export { outOf, type FeJointMember, type FeJointSpec } from './layout-kit';

export type FeLayout =
  | { input: FeJointInput; /** The members no connection holds and that carry nothing: they are left out of the model. */ left: number[] }
  | { unsupportedKey: string; /** The member whose connection cannot be laid out. */ member?: number; /** The operation that cannot be laid. */ operation?: number };

export const PLATE_STEEL = { fy: 240, fu: 370 };
export const WELD_FEXX = 480;
const E_STEEL = 210e6;
const WELD_PHI = 0.6;
const WELD_LEG = 6e-3;

/**
 * The engine's control for joints, going on with the elastic stiffness through an iteration whose
 * tangent is singular: a bolt in its hole holds nothing until it bears, so a joint loaded across
 * starts free along the member it does not load. A first step may close many contacts one after
 * another before it finds its balance, so a step takes as many iterations as that needs.
 */
const JOINT_CONTROL = { firstStep: 0.2, maxStep: 0.25, minStep: 2e-3, maxIterations: 50, tolerance: 1e-4, elasticWhenSingular: true };

function lay(d: ReturnType<typeof draftOf>, c: Connection): string | null {
  switch (c.kind) {
    case 'endPlate': return layEndPlate(d, c);
    case 'welded': return layWelded(d, c);
    case 'finPlate': return layFinPlate(d, c);
    case 'splice': return laySplice(d, c);
    case 'gusset': return layGusset(d, c);
    case 'basePlate': return layBasePlate(d, c);
    case 'trussNode': return layTrussNode(d, c);
    case 'lap': return layLap(d, c);
    case 'seat': return laySeat(d, c);
    case 'cleat': return layCleat(d, c);
  }
}

/**
 * Bolts of two connections that go through one hole, as those of two end plates back to back on a
 * column's web: on one line and close along it. One bolt goes through every plate, the larger. The engine clamps with a
 * bolt every plate its axis crosses that is stacked face to face with the next.
 */
/** How far apart along their axis, in diameters, two bolts on one line still go through one hole: back-to-back plates, not two walls apart. */
const SHARED_REACH = 4;

function shareBolts(bolts: FeBoltInput[]): void {
  for (let i = 0; i < bolts.length; i++) {
    for (let j = bolts.length - 1; j > i; j--) {
      const a = bolts[i]!, b = bolts[j]!;
      const ua = unit(a.direction), ub = unit(b.direction);
      if (Math.hypot(...cross(ua, ub)) > 1e-6) continue;
      const off = sub(b.position, a.position), lateral = Math.hypot(...sub(off, scale(ua, dot(off, ua))));
      if (lateral > 0.5 * Math.min(a.diameter, b.diameter) || Math.abs(dot(off, ua)) > SHARED_REACH * Math.max(a.diameter, b.diameter)) continue;
      if (b.diameter > a.diameter) bolts[i] = b;
      bolts.splice(j, 1);
    }
  }
}

export function jointFeLayout(spec: FeJointSpec): FeLayout {
  const steels = new Map<string, FeSteel>();
  const steel = (fy: number, fu: number) => {
    const id = `S${Math.round(fy)}-${Math.round(fu)}`;
    if (!steels.has(id)) steels.set(id, { id, e: E_STEEL, nu: 0.3, yieldStress: fy * MPA, ultimate: Math.max(fu, fy) * MPA });
    return id;
  };
  const plate = spec.plate ?? PLATE_STEEL;
  if (spec.connections.length === 0) return { unsupportedKey: 'jointFe.unsupported.noConnection' };
  const held = new Set<number>();
  for (const c of spec.connections) for (const id of heldBy(c)) {
    if (held.has(id)) return { unsupportedKey: 'jointFe.unsupported.twice', member: id };
    held.add(id);
    if (!spec.members.find((m) => m.id === id)?.section) return { unsupportedKey: 'jointFe.unsupported.section', member: id };
  }
  const d = draftOf({ ...spec, members: spec.members.filter((m) => m.section) }, steel, steel(plate.fy, plate.fu));
  for (const c of spec.connections) if (c.kind === 'trussNode') cutApex(d, c);
  for (const c of [...spec.connections].sort((a, b) => Number(b.kind === 'seat') - Number(a.kind === 'seat'))) {
    if (heldBy(c).some((id) => d.members.some((m) => m.id === `m${id}`))) return { unsupportedKey: 'jointFe.unsupported.twice', member: c.member };
    const before = d.bolts.length;
    const refused = lay(d, c);
    if (!refused && c.slip) for (let k = before; k < d.bolts.length; k++) d.bolts[k] = slipCritical(d.bolts[k]!, c.slip);
    if (refused) {
      const [key, about] = refused.split(':');
      return { unsupportedKey: key!, member: about ? Number(about) : c.member };
    }
  }
  if (spec.operations?.length) {
    const refused = layOperations(d, d.spec.members, spec.operations);
    if (refused) return { unsupportedKey: refused.refusedKey, operation: refused.operation };
  }
  shareBolts(d.bolts);
  const laid = (m: FeJointMember) => d.members.some((x) => x.id === `m${m.id}`);
  for (const m of d.carriers) {
    if (laid(m)) continue;
    const mate = d.carriers.find((o) => !laid(o) && sameRun(o, m));
    if (!mate) { d.members.push(d.stub(m)); continue; }
    const axis = outOf(m);
    const fitted = d.members.filter((x) => x.fit?.some((id) => id === `m${m.id}` || id === `m${mate.id}`));
    const footprints = fitted.map((x) => {
      const out = x.end === 'start' ? x.axes[0] : neg(x.axes[0]);
      const sine = Math.sqrt(Math.max(0, 1 - dot(out, axis) ** 2));
      return { at: dot(sub(x.node, spec.origin), axis), clear: depthOf(x.section) / 2 / Math.max(sine, 0.2) + END_COVER };
    });
    const split = splitClear(d.bolts, spec.origin, axis, footprints);
    d.members.push(d.stub(m, split), d.stub(mate, -split));
  }
  const bearers = d.carriers.filter((m) => !held.has(m.id));
  const bearing = d.foundation ? null : `m${lowest(bearers.length ? bearers : d.carriers).id}`;
  if (!d.foundation && d.carriers.length === 0) return { unsupportedKey: 'jointFe.unsupported.support' };

  const ids = new Map(spec.members.map((m) => [m.id, `m${m.id}`]));
  const used = new Set(d.members.map((m) => m.id));
  const plates = new Set(d.plates.map((p) => p.id));
  const exists = (part: string) => plates.has(part) || used.has(part.split('/')[0]!);
  const named = d.seams.filter((s) => exists(s.part) && exists(s.to));
  d.seams.splice(0, d.seams.length, ...named);
  const axesBy = new Map(spec.members.map((m) => [m.id, m.axes]));
  const cases = spec.cases.map((c) => ({ id: c.id, forces: [...c.forces].filter(([id]) => used.has(ids.get(id) ?? '')).map(([id, forces]) => {
    const turnedTo = d.turnedAxes.get(id);
    return { member: ids.get(id)!, forces: turnedTo ? forcesIn(forces, axesBy.get(id)!, turnedTo) : forces };
  }) }));
  return {
    left: spec.members.filter((m) => !used.has(`m${m.id}`)).map((m) => m.id),
    input: {
      steels: [...steels.values()], members: d.members, plates: d.plates, bolts: d.bolts,
      welds: { throat: Math.SQRT1_2 * WELD_LEG, strength: WELD_PHI * 0.6 * (spec.weldFexx ?? WELD_FEXX) * MPA, criterion: spec.weldDirectional ? 'aisc' : { elliptical: { transverse: 1 } } },
      foundation: d.foundation, bearing, cases, plateFactor: 0.9,
      ...(d.seams.length ? { weldOverrides: d.seams } : {}),
      ...(spec.limitUpTo !== undefined ? { limitUpTo: spec.limitUpTo } : {}),
      options: { ...(spec.meshFactor !== undefined && spec.meshFactor !== 1 ? { meshFactor: spec.meshFactor } : {}), ...(spec.strainLength ? { strainLength: spec.strainLength } : {}), ...(spec.weldStress === 'peak' ? { weldStress: 'peak' } : {}), ...(spec.friction ? { friction: spec.friction } : {}), ...(spec.geometric ? { geometric: true, ...(spec.corotational ? { corotational: true } : {}), ...(spec.imperfection ? { imperfection: { mode: spec.imperfection.mode, ...(spec.imperfection.amplitude !== null ? { amplitude: spec.imperfection.amplitude } : {}), reversed: spec.imperfection.reversed } } : {}) } : {}), control: JOINT_CONTROL },
    },
  };
}
