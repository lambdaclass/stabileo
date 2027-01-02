/**
 * The cleat that holds a purlin or a girt on the bar under it: a plate across the host's flange,
 * welded to it and bolted to the web of the bar. mm, MPa, kN, kN·m.
 *
 * All the force goes through it, pressed down too, so the web of the bar is never asked to bear on
 * its edge. Bolts and welds are those of the joints (CIRSOC 301 J.2, J.3; NBR 8800). A web under 5 mm bears
 * by CIRSOC 303 E.3.1 and E.3.3, which has no rule for a bolt pulling it square to its plane: that is
 * the collapse of a plate under a point load, and half of it by the end of the bar. The plate bends by CIRSOC 301 F.11, its two bendings and its
 * tension added as ratios.
 */
import { bearing, boltStrength, holeOf, row, weldRows } from '../../connection/typology/shared';
import { flangeLocalBending } from '../../connection/column-web';
import { jointProvisions, type BoltGrade, type JointCodeId } from '../../connection/provisions';
import type { TypologyCheck } from '../../connection/typology';
import { add, cross, dot, sub, type Vec3 } from '../solids';

/** What the bar does to its cleat in one combination: `up` lifts it off the host, `slope` pulls it away from the cleat's face, `along` runs with the bar; `turn` bends the cleat in its plane and `twist` across it. */
export interface SeatLoad { up: number; slope: number; along: number; turn: number; twist: number }

export interface SeatInput {
  code?: JointCodeId;
  /** The web bolted to the cleat; `end`, from the bolts to the end of the bar, null where it runs on. */
  web: { t: number; Fy: number; Fu: number; end: number | null };
  bolts: { d: number; grade: BoltGrade; n: number; pitch: number };
  /** `b` along the bar; `reach`, from the weld to the middle of the bolts. */
  cleat: { b: number; t: number; reach: number };
  leg: number;
  /** `nearEnd`: the host ends within ten flange thicknesses, and J.10.1 halves its flange. */
  host: { tf: number; Fy: number; nearEnd?: boolean };
  /** A moment about the line the bar stands on, which nothing here carries, kN·m. */
  spin?: number;
  loads: readonly SeatLoad[];
}

export type SeatUnread = 'thinSheet' | 'spin';
export interface SeatDesign { checks: TypologyCheck[]; /** What no clause read here covers. */ unread: SeatUnread[] }

const E = 200000, THIN = 5;
const LOOSE = 0.05, LOOSE_TURN = 0.01;

type Vector = { x: number; y: number; z: number };

/**
 * What a bar does to its cleat, combination by combination, from what the joint does to each of its
 * members there: `up` away from the host, `side` from its web to the cleat, `along` the bar. Their
 * moments are about the node, and `arm` goes from it to the axis of the bar, m.
 */
export function seatLoads(members: ReadonlyArray<{ actions?: ReadonlyArray<{ force?: Vector; moment?: Vector }> }>, axes: { up: Vec3; side: Vec3; along: Vec3; arm?: Vec3 }): { loads: SeatLoad[]; spin: number } | null {
  const n = members[0]?.actions?.length ?? 0;
  if (!n || members.some((m) => m.actions?.length !== n || m.actions.some((a) => !a.force || !a.moment))) return null;
  const xyz = (v: Vector): Vec3 => [v.x, v.y, v.z], total = (k: number, of: 'force' | 'moment') => members.reduce((t, m) => add(t, xyz(m.actions![k]![of]!)), [0, 0, 0] as Vec3);
  const each = Array.from({ length: n }, (_, k) => { const F = total(k, 'force'), M = total(k, 'moment'); return { F, M: axes.arm ? sub(M, cross(axes.arm, F)) : M }; });
  let spin = 0;
  const loads = each.map(({ F, M }): SeatLoad => {
    spin = Math.max(spin, Math.abs(dot(M, axes.up)));
    return { up: -dot(F, axes.up), slope: dot(F, axes.side), along: -dot(F, axes.along), turn: -dot(M, axes.side), twist: -dot(M, axes.along) };
  });
  return { loads, spin };
}

/** CIRSOC 303 E.3.1, E.3.3.1 and E.3.3.2: one bolt on a web under 5 mm, washers under head and nut, single shear, kN. */
export function thinSheetBearing(i: { d: number; t: number; Fu: number; e: number }): number {
  const slender = i.d / i.t, C = slender < 10 ? 3 : slender <= 22 ? 4 - 0.1 * slender : 1.8;
  const torn = 0.65 * i.t * i.e, long = 0.75 * 0.8 * C * i.d * i.t, held = 0.75 * (0.158 * i.t + 1.33) * i.d * i.t;
  return (Math.min(torn, long, held) * i.Fu) / 1000;
}

/** CIRSOC 301 F.11, a flat bar `d` deep and `t` thick bent about its strong axis, braced at `L`, without φ, kN·m. */
export function flatBending(i: { d: number; t: number; L: number; Fy: number }): number {
  const My = (i.Fy * i.t * i.d * i.d) / 6e6, Mp = 1.5 * My, slender = (i.L * i.d) / (i.t * i.t);
  if (slender <= (0.08 * E) / i.Fy) return Mp;
  if (slender <= (1.9 * E) / i.Fy) return Math.min(Mp, (1.52 - (0.274 * slender * i.Fy) / E) * My);
  return Math.min(Mp, (My * ((1.9 * E) / slender)) / i.Fy);
}

export function designSeat(i: SeatInput): SeatDesign {
  const cp = jointProvisions(i.code), { d, n, pitch } = i.bolts, { b, t, reach } = i.cleat, dh = holeOf(d), one = boltStrength(d, i.bolts.grade, i.code);
  const thin = i.web.t < THIN, read = !thin || i.code !== 'nbr8800', unread = new Set<SeatUnread>([...(read ? [] : ['thinSheet' as const]), ...((i.spin ?? 0) > LOOSE_TURN ? ['spin' as const] : [])]);
  const ys = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * pitch), sq = ys.reduce((s, y) => s + y * y, 0), far = sq ? (1000 * ys[n - 1]!) / sq : Infinity;
  const clear = Math.min(pitch - dh / 2, i.web.end ?? Infinity);
  const onWeb = thin ? thinSheetBearing({ d, t: i.web.t, Fu: i.web.Fu, e: clear }) : bearing({ d, t: i.web.t, Fu: i.web.Fu, n: 1, lines: 1, le: Math.min(i.web.end ?? 3 * d, 3 * d), pitch, code: i.code });
  const onCleat = bearing({ d, t, Fu: cp.plate.Fu, n: 1, lines: 1, le: Math.min(b / 2, 1.5 * d), pitch, code: i.code });
  const couple = (M: number) => (M ? Math.abs(M) * far : 0);
  const each = i.loads.map((l) => {
    const N = Math.abs(l.up), v = Math.hypot(N / n, Math.abs(l.along) / n + couple(l.turn)), pull = Math.max(0, l.slope / n + couple(l.twist));
    const across = Math.abs(l.slope * reach) / 1000 + Math.abs(l.twist), within = Math.abs(l.along * reach) / 1000 + Math.abs(l.turn);
    const out = [row(cp.clause.boltShear, 'joint.typ.check.boltShear', v, one.shear, 'kN')];
    if (read) out.push(row(thin ? 'CIRSOC 303 E.3' : cp.clause.bearing, 'bim.steel.check.webBearing', v, onWeb, 'kN'));
    out.push(row(cp.clause.bearing, 'bim.steel.check.cleatBearing', v, onCleat, 'kN'));
    if (pull > LOOSE) out.push(row(cp.clause.combined, 'joint.typ.check.boltTensionShear', pull, cp.tensionBeside(d, i.bolts.grade, 'included', v) ?? 0, 'kN'));
    if (pull > LOOSE) out.push(row('2π·Fy·t²/4', 'bim.steel.check.webPull', pull, (cp.yielding * (i.web.end === null ? 2 : 1) * Math.PI * i.web.Fy * i.web.t ** 2) / 4000, 'kN'));
    const weak = (cp.yielding * cp.plate.Fy * b * t * t) / 4e6, strong = cp.yielding * flatBending({ d: b, t, L: reach, Fy: cp.plate.Fy }), axial = (cp.yielding * cp.plate.Fy * b * t) / 1000;
    out.push(row('F.11', 'bim.steel.check.cleatBending', across / weak + within / strong + N / axial, 1, ''));
    const q = Math.hypot(N / (2 * b) + (1000 * across) / (t * b) + (3000 * within) / (b * b), l.slope / (2 * b), l.along / (2 * b));
    out.push(...weldRows({ leg: i.leg, length: b, runs: 2, thicker: Math.max(i.host.tf, t), thinner: Math.min(i.host.tf, t), demand: 2 * b * q, label: 'joint.typ.check.weld', code: i.code }));
    const lifted = Math.max(0, l.up) + (3000 * Math.abs(within)) / b;
    if (lifted > LOOSE) out.push(row(cp.clause.flangeBending, 'bim.steel.check.hostFlange', lifted, flangeLocalBending(i.host.tf / 10, i.host.Fy, i.code) * (i.host.nearEnd ? 0.5 : 1), 'kN'));
    return out;
  });
  const worst = new Map<string, TypologyCheck>();
  for (const c of each.flat()) { const had = worst.get(c.labelKey); if (!had || !(c.ratio <= had.ratio)) worst.set(c.labelKey, c); }
  return { checks: [...worst.values()], unread: [...unread] };
}

export const holds = (d: SeatDesign): boolean => d.checks.every((c) => c.ratio <= 1 + 1e-9);

const PLATES = [6, 8, 10, 12, 16], BOLTS = [12, 16, 20], LEGS = [4, 5, 6, 8];
const next = (of: readonly number[], v: number) => of.find((x) => x > v);

/** The first cleat that holds from the lightest, or the one it stopped at; the bolts it may take and how deep they spread are the caller's (`room`, the height of the web they fit in). */
export function sizeSeat(start: Omit<SeatInput, 'bolts' | 'leg'> & { grade: BoltGrade; room: number }): { input: SeatInput; design: SeatDesign } {
  const at = (d: number, t: number, leg: number): SeatInput => ({ ...start, cleat: { ...start.cleat, t }, leg, bolts: { d, grade: start.grade, n: 2, pitch: Math.max(3 * d, start.room - 4 * d) } });
  let input = at(12, 6, 4), design = designSeat(input);
  for (let k = 0; k < 24 && !holds(design); k++) {
    const over = new Set(design.checks.filter((c) => c.ratio > 1 + 1e-9).map((c) => c.labelKey)), d = next(BOLTS, input.bolts.d), t = next(PLATES, input.cleat.t), leg = next(LEGS, input.leg);
    if ((over.has('joint.typ.check.boltShear') || over.has('bim.steel.check.webBearing') || over.has('joint.typ.check.boltTensionShear')) && d && 7 * d <= start.room) input = at(d, input.cleat.t, input.leg);
    else if ((over.has('bim.steel.check.cleatBending') || over.has('bim.steel.check.cleatBearing')) && t) input = at(input.bolts.d, t, input.leg);
    else if ((over.has('joint.typ.check.weld') || over.has('joint.typ.check.weldMin')) && leg) input = at(input.bolts.d, input.cleat.t, leg);
    else break;
    design = designSeat(input);
  }
  return { input, design };
}
