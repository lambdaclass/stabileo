/**
 * Shear tab: a plate welded to the column (or the girder) and bolted to the beam's web, one line
 * of bolts. The beam's shear and axial force of each combination go together through the bolts
 * (J.3.6), bear on the plate and the web along their resultant (J.3.10), cross the plate and reach
 * the support through two fillets (J.2.4). The plate takes the resultant with its shear strength
 * (J.4.2), the least it has in any direction. In block shear (J.4.3) the share of the shear adds to
 * that of a pull that tears the whole line of bolts out through the edge of the plate or the web.
 * An axial force that lands on a web with nothing behind it bends that web (`webBending`).
 */
import { jointProvisions } from '../provisions';
import { blockShear, boltLineBlock, shearStrength } from '../connecting-elements';
import { actionsOf, carrier } from './meeting';
import { add, assumed, bearing, box, boltParts, boltStrength, dot, holeOf, lateral, row, scale, stateOf, weldRows, worstRow, Z, cross, norm } from './shared';
import type { JointMember, JointSection, TypologyCheck, TypologyContext, TypologyDesign, TypologyParams } from './types';

/**
 * A criterion of this design, not a clause: no standard was read for it. The force, kN, with which
 * a tab `h` high folds the web it is welded to, by the work of yield lines with
 * m = Fy·tw²/4 and the web free to turn at the flanges. On a girder's web, of clear depth H, the
 * folds reach b to each side: 4m(H/b + b/g), g = (H − h)/2, least at b = √(H·g). On a column's,
 * they reach b beyond each end of the tab: 4m((h + 2b)/H + H/b), least at b = H/√2.
 */
export function webBending(web: { H: number; tw: number; Fy: number }, h: number, column: boolean): number {
  const m = web.Fy * web.tw * web.tw / 4000;
  return column ? 4 * m * (h / web.H + 2 * Math.SQRT2) : 8 * m * Math.sqrt((2 * web.H) / Math.max(0, web.H - h));
}

/** The web an axial force of the beam bends, or null where it meets the column's flange in front of its web. */
function bentWeb(beam: JointMember, to: JointMember, s: JointSection): { H: number; tw: number; Fy: number } | null {
  const hollow = s.shape === 'RHS' || s.shape === 'CHS', onFlange = !!to.depth && Math.abs(dot(beam.dir, to.depth)) > Math.SQRT1_2;
  if (to.kind === 'column' && onFlange && !hollow) return null;
  return { H: (hollow && onFlange ? s.bf : s.d) - 2 * s.tf, tw: s.tw, Fy: s.Fy };
}

export function designShearTab(ctx: TypologyContext, beam: JointMember, p: TypologyParams): TypologyDesign {
  const s = beam.section!, d = p.boltD, dh = holeOf(d), n = p.rows, t = p.plateT;
  const pitch = 3 * d, le = Math.max(1.5 * d, 35), h = (n - 1) * pitch + 2 * le, w = 2 * le + 10;
  const cp = jointProvisions(ctx.code), b = boltStrength(d, p.boltGrade, ctx.code), own = actionsOf(beam);
  const most = Math.max(...own.map((a) => Math.hypot(a.V, a.N))), least = most < cp.minimumForce;
  const loads = (most > 0 ? own : [{ V: 1, N: 0 }]).map((a) => { const k = least ? cp.minimumForce / (most || 1) : 1; return { V: a.V * k, N: a.N * k, F: Math.hypot(a.V, a.N) * k }; });
  const F = Math.max(...loads.map((l) => l.F));
  const checks: TypologyCheck[] = [
    row(cp.clause.boltShear, 'joint.typ.check.boltShear', F / n, b.shear, 'kN'),
    worstRow(loads.map((l) => {
      const at = { d, n, lines: 1, le, pitch, across: l.F > 0 ? Math.min(1, Math.abs(l.N) / l.F) : 0, code: ctx.code };
      return row(cp.clause.bearing, 'joint.typ.check.bearing', l.F / n, Math.min(bearing({ ...at, t, Fu: cp.plate.Fu }), bearing({ ...at, t: s.tw, Fu: s.Fu })), 'kN');
    })),
  ];
  const sh = shearStrength({ Agv: h * t / 100, Anv: (h - n * dh) * t / 100, ...cp.plate, code: ctx.code });
  checks.push(row(sh.governs, 'joint.typ.check.plateShear', F, sh.phiRn, 'kN'));
  const bs = blockShear({ ...boltLineBlock({ n, s: pitch / 10, le: le / 10, lt: le / 10, t: t / 10, dh: dh / 10 }), ...cp.plate, code: ctx.code });
  const torn = (th: number) => ({ Agv: 2 * le * th / 100, Anv: (2 * le - dh) * th / 100, Ant: (n - 1) * (pitch - dh) * th / 100, code: ctx.code });
  const pull = Math.min(blockShear({ ...torn(t), ...cp.plate }).phiRn, blockShear({ ...torn(s.tw), Fy: s.Fy, Fu: s.Fu }).phiRn);
  checks.push(worstRow(loads.map((l) => {
    const used = l.V / bs.phiRn + Math.max(0, l.N) / pull;
    return row(cp.clause.blockShear, 'joint.typ.check.blockShear', l.F, used > 0 ? l.F / used : bs.phiRn, 'kN');
  })));
  // The support's flange (or web) is the other part the fillet joins.
  const to = carrier(ctx, beam), support = to?.section;
  const tSup = support ? (support.d > support.bf * 1.5 ? support.tw : support.tf) : t;
  checks.push(...weldRows({ leg: p.weldLeg, length: h, runs: 2, thicker: Math.max(tSup, t), thinner: Math.min(tSup, t), demand: F, label: 'joint.typ.check.weld', code: ctx.code }));
  if (h > s.d - 2 * s.tf - 2 * (s.r ?? 10)) checks.push(row('geom', 'joint.typ.check.fitsWeb', h, s.d - 2 * s.tf - 2 * (s.r ?? 10), 'mm'));
  const web = to && support ? bentWeb(beam, to, support) : null;
  if (web) {
    const opposite = ctx.members.find((m) => m !== beam && m !== to && dot(m.dir, beam.dir) < -0.99), held = opposite ? actionsOf(opposite) : [];
    const net = Math.max(...own.map((a, i) => Math.abs(a.N - (held[i]?.N ?? 0))));
    if (net > 1e-6 * Math.max(1, F)) checks.push(row('—', 'joint.typ.check.supportWeb', net, cp.yielding * webBending(web, h, to!.kind === 'column'), 'kN'));
  }
  // Parts: the plate in the web plane, next to the support face.
  const u = beam.dir, up = Math.abs(u.z) > 0.9 ? lateral(u) : Z, across = norm(cross(u, up));
  const face = 0.15, c = add(ctx.origin, scale(u, face + w / 2000));
  const parts = [box('plate', c, u, up, [w / 1000, h / 1000, t / 1000])];
  const bolts = Array.from({ length: n }, (_, k) => add(add(ctx.origin, scale(u, face + (w - le) / 1000)), scale(up, ((k - (n - 1) / 2) * pitch) / 1000)));
  parts.push(...boltParts(bolts, across, d, t + s.tw));
  parts.push(box('weld', add(ctx.origin, scale(u, face)), up, across, [h / 1000, (t + 2 * p.weldLeg) / 1000, p.weldLeg / 1000]));
  return { kind: 'shearTab', params: p, checks, parts, state: stateOf(checks), mainId: beam.id, ...assumed(least ? ['joint.typ.assume.minimumForce'] : []) };
}
