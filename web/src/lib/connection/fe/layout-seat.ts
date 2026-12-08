/**
 * A member that runs over another and rests on it, held by a short angle: one leg on the wall of
 * the carrier that faces up, the other on the member's web, on the side where nothing of the
 * member stands. A purlin on a truss chord or on a rafter. The seat passes shear and no moment:
 * the member keeps the turn of its far ends, as the rest of it, held elsewhere, keeps it.
 */
import { profileSection } from '../../joint-study/sections';
import { sizingBolts, type SeatConnection } from '../../joint-study/connections';
import { MM, add, bolt, cross, depthOf, dot, lapSeam, neg, outOf, scale, splitClear, sub, unit, type Draft, type FeJointMember } from './layout-kit';
import { moved, runOf, settle, turnable } from './layout-truss';
import { reach, turned, wallPlanes, type WallPlane } from './walls';
import type { Vec3 } from './types';

const EDGE = 0.03;
/** How far from square to the member a wall may lie and still be the one it rests on. */
const ALONG = 0.3;
/** The least upward slope of the wall a member rests on. */
const UPWARD = 0.5;
/** The most a member is turned about its axis, as a purlin is to stand square to a sloping roof: cos 25°. */
const SQUARE = Math.cos((25 * Math.PI) / 180);

const posed = (d: Draft, m: FeJointMember) => ({ section: m.section, axes: d.axesOf(m) });

export function laySeat(d: Draft, c: SeatConnection): string | null {
  const origin = d.spec.origin;
  const m = d.of(c.member), to = d.of(c.to);
  if (!m?.section || !to?.section || m === to) return 'jointFe.unsupported.support';
  const angle = profileSection(c.angle);
  if (!angle || angle.shape !== 'angle') return 'jointFe.unsupported.cleatAngle';
  const u = outOf(m);

  const upward = () => {
    let found: { wall: WallPlane; up: Vec3 } | null = null;
    for (const wall of wallPlanes(posed(d, to), origin)) {
      if (wall.bare === 0) continue;
      const up = scale(wall.normal, wall.bare);
      if (Math.abs(dot(up, u)) > ALONG || up[2] < UPWARD) continue;
      if (!found || dot(sub(wall.middle, origin), up) > dot(sub(found.wall.middle, origin), found.up)) found = { wall, up };
    }
    return found;
  };
  let host = upward();
  if (!host && turnable(to)) {
    const run = runOf(d, to), before = run.map((o) => d.axesOf(o));
    for (const quarter of [1, 2, 3]) {
      run.forEach((o, k) => {
        const a = before[k]!, toward = [a[2], neg(a[1]), neg(a[2])][quarter - 1]!;
        d.turnedAxes.set(o.id, turned(a, a[1], toward));
      });
      host = upward();
      if (host) break;
    }
    if (!host) run.forEach((o, k) => d.turnedAxes.set(o.id, before[k]!));
    else settle(d, run);
  }
  if (!host) return 'jointFe.unsupported.seatHost';
  const nh = host.up;
  const own = m.eccentric ? add(origin, m.eccentric) : origin;
  const webOf = () => wallPlanes(posed(d, m), own).filter((w) => w.bare !== 0 && Math.abs(dot(w.normal, nh)) < UPWARD).sort((a, b) => Math.abs(dot(a.normal, nh)) - Math.abs(dot(b.normal, nh)))[0];
  const first = webOf();
  if (!first) return 'jointFe.unsupported.seatWeb';
  const outward = scale(first.normal, first.bare), square = unit(sub(outward, scale(nh, dot(outward, nh))));
  if (dot(outward, square) < SQUARE) return 'jointFe.unsupported.seatWeb';
  if (dot(outward, square) < 1 - 1e-9) for (const o of runOf(d, m)) d.turnedAxes.set(o.id, turned(d.axesOf(o), outward, square));
  const web = webOf()!;
  const top = dot(sub(host.wall.middle, origin), nh) + host.wall.thickness / 2;
  const shift = scale(nh, top + reach(posed(d, m), neg(nh)) - dot(m.eccentric ?? [0, 0, 0], nh));
  const bareNormal = scale(web.normal, web.bare), wn = unit(sub(bareNormal, scale(nh, dot(bareNormal, nh))));
  const face = dot(sub(add(web.middle, shift), origin), wn) + web.thickness / 2;

  const ex = unit(cross(wn, nh));

  const ta = angle.t, upA = angle.h - ta / 2, outA = angle.b - ta / 2, area = (upA + outA) * ta;
  const cy = (outA * outA * ta) / (2 * area), cz = (upA * upA * ta) / (2 * area);
  const length = c.length !== null ? c.length * MM : Math.min(0.1, Math.floor((host.wall.width - 0.01) / 0.005) * 0.005);
  if (length < 0.04) return 'jointFe.unsupported.cleatLength';
  const along = dot(sub(host.wall.middle, origin), ex);
  const heel = add(add(add(origin, nh, top + ta / 2), wn, face + ta / 2), ex, along);
  const cut = d.cuts.get(to.id);
  if (cut && [heel, add(heel, wn, outA)].some((p) => dot(sub(p, cut[0]), cut[1]) < 0)) return 'jointFe.unsupported.seatHost';
  const id = d.name(c, 'seat');
  const firstBolt = d.bolts.length;
  d.members.push({ id, section: angle, steel: d.plateSteel, node: add(add(heel, wn, cy), nh, cz), axes: [ex, wn, nh], end: 'start', offset: -length / 2, length });

  const rowsAt = (count: number, boltD: number) => Array.from({ length: count }, (_, k) => (count === 1 ? 0 : -(length - 3 * boltD * MM) / 2 + (k * (length - 3 * boltD * MM)) / (count - 1)));
  const fits = (count: number, boltD: number) => length >= (count - 1) * 3 * boltD * MM + 3 * boltD * MM;
  if (c.supportJoin.by === 'bolts') {
    const { d: boltD, grade, rows } = c.supportJoin;
    if (!fits(rows, boltD) || outA / 2 < 1.25 * boltD * MM) return 'jointFe.unsupported.boltEdge';
    for (const [k, x] of rowsAt(rows, boltD).entries()) d.bolts.push(bolt(d.name(c, `s${k}`), add(add(heel, wn, ta / 2 + outA / 2), ex, x), neg(nh), boltD, grade));
  } else {
    for (const o of runOf(d, to)) d.seams.push(lapSeam(`${id}/foot`, `m${o.id}/${host.wall.name}`, c.supportJoin));
  }
  if (c.memberJoin.by === 'bolts') {
    const { d: boltD, grade, rows } = c.memberJoin;
    const spread = Math.abs(dot(web.across, nh)) * web.width / 2, middle = dot(sub(add(web.middle, shift), origin), nh);
    const stacked = !fits(rows, boltD);
    const levels = stacked ? Array.from({ length: rows }, (_, k) => ta + 1.5 * boltD * MM + k * 3 * boltD * MM) : [ta + (angle.h - ta) / 2];
    if (stacked && levels.at(-1)! > angle.h - 1.5 * boltD * MM + 1e-9) return 'jointFe.unsupported.boltEdge';
    if (top + Math.max(...levels) + 1.25 * boltD * MM > middle + spread || top + Math.min(...levels) - 1.25 * boltD * MM < middle - spread) return 'jointFe.unsupported.seatLeg';
    const places = stacked ? levels.map((level) => [level, 0] as const) : rowsAt(rows, boltD).map((x) => [levels[0]!, x] as const);
    for (const [k, [level, x]] of places.entries()) d.bolts.push(bolt(d.name(c, `w${k}`), add(add(add(origin, nh, top + level), wn, face + ta / 2), ex, along + x), neg(wn), boltD, grade));
  } else {
    d.seams.push(lapSeam(`${id}/leg`, `m${m.id}/${web.name}`, c.memberJoin));
  }

  const run = runOf(d, m);
  const span = Math.max(length, (sizingBolts(c.memberJoin).rows + 1) * 3 * sizingBolts(c.memberJoin).d * MM) / 2 + Math.abs(along);
  const behind = span + EDGE;
  if (run.length > 1) {
    const [a, b] = run as [FeJointMember, FeJointMember];
    const split = splitClear(d.bolts, origin, outOf(a));
    d.members.push({ ...moved(d, a, split, behind - split + 1.5 * depthOf(a.section!), shift), rotationsHeld: true }, { ...moved(d, b, -split, behind + split + 1.5 * depthOf(b.section!), shift), rotationsHeld: true });
  } else {
    d.members.push({ ...moved(d, m, -behind, 2 * behind + 1.5 * depthOf(m.section!), shift), rotationsHeld: true });
  }
  const ownAt = dot(sub(add(own, shift), origin), wn);
  const bands = [ownAt - reach(posed(d, m), neg(wn)), ownAt + reach(posed(d, m), wn), face, face + angle.b];
  const across = Math.max(length / 2, host.wall.width / 2);
  const corners = [Math.min(...bands), Math.max(...bands)].flatMap((w) => [-across, across].map((e) => add(add(add(origin, nh, top), wn, w), ex, along + e)));
  d.seated.push({ on: to.id, wall: host.wall.name, up: nh, parts: [id, ...run.map((o) => `m${o.id}`)], bolts: d.bolts.slice(firstBolt).map((b) => b.id), foot: c.supportJoin.by === 'weld' ? `${id}/foot` : null, corners });
  d.carry(...runOf(d, to));
  return null;
}
