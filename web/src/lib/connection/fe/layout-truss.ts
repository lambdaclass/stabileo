/**
 * Members laid on plates and on each other: the gusset of a truss node, in the plane of the
 * members that meet there, and one member lying on a wall of another. A member is moved square to
 * the plane it lies in until its wall sits on the face it is joined to, as it is detailed; its
 * forces stay those of the frame, so what that offset adds shows in the balance of the joint.
 */
import { gussetLayout } from '../typology/gusset';
import { sizingBolts, type LapConnection, type TrussNodeConnection } from '../../joint-study/connections';
import { MM, add, bolt, cross, depthOf, dot, lapSeam, neg, outOf, scale, seam, splitClear, sub, supportFace, unit, sameRun, type Draft, type FeJointMember } from './layout-kit';
import { reach, turned, wallPlanes, type WallPlane } from './walls';
import type { FeMemberInput, Vec3 } from './types';

const GAP = 0.015;
const EDGE = 0.03;
const IN_PLANE = 0.17;

type Point = [number, number];

const dot2 = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];

/** Points closer than this are one, so edges that are straight are not broken by rounding. */
const SNAP = 1e-7;

function hull(points: Point[]): Point[] {
  const snap = (v: number) => Math.round(v / SNAP) * SNAP;
  const p = points.map(([x, y]): Point => [snap(x), snap(y)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const q of list) {
      while (out.length >= 2 && turn(out[out.length - 2]!, out[out.length - 1]!, q) <= 1e-12) out.pop();
      out.push(q);
    }
    return out;
  };
  const lower = half(p), upper = half([...p].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** An outline with no points on top of each other or in line, turning anticlockwise. */
function tidy(polygon: Point[]): Point[] {
  let p = polygon.filter((q, i) => Math.hypot(q[0] - polygon[(i + 1) % polygon.length]![0], q[1] - polygon[(i + 1) % polygon.length]![1]) > 1e-3);
  p = p.filter((q, i) => {
    const a = p[(i + p.length - 1) % p.length]!, b = p[(i + 1) % p.length]!;
    return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 1e-7;
  });
  const area = p.reduce((sum, q, i) => sum + q[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * q[1], 0);
  return area < 0 ? p.reverse() : p;
}

function clip(polygon: Point[], ka: number, kb: number, limit: number): Point[] {
  const side = (q: Point) => ka * q[0] + kb * q[1] - limit;
  const out: Point[] = [];
  polygon.forEach((q, i) => {
    const r = polygon[(i + 1) % polygon.length]!;
    const sq = side(q), sr = side(r);
    if (sq >= 0) out.push(q);
    if ((sq > 0 && sr < 0) || (sq < 0 && sr > 0)) {
      const t = sq / (sq - sr);
      out.push([q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1])]);
    }
  });
  return out;
}

/** `members` that go on through the joint as the same member as `m`, with `m`. */
export const runOf = (d: Draft, m: FeJointMember) => d.spec.members.filter((o) => o === m || sameRun(o, m));

/** A stub of `m` from `offset` along it, its axis moved by `shift`. */
export const moved = (d: Draft, m: FeJointMember, offset: number, length: number, shift: Vec3): FeMemberInput => ({ ...d.member(m, offset, length), node: add(add(d.spec.origin, shift), m.eccentric ?? [0, 0, 0]) });

/** The plane two of the directions given span best: its unit normal, or null when they are all in line. */
function planeOf(dirs: Vec3[]): Vec3 | null {
  let best: Vec3 | null = null, size = 0;
  for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) {
    const c = cross(dirs[i]!, dirs[j]!), k = Math.hypot(...c);
    if (k > size) { size = k; best = c; }
  }
  return best && size > 0.2 ? unit(best) : null;
}


const posed = (d: Draft, m: FeJointMember) => ({ section: m.section, axes: d.axesOf(m) });

/** Whether a member may be turned about its axis to lie on a plate: an angle, a tee or a flat. An I, a channel or a box stands as the model has it. */
export const turnable = (m: FeJointMember) => ['angle', 'tee', 'flat'].includes(m.section!.shape);

/** The members of each draft whose turn a connection has already decided. */
const settled = new WeakMap<Draft, Set<number>>();

/** Keep the members' turn as it is from here on. */
export function settle(d: Draft, members: readonly FeJointMember[]): void {
  if (!settled.has(d)) settled.set(d, new Set());
  for (const m of members) settled.get(d)!.add(m.id);
}

/**
 * The wall of `m` that lies, or can be turned about the member's axis to lie, square to `n`, with
 * its bare face towards `n` when `bareTowards` says so: the turn is the smallest that does it, and
 * the member keeps it. Null when the member runs too far out of the plane square to `n`.
 */
export function sit(d: Draft, m: FeJointMember, n: Vec3, bareTowards: 1 | -1 | 0, pick: (w: WallPlane) => boolean = () => true): WallPlane | null {
  const u = d.axesOf(m)[0];
  if (Math.abs(dot(u, n)) > IN_PLANE) return null;
  const np = unit(sub(n, scale(u, dot(u, n))));
  let best: { name: string; from: Vec3; to: Vec3; cos: number } | null = null;
  for (const w of wallPlanes(posed(d, m), d.spec.origin)) {
    if (!pick(w)) continue;
    const targets: Vec3[] = bareTowards === 0 || w.bare === 0 ? [np, neg(np)] : [scale(np, bareTowards * w.bare)];
    for (const to of targets) {
      const cos = dot(w.normal, to);
      if (!best || cos > best.cos) best = { name: w.name, from: w.normal, to, cos };
    }
  }
  if (!best) return null;
  if ((settled.get(d)?.has(m.id) || !turnable(m)) && best.cos < 0.99) return null;
  if (best.cos < 1 - 1e-9 && !settled.get(d)?.has(m.id)) for (const o of runOf(d, m)) d.turnedAxes.set(o.id, turned(d.axesOf(o), best.from, best.to));
  if (!settled.has(d)) settled.set(d, new Set());
  for (const o of runOf(d, m)) settled.get(d)!.add(o.id);
  return wallPlanes(posed(d, m), d.spec.origin).find((w) => w.name === best!.name) ?? null;
}

/** Where a wall lies along `n`, from the joint. */
const level = (w: WallPlane, origin: Vec3, n: Vec3) => dot(sub(w.middle, origin), n);

/**
 * How far along `u` from the node a member must start to stand `clear` off the axis of another
 * along `axis`, which passes `eccentric` off the node or through it.
 */
function clearOf(u: Vec3, axis: Vec3, eccentric: Vec3 | undefined, clear: number): number {
  const w = sub(u, scale(axis, dot(u, axis)));
  if (!eccentric) return dot(u, axis) < -0.5 ? 0 : clear / Math.max(0.2, Math.hypot(...w));
  const ww = dot(w, w);
  if (ww < 1e-6) return 0;
  const e = sub(eccentric, scale(axis, dot(eccentric, axis)));
  const b = dot(w, e), disc = b * b - ww * (dot(e, e) - clear * clear);
  return disc <= 0 ? 0 : Math.max(0, (b + Math.sqrt(disc)) / ww);
}

/**
 * The chord a truss node's carrier meets at an apex: a member it holds, neither a brace nor pinned,
 * that leaves the joint against the carrier while the carrier ends there. Null at any other node.
 */
export function apexPartner(d: Draft, c: TrussNodeConnection): FeJointMember | null {
  const carrier = d.of(c.to);
  if (!carrier?.section || runOf(d, carrier).length > 1) return null;
  return c.members.map((x) => d.of(x.id)).find((m): m is FeJointMember => !!m?.section && !m.pinned && m.kind !== 'brace' && dot(outOf(m), outOf(carrier)) < -0.5) ?? null;
}

/** How far apart the cut ends of the two chords of an apex stand, each held by the gusset alone. */
const APEX_GAP = 0.01;

/** Cut the two chords of an apex at their bisector, `APEX_GAP` apart, before any part is laid on them. */
export function cutApex(d: Draft, c: TrussNodeConnection): void {
  const carrier = d.of(c.to), partner = apexPartner(d, c);
  if (!carrier || !partner) return;
  for (const [a, b] of [[carrier, partner], [partner, carrier]] as const) {
    const normal = unit(sub(outOf(a), outOf(b)));
    d.cuts.set(a.id, [add(d.spec.origin, normal, APEX_GAP / 2), normal]);
  }
}

export function layTrussNode(d: Draft, c: TrussNodeConnection): string | null {
  const { spec } = d, origin = spec.origin;
  const carrier = d.of(c.to);
  if (!carrier?.section) return 'jointFe.unsupported.support';
  const webs = c.members.map((x) => ({ m: d.of(x.id), join: x.join }));
  for (const w of webs) if (!w.m?.section || w.m === carrier) return 'jointFe.unsupported.section';
  const n = planeOf([outOf(carrier), ...webs.map((w) => outOf(w.m!))]);
  if (!n) return 'jointFe.unsupported.trussPlane';
  const t = c.plateT * MM;
  const partner = apexPartner(d, c);

  const faces = webs.map((w) => supportFace(carrier, outOf(w.m!)));
  const fixed = !!settled.get(d)?.has(carrier.id);
  const facing = !turnable(carrier) && faces.every((f) => f && Math.abs(dot(f.normal, n)) < 0.1);
  let lapWall = Math.abs(dot(outOf(carrier), n)) < IN_PLANE && !facing ? sit(d, carrier, n, 0, (w) => w.bare !== 0) ?? undefined : undefined;
  const faceMode = !lapWall && facing;
  if (!lapWall && !faceMode) return 'jointFe.unsupported.trussCarrier';

  if (lapWall) {
    const inPlane = (u: Vec3) => sub(u, scale(outOf(carrier), dot(u, outOf(carrier))));
    const towards = webs.reduce<Vec3>((sum, w) => add(sum, unit(inPlane(outOf(w.m!)))), [0, 0, 0]);
    if (dot(sub(lapWall.middle, origin), towards) < -1e-9 && !fixed) {
      if (turnable(carrier)) {
        const axes = d.axesOf(carrier);
        for (const o of runOf(d, carrier)) d.turnedAxes.set(o.id, turned(d.axesOf(o), axes[1], neg(axes[1])));
        lapWall = sit(d, carrier, n, 0, (w) => w.bare !== 0) ?? undefined;
      } else lapWall = sit(d, carrier, n, 0, (w) => w.bare !== 0 && dot(sub(w.middle, origin), towards) >= -1e-9) ?? undefined;
      if (!lapWall) return 'jointFe.unsupported.trussCarrier';
    }
  }
  const laidAt = d.members.find((x) => x.id === `m${carrier.id}`)?.node;
  if (lapWall && laidAt) lapWall = { ...lapWall, middle: add(lapWall.middle, sub(laidAt, origin)) };
  const carrierSide = lapWall ? lapWall.bare * Math.sign(dot(lapWall.normal, n) || 1) : 1;
  const plane = lapWall ? level(lapWall, origin, n) + carrierSide * (lapWall.thickness / 2 + t / 2) : 0;
  const centre = add(origin, n, plane);
  const e1 = unit(Math.abs(dot(outOf(carrier), n)) < IN_PLANE ? outOf(carrier) : cross(n, [0, 0, 1]).every((v) => Math.abs(v) < 1e-9) ? [1, 0, 0] : cross(n, [0, 0, 1]));
  const e2 = cross(n, e1);
  const flat = (p: Vec3): Point => [dot(sub(p, centre), e1), dot(sub(p, centre), e2)];
  const points: Point[] = [];
  const gusset = d.name(c, 'gusset');

  type Placed = { k: number; m: FeJointMember; u: Vec3; wall: WallPlane; side: number; shift: Vec3; start: number; half: number; join: TrussNodeConnection['members'][number]['join'] };
  const placed: Placed[] = [];
  for (const [k, w] of webs.entries()) {
    const m = w.m!, u = outOf(m);
    if (Math.abs(dot(u, n)) > IN_PLANE) return `jointFe.unsupported.outOfPlane:${m.id}`;
    const lies = (x: WallPlane) => x.bare !== 0 || m.section!.shape === 'flat';
    const wall = sit(d, m, scale(n, carrierSide), 1, lies) ?? sit(d, m, n, 0, lies);
    if (!wall) return `jointFe.unsupported.noWallInPlane:${m.id}`;
    const side = wall.bare === 0 ? carrierSide : wall.bare * Math.sign(dot(wall.normal, n) || 1);
    const target = plane - side * (t / 2 + wall.thickness / 2);
    const shift = scale(n, target - level(wall, origin, n));
    const across = unit(cross(n, u));
    const half = Math.max(reach(posed(d, m), across), reach(posed(d, m), neg(across)));
    const face = faces[k];
    let start: number;
    if (m === partner) start = GAP;
    else if (faceMode && face) {
      const along = Math.max(0.2, dot(face.normal, u));
      start = (face.distance + GAP) / along + (half * Math.sqrt(Math.max(0, 1 - along * along))) / along;
    } else {
      const v = unit(sub(u, scale(e1, dot(u, e1))));
      const off = Math.hypot(...v) > 1e-9 ? v : e2;
      const sin = Math.max(0.2, Math.abs(dot(u, off)));
      start = (reach(posed(d, carrier), off) + GAP) / sin + (half * Math.abs(dot(u, e1))) / sin;
    }
    placed.push({ k, m, u, wall, side, shift, start, half, join: w.join });
  }
  const onPlate = new Set(placed.map((p) => p.m));
  const carried = new Set(runOf(d, carrier));
  for (const p of placed) for (const q of spec.members) {
    if (q === p.m || carried.has(q) || !q.section) continue;
    const mate = placed.find((x) => x.m === q);
    if (mate && mate.side !== p.side) continue;
    const other = onPlate.has(q) ? mate!.half : depthOf(q.section) / 2;
    p.start = Math.max(p.start, clearOf(p.u, outOf(q), q.eccentric, p.half + other + GAP));
  }
  for (const { k, m, u, wall, side, shift, start, join } of placed) {
    const fastened = sizingBolts(join);
    const { pitch, le, L } = gussetLayout({ boltD: fastened.d, rows: fastened.rows });
    const end = start + (2 * le + L) * MM;
    const mid = add(wall.middle, shift);
    const edge = scale(wall.across, wall.width / 2 + EDGE);
    for (const s of [start - EDGE, end]) for (const sgn of [1, -1]) points.push(flat(add(add(mid, u, s), edge, sgn)));
    if (join.by === 'bolts') {
      if (wall.width / 2 < 1.25 * join.d * MM) return `jointFe.unsupported.boltEdge:${m.id}`;
      for (let r = 0; r < join.rows; r++) d.bolts.push(bolt(d.name(c, `b${k}${r}`), add(mid, u, start + (le + r * pitch) * MM), scale(n, side), join.d, join.grade));
    } else {
      d.seams.push(lapSeam(`m${m.id}/${wall.name}`, gusset, join));
    }
    if (m === partner) { const [at, normal] = d.cuts.get(m.id)!; d.members.push({ ...moved(d, m, 0, end + 1.5 * depthOf(m.section!), shift), cut: [add(at, shift), normal] }); }
    else d.members.push({ ...moved(d, m, start, end - start + 1.5 * depthOf(m.section!), shift), ...(m.pinned ? { rotationsHeld: true } : {}) });
  }

  const carriers = runOf(d, carrier);
  const under = lapWall ? d.seated.filter((x) => carriers.some((o) => o.id === x.on) && x.wall === lapWall!.name && dot(x.up, scale(n, carrierSide)) > 0.9) : [];
  for (const x of under) {
    for (const p of x.corners) points.push(flat(p));
    for (const [k, part] of d.members.entries()) if (x.parts.includes(part.id)) d.members[k] = { ...part, node: add(part.node, x.up, t) };
    for (const [k, b] of d.bolts.entries()) if (x.bolts.includes(b.id)) d.bolts[k] = { ...b, position: add(b.position, x.up, t) };
    const foot = d.seams.findIndex((s) => s.part === x.foot);
    if (foot >= 0) {
      const weld = { ...d.seams[foot]!, to: gusset };
      for (let k = d.seams.length - 1; k >= 0; k--) if (d.seams[k]!.part === x.foot) d.seams.splice(k, 1);
      d.seams.push(weld);
    }
  }
  const shelf = under.length ? (() => { const at = under.flatMap((x) => x.corners.map((p) => flat(p)[0])); return [Math.min(...at), Math.max(...at)] as const; })() : null;
  if (lapWall) {
    const along = points.map((p) => p[0]);
    const lo = Math.min(...along), hi = Math.max(...along);
    const half = scale(lapWall.across, lapWall.width / 2);
    for (const s of [lo, hi]) for (const sgn of [1, -1]) points.push(flat(add(add(lapWall.middle, e1, s), half, sgn)));
    if (c.carrierJoin.by === 'bolts') {
      const { d: boltD, grade, rows } = c.carrierJoin;
      let from = partner ? Math.max(lo, 1.5 * boltD * MM) : lo, until = hi;
      const stubs = d.members.filter((x) => carriers.some((o) => x.id === `m${o.id}`));
      if (stubs.length) {
        const ends = stubs.flatMap((x) => {
          const axis = x.end === 'start' ? x.axes[0] : neg(x.axes[0]);
          return [x.offset, x.offset + x.length].map((k) => flat(add(x.node, axis, k))[0]);
        });
        const first = Math.min(...ends) + boltD * MM, last = Math.max(...ends) - boltD * MM, need = rows * 3 * boltD * MM;
        from = Math.max(lo, first);
        until = Math.max(Math.min(hi, last), Math.min(from + need, last));
        if (until - from < 3 * boltD * MM) return 'jointFe.unsupported.trussCarrier';
        for (const s of [from - 1.5 * boltD * MM, until + 1.5 * boltD * MM]) for (const sgn of [1, -1]) points.push(flat(add(add(lapWall.middle, e1, s), half, sgn)));
      }
      if (shelf && from < shelf[1] && until > shelf[0]) {
        const need = rows * 3 * boltD * MM, before = shelf[0] - from, after = until - shelf[1];
        if (after >= before) { from = shelf[1]; until = Math.max(until, from + need); }
        else { until = shelf[0]; from = Math.min(from, until - need); }
        for (const s of [from - 1.5 * boltD * MM, until + 1.5 * boltD * MM]) for (const sgn of [1, -1]) points.push(flat(add(add(lapWall.middle, e1, s), half, sgn)));
      }
      if (until - from < rows * 3 * boltD * MM) {
        until = from + rows * 3 * boltD * MM;
        for (const s of [from - 1.5 * boltD * MM, until + 1.5 * boltD * MM]) for (const sgn of [1, -1]) points.push(flat(add(add(lapWall.middle, e1, s), half, sgn)));
      }
      const span = until - from - 2 * 1.5 * boltD * MM;
      for (let r = 0; r < rows; r++) {
        const s = rows === 1 ? (from + until) / 2 : from + 1.5 * boltD * MM + (span * r) / (rows - 1);
        d.bolts.push(bolt(d.name(c, `c${r}`), add(lapWall.middle, e1, s), scale(n, carrierSide), boltD, grade));
      }
      for (const o of carriers) d.seams.push({ part: gusset, to: `m${o.id}`, kind: 'none' });
    } else {
      for (const o of carriers) d.seams.push(lapSeam(gusset, `m${o.id}/${lapWall.name}`, c.carrierJoin));
    }
  }
  let outline = hull(points);
  const mate = partner && lapWall ? placed.find((p) => p.m === partner) : undefined;
  if (mate && lapWall) {
    const along = (u: Vec3): Point => { const p: Point = [dot(u, e1), dot(u, e2)], k = Math.hypot(...p); return [p[0] / k, p[1] / k]; };
    const ridge = (wall: WallPlane, middle: Vec3, own: Point, other: Point) => {
      const inner = dot2(other, own), raw: Point = [other[0] - inner * own[0], other[1] - inner * own[1]], k = Math.hypot(...raw);
      if (k < 1e-6) return;
      const out: Point = [-raw[0] / k, -raw[1] / k];
      const edge = dot2(flat(middle), out) + (wall.width / 2) * Math.abs(dot2(along(wall.across), out));
      outline = clip(outline, -out[0], -out[1], -edge - 1e-9);
    };
    const c = along(outOf(carrier)), p = along(mate.u);
    ridge(lapWall, lapWall.middle, c, p);
    ridge(mate.wall, add(mate.wall.middle, mate.shift), p, c);
  }
  if (faceMode) {
    const cuts: { ka: number; kb: number; limit: number; welded: FeJointMember[] }[] = [];
    const first = faces[0]!;
    cuts.push({ ka: dot(first.normal, e1), kb: dot(first.normal, e2), limit: first.distance - dot(sub(centre, origin), first.normal), welded: carriers });
    for (const q of spec.members) {
      if (carried.has(q) || onPlate.has(q) || !q.section || Math.abs(dot(outOf(q), n)) > IN_PLANE) continue;
      const toward = webs.map((w) => supportFace(q, outOf(w.m!))).find((f) => f && Math.abs(dot(f.normal, n)) < 0.1);
      if (toward) cuts.push({ ka: dot(toward.normal, e1), kb: dot(toward.normal, e2), limit: toward.distance - dot(sub(centre, origin), toward.normal), welded: runOf(d, q) });
    }
    const reaches = [...points];
    for (const cut of cuts) for (const p of reaches) {
      const off = cut.ka * p[0] + cut.kb * p[1] - cut.limit;
      points.push([p[0] - off * cut.ka, p[1] - off * cut.kb]);
    }
    if (cuts.length > 1) {
      const [a, b] = cuts as [typeof cuts[0], typeof cuts[0]];
      const det = a.ka * b.kb - a.kb * b.ka;
      if (Math.abs(det) > 1e-6) points.push([(a.limit * b.kb - a.kb * b.limit) / det, (a.ka * b.limit - a.limit * b.ka) / det]);
    }
    outline = hull(points);
    for (const cut of cuts) {
      outline = clip(outline, cut.ka, cut.kb, cut.limit - 1e-9);
      for (const o of cut.welded) d.seams.push(seam(gusset, `m${o.id}`, c.carrierWeld));
    }
  }
  outline = tidy(outline);
  if (outline.length < 3) return 'jointFe.unsupported.support';
  d.plates.push({ id: gusset, origin: centre, u: e1, v: e2, outline, thickness: t, steel: d.plateSteel });
  for (const q of spec.members) if (q.section && !onPlate.has(q) && !carried.has(q) && !(faceMode && d.seams.some((x) => x.part === gusset && x.to === `m${q.id}`))) d.seams.push({ part: gusset, to: `m${q.id}`, kind: 'none' });
  for (const x of d.members) if (!/^m\d+$/.test(x.id) && !under.some((y) => y.foot && y.parts.includes(x.id))) d.seams.push({ part: gusset, to: x.id, kind: 'none' });
  d.carry(...carriers);
  return null;
}

/** Member `c.member` lying on a wall of `c.to`, bolted through both where their middle lines cross, or welded round. */
export function layLap(d: Draft, c: LapConnection): string | null {
  const { spec } = d, origin = spec.origin;
  const m = d.of(c.member), to = d.of(c.to);
  if (!m?.section || !to?.section || m === to) return 'jointFe.unsupported.support';
  let best: { mine: WallPlane; host: WallPlane; shift: number } | null = null;
  for (const host of wallPlanes(posed(d, to), origin)) {
    if (host.bare === 0) continue;
    const n = scale(host.normal, host.bare);
    const saved = d.turnedAxes.get(m.id);
    const mine = sit(d, m, n, -1);
    if (!mine) { if (saved) d.turnedAxes.set(m.id, saved); else d.turnedAxes.delete(m.id); continue; }
    const target = dot(sub(host.middle, origin), n) + host.thickness / 2 + mine.thickness / 2;
    const shift = target - dot(sub(mine.middle, origin), n);
    const overlap = Math.abs(dot(sub(add(mine.middle, n, shift), host.middle), host.across)) <= host.width / 2 + mine.width / 2;
    if (overlap && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { mine, host, shift };
    else if (saved) d.turnedAxes.set(m.id, saved); else d.turnedAxes.delete(m.id);
  }
  if (best) sit(d, m, scale(best.host.normal, best.host.bare), -1);
  if (!best) return 'jointFe.unsupported.noLap';
  const n = scale(best.host.normal, best.host.bare);
  const shift = scale(n, best.shift);
  const u = outOf(m), mid = add(best.mine.middle, shift);
  const v = best.host.across;
  const ua = dot(u, v), base = dot(sub(mid, best.host.middle), v);
  const cross0 = Math.abs(ua) > 0.05 ? -base / ua : 0;
  const reachHost = best.host.width / 2;
  if (c.join.by === 'bolts') {
    const { d: boltD, grade, rows } = c.join, pitch = 3 * boltD * MM;
    if (best.mine.width / 2 < 1.25 * boltD * MM || reachHost < 1.25 * boltD * MM) return 'jointFe.unsupported.boltEdge';
    for (let r = 0; r < rows; r++) d.bolts.push(bolt(d.name(c, `b${r}`), add(mid, u, cross0 + (r - (rows - 1) / 2) * pitch), neg(n), boltD, grade));
  } else {
    d.seams.push(lapSeam(`m${m.id}/${best.mine.name}`, `m${to.id}/${best.host.name}`, c.join));
  }
  const run = runOf(d, m);
  const span = (sizingBolts(c.join).rows + 1) * 3 * sizingBolts(c.join).d * MM;
  const behind = Math.max(reachHost / Math.max(0.2, Math.abs(ua) || 1), span / 2) + EDGE;
  const free = c.join.by === 'bolts' && c.join.rows === 1 ? { rotationsHeld: true } : {};
  if (run.length > 1) {
    const [a, b] = run as [FeJointMember, FeJointMember];
    const split = splitClear(d.bolts, origin, outOf(a));
    d.members.push({ ...moved(d, a, split, behind - split + 1.5 * depthOf(a.section!), shift), ...free }, { ...moved(d, b, -split, behind + split + 1.5 * depthOf(b.section!), shift), ...free });
  } else {
    d.members.push({ ...moved(d, m, cross0 - behind, 2 * behind + 1.5 * depthOf(m.section!), shift), ...free });
  }
  d.carry(...runOf(d, to));
  return null;
}
