/**
 * End plate (and the knee of a portal, and the apex between two rafters): a plate welded to the
 * beam's end and bolted to the column flange (or to the other rafter's plate). The moment becomes
 * a flange force Ff = M/(d − tf) that the bolts at the tension flange carry, with prying on the
 * plate; every bolt shares the shear, combined with tension by J.3.7; the flanges and the web are
 * welded to the plate. At a column the flange forces load it (J.10.1, J.10.2, J.10.6), and a pair
 * of stiffeners resolves the first two.
 */
import { jointProvisions } from '../provisions';
import { columnAtMomentJoint } from '../column-web';
import { pryingCapacity } from '../prying';
import { actionsOf } from './meeting';
import { add, assumed, box, boltParts, boltStrength, cross, dot, holeOf, lateral, norm, row, scale, stateOf, weldRows } from './shared';
import type { JointMember, Part, TypologyCheck, TypologyContext, TypologyDesign, TypologyParams } from './types';

/**
 * The shear of the column's panel, kN: in each combination the flange forces of the beams in this
 * plane, with their signs, less the column's shear. Never less than one beam's alone.
 */
function panelShear(ctx: TypologyContext, beam: JointMember): number | undefined {
  const columns = ctx.members.filter((m) => m.kind === 'column'), axis = lateral(beam.dir);
  const inPlane = ctx.members.filter((m) => m.kind === 'beam' && m.section && Math.abs(dot(m.dir, beam.dir)) > 0.9);
  if (!beam.actions?.length || !inPlane.includes(beam) || inPlane.some((m) => !m.actions)) return undefined;
  return Math.max(0, ...beam.actions.map((_, i) => {
    const flange = inPlane.map((m) => dot(m.actions![i]!.M, axis) / ((m.section!.d - m.section!.tf) / 1000));
    return Math.max(Math.abs(flange.reduce((a, b) => a + b, 0)), ...flange.map(Math.abs)) - Math.min(...columns.map((c) => actionsOf(c)[i]?.V ?? 0));
  }));
}

export function designEndPlate(ctx: TypologyContext, beam: JointMember, column: JointMember | null, p: TypologyParams, kind: 'endPlate' | 'knee' | 'apex'): TypologyDesign {
  const s = beam.section!, d = p.boltD, t = p.plateT;
  const g = Math.max(s.tw + 2 * (1.5 * d + 10), 90), bp = Math.max(s.bf + 20, g + 2 * 1.5 * d), ext = 2.5 * d;
  const hp = s.d + 2 * ext;
  const cp = jointProvisions(ctx.code), Vd = Math.max(beam.V, cp.minimumForce);
  const b = boltStrength(d, p.boltGrade, ctx.code);
  // Tension rows at the tension flange: one outside and (p.rows − 1) inside, two bolts each.
  // Rows: one outside and (rows − 1) inside the tension flange, one inside and one outside the other.
  const nt = 2 * p.rows, ntot = 2 * (p.rows + 2);
  const Ff = beam.M / ((s.d - s.tf) / 1000) + Math.max(0, beam.N) / 2;
  const T = Ff / nt, Vb = Vd / ntot;
  const Bt = cp.tensionBeside(d, p.boltGrade, 'included', Vb) ?? 0;
  const pr = pryingCapacity({ B: Bt, t, p: bp / 2, b: g / 2 - s.tw / 2, a: (bp - g) / 2, db: d, dh: holeOf(d), Fu: cp.plate.Fu, phi: cp.yielding });
  const checks: TypologyCheck[] = [
    row(cp.clause.boltShear, 'joint.typ.check.boltShear', Vb, b.shear, 'kN'),
    row(cp.clause.combined, 'joint.typ.check.boltTensionShear', T, Bt, 'kN'),
    row(cp.id === 'nbr8800' ? cp.clause.prying : 'palanca', 'joint.typ.check.prying', T, pr.perBolt, 'kN'),
  ];
  checks.push(...weldRows({ leg: p.weldLeg, length: s.bf, runs: 2, thicker: t, thinner: s.tf, demand: Ff, label: 'joint.typ.check.flangeWeld', code: ctx.code }));
  checks.push(...weldRows({ leg: p.weldLeg, length: s.d - 2 * s.tf, runs: 2, thicker: t, thinner: s.tw, demand: Vd, label: 'joint.typ.check.webWeld', code: ctx.code }));
  if (column?.section && kind !== 'apex') {
    const c = column.section;
    const col = columnAtMomentJoint({
      column: { d: c.d / 10, tw: c.tw / 10, tf: c.tf / 10, k: (c.tf + (c.r ?? 10)) / 10, Fy: c.Fy, A: c.A / 100 }, beam: { d: s.d / 10, tf: s.tf / 10 },
      momentsKNm: [beam.M], columnShearKN: column.V, columnAxialKN: column.N, panelShearKN: panelShear(ctx, beam), code: ctx.code,
      bothSides: ctx.members.some((m) => m !== beam && m.kind === 'beam' && dot(m.dir, beam.dir) < -0.9 && m.M > 0),
    });
    for (const k of col) {
      // Stiffeners carry the flange force where the flange or the web alone cannot.
      if (p.stiffeners && k.id !== 'panelZone') continue;
      checks.push(row(k.key, `joint.typ.check.${k.id}`, k.demandKN, k.phiRnKN, 'kN'));
    }
  }
  // Parts: the plate across the beam at the support face, bolts, stiffeners in the column.
  const u = beam.dir, up = Math.abs(u.z) > 0.9 ? lateral(u) : norm(cross(lateral(u), u)), across = norm(cross(up, u));
  const face = kind === 'apex' ? t / 2000 : (column?.section ? column.section.d / 2000 : 0.15);
  const pc = add(ctx.origin, scale(u, face));
  const parts: Part[] = [box('plate', pc, across, up, [bp / 1000, hp / 1000, t / 1000])];
  if (kind === 'apex') parts.push(box('plate', add(ctx.origin, scale(u, -t / 2000)), across, up, [bp / 1000, hp / 1000, t / 1000]));
  const rowsZ = [s.d / 2 + ext / 2, ...Array.from({ length: p.rows - 1 }, (_, k) => s.d / 2 - s.tf - 1.5 * d - k * 3 * d), -(s.d / 2 - s.tf - 1.5 * d), -(s.d / 2 + ext / 2)];
  const centres = rowsZ.flatMap((z) => [-g / 2, g / 2].map((x) => add(add(pc, scale(across, x / 1000)), scale(up, z / 1000))));
  parts.push(...boltParts(centres, u, d, t + (column?.section?.tf ?? t)));
  if (p.stiffeners && column?.section) {
    const c = column.section;
    for (const z of [s.d / 2 - s.tf / 2, -(s.d / 2 - s.tf / 2)]) parts.push(box('stiffener', add(ctx.origin, scale(up, z / 1000)), across, u, [(c.bf - c.tw) / 1000, (c.d - 2 * c.tf) / 1000, s.tf / 1000]));
  }
  return { kind, params: p, checks, parts, state: stateOf(checks), mainId: beam.id, ...assumed(beam.V < cp.minimumForce ? ['joint.typ.assume.minimumForce'] : []) };
}
