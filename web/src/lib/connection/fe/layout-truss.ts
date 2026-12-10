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


/**
 * A plane's normal turned away from the members that leave the joint out of it, so the bars go on
 * the face of the gusset clear of them; as it is when they tell no side. A normal from in-plane
 * directions alone turns over in a mirrored joint, and this one turns with the mirror.
 */
function faced(members: readonly FeJointMember[], n: Vec3 | null): Vec3 | null {
  if (!n) return null;
  const out = members.filter((q) => q.section && Math.abs(dot(outOf(q), n)) > IN_PLANE).reduce<Vec3>((sum, q) => add(sum, outOf(q)), [0, 0, 0]);
  const k = dot(out, n);
  return Math.abs(k) > 1e-3 && k > 0 ? neg(n) : n;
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
 * its bare face towards `n` when `bareTowards` says so, and the member keeps the turn. Of the ways
 * to lay it, the one `rank` puts first, as the member stands once turned; between ways it does not
 * tell apart, the smallest turn. Null when the member runs too far out of the plane square to `n`.
 */
export function sit(d: Draft, m: FeJointMember, n: Vec3, bareTowards: 1 | -1 | 0, pick: (w: WallPlane) => boolean = () => true, rank?: (w: WallPlane) => number): WallPlane | null {
  const u = d.axesOf(m)[0];
  if (Math.abs(dot(u, n)) > IN_PLANE) return null;
  const np = unit(sub(n, scale(u, dot(u, n))));
  const ways: { name: string; from: Vec3; to: Vec3; cos: number; score: number }[] = [];
  const free = turnable(m) && !settled.get(d)?.has(m.id);
  for (const w of wallPlanes(posed(d, m), d.spec.origin)) {
    if (!pick(w)) continue;
    const targets: Vec3[] = bareTowards === 0 || w.bare === 0 ? [np, neg(np)] : [scale(np, bareTowards * w.bare)];
    for (const to of targets) {
      const laid = rank && free ? wallPlanes({ section: m.section, axes: turned(d.axesOf(m), w.normal, to) }, d.spec.origin).find((x) => x.name === w.name) : undefined;
      ways.push({ name: w.name, from: w.normal, to, cos: dot(w.normal, to), score: laid ? rank!(laid) : 0 });
    }
  }
  const top = Math.max(...ways.map((x) => x.score));
  const best = ways.filter((x) => x.score > top - 1e-6).reduce<(typeof ways)[number] | null>((a, x) => (!a || x.cos > a.cos ? x : a), null);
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
export function apexMate(members: readonly FeJointMember[], c: Pick<TrussNodeConnection, 'to' | 'members'>): FeJointMember | null {
  const carrier = members.find((m) => m.id === c.to);
  if (!carrier?.section || members.some((o) => o !== carrier && sameRun(o, carrier))) return null;
  return c.members.map((x) => members.find((m) => m.id === x.id)).find((m): m is FeJointMember => !!m?.section && !m.pinned && m.kind !== 'brace' && dot(outOf(m), outOf(carrier)) < -0.5) ?? null;
}

export const apexPartner = (d: Draft, c: TrussNodeConnection): FeJointMember | null => apexMate(d.spec.members, c);

/** Where along `dir` from `from` a member's cut at the apex lies; null when the member is not cut. */
function cutAlong(d: Draft, m: FeJointMember, from: Vec3, dir: Vec3): number | null {
  const cut = d.cuts.get(m.id);
  if (!cut) return null;
  const k = dot(dir, cut[1]);
  return Math.abs(k) < 1e-6 ? null : dot(sub(cut[0], from), cut[1]) / k;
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
  const n = faced(spec.members, planeOf([outOf(carrier), ...webs.map((w) => outOf(w.m!))]));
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

  /**
   * The chords a bar on the gusset must stand clear of: the carrier, and at an apex the chord it
   * meets as well, each with its direction in the plane and, where it is cut at the apex, the
   * normal of its cut towards it. Only a chord on the bar's side of the cut takes room from it.
   */
  const chords = [carrier, ...(partner && lapWall ? [partner] : [])].map((m) => {
    const u = outOf(m), dir = m === carrier ? e1 : unit(sub(u, scale(n, dot(u, n))));
    return { m, dir, cut: d.cuts.get(m.id)?.[1] ?? null };
  });
  const clearOfChord = (chord: (typeof chords)[number], u: Vec3, half: number) => {
    if (chord.cut && dot(u, chord.cut) < -0.5) return 0;
    const v = sub(u, scale(chord.dir, dot(u, chord.dir)));
    const off = Math.hypot(...v) > 1e-9 ? unit(v) : cross(n, chord.dir);
    const sin = Math.max(0.2, Math.abs(dot(u, off)));
    return (reach(posed(d, chord.m), off) + GAP) / sin + (half * Math.abs(dot(u, chord.dir))) / sin;
  };
  /**
   * Across a bar, the way its leg on the gusset reaches: towards the chord nearest it in the plane
   * (a chord that goes on through the node counts both ways), its other leg away; for a bar as near
   * to two, away from the other bars of the gusset. Mirrored bars are so laid mirrored. None when
   * neither tells.
   */
  const ways = [...chords.map((ch) => ch.dir), ...runOf(d, carrier).filter((o) => o !== carrier).map((o) => unit(sub(outOf(o), scale(n, dot(outOf(o), n)))))];
  const across = (u: Vec3, to: Vec3): Vec3 | null => { const w = sub(to, scale(u, dot(u, to))); return Math.hypot(...w) > 1e-6 ? unit(w) : null; };
  const nearestChord = (u: Vec3): Vec3 | null => {
    const near = ways.map((dir) => ({ dir, cos: dot(u, dir) })).sort((a, b) => b.cos - a.cos);
    if (near[0] && !(near[1] && near[0].cos - near[1].cos < 1e-3)) return across(u, near[0].dir);
    const others = webs.map((w) => outOf(w.m!)).filter((o) => Math.abs(dot(o, u)) < 1 - 1e-6).reduce<Vec3>((sum, o) => add(sum, o), [0, 0, 0]);
    const away = across(u, neg(others));
    return away && Math.hypot(...sub(others, scale(u, dot(u, others)))) > 1e-3 ? away : null;
  };
  /** Across a chord at an apex, the way to the bars of its gusset: its leg on the gusset reaches to them, as the carrier's does, its heel on the outer edge. */
  const towardsBars = (m: FeJointMember, u: Vec3): Vec3 | null => across(u, webs.filter((w) => w.m !== m).reduce<Vec3>((sum, w) => add(sum, unit(sub(outOf(w.m!), scale(u, dot(outOf(w.m!), u))))), [0, 0, 0]));
  type Placed = { k: number; m: FeJointMember; u: Vec3; wall: WallPlane; side: number; shift: Vec3; start: number; half: number; join: TrussNodeConnection['members'][number]['join'] };
  const placed: Placed[] = [];
  for (const [k, w] of webs.entries()) {
    const m = w.m!, u = outOf(m);
    if (Math.abs(dot(u, n)) > IN_PLANE) return `jointFe.unsupported.outOfPlane:${m.id}`;
    const lies = (x: WallPlane) => x.bare !== 0 || m.section!.shape === 'flat';
    const toChord = m === partner && lapWall ? towardsBars(m, u) : nearestChord(u);
    const rank = toChord ? (x: WallPlane) => dot(sub(x.middle, origin), toChord) : undefined;
    const wall = sit(d, m, scale(n, carrierSide), 1, lies, rank) ?? sit(d, m, n, 0, lies, rank);
    if (!wall) return `jointFe.unsupported.noWallInPlane:${m.id}`;
    const side = wall.bare === 0 ? carrierSide : wall.bare * Math.sign(dot(wall.normal, n) || 1);
    const target = plane - side * (t / 2 + wall.thickness / 2);
    const shift = scale(n, target - level(wall, origin, n));
    const across = unit(cross(n, u));
    const half = Math.max(reach(posed(d, m), across), reach(posed(d, m), neg(across)));
    const face = faces[k];
    let start: number;
    if (m === partner) start = lapWall ? cutAlong(d, m, wall.middle, u) ?? 0 : GAP;
    else if (faceMode && face) {
      const along = Math.max(0.2, dot(face.normal, u));
      start = (face.distance + GAP) / along + (half * Math.sqrt(Math.max(0, 1 - along * along))) / along;
    } else start = Math.max(...chords.map((chord) => clearOfChord(chord, u, half)));
    placed.push({ k, m, u, wall, side, shift, start, half, join: w.join });
  }
  const onPlate = new Set(placed.map((p) => p.m));
  const carried = new Set(runOf(d, carrier));
  const chordAt = (m: FeJointMember) => !!lapWall && m === partner;
  for (const p of placed) for (const q of spec.members) {
    if (q === p.m || carried.has(q) || !q.section || chordAt(p.m) || chordAt(q)) continue;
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
    const edge = scale(wall.across, wall.width / 2 + (chordAt(m) ? 0 : EDGE));
    for (const s of chordAt(m) ? [start, end] : [start - EDGE, end]) for (const sgn of [1, -1]) points.push(flat(add(add(mid, u, s), edge, sgn)));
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
    const wall = lapWall;
    const flush = (middle: Vec3, dir: Vec3, across: Vec3, width: number, at: number) => { for (const sgn of [1, -1]) points.push(flat(add(add(middle, dir, at), across, (sgn * width) / 2))); };
    const cutAt = cutAlong(d, carrier, wall.middle, e1);
    if (c.carrierJoin.by === 'bolts') {
      const { d: boltD, grade, rows } = c.carrierJoin;
      const { pitch, le } = gussetLayout({ boltD, rows });
      const length = (rows - 1) * pitch * MM, edge = le * MM;
      let low = cutAt === null ? -Infinity : cutAt + edge, high = Infinity;
      const stubs = d.members.filter((x) => carriers.some((o) => x.id === `m${o.id}`));
      if (stubs.length) {
        const ends = stubs.flatMap((x) => {
          const axis = x.end === 'start' ? x.axes[0] : neg(x.axes[0]);
          return [x.offset, x.offset + x.length].map((k) => dot(sub(add(x.node, axis, k), wall.middle), e1));
        });
        low = Math.max(low, Math.min(...ends) + boltD * MM);
        high = Math.max(...ends) - boltD * MM;
        if (high < low) return 'jointFe.unsupported.trussCarrier';
      }
      const within = (g: number) => g >= low - 1e-9 && g + length <= high + 1e-9;
      let first = high - low < length ? low : Math.min(Math.max(-length / 2, low), high - length);
      if (shelf) {
        const [a, b] = [shelf[0] - dot(sub(wall.middle, centre), e1), shelf[1] - dot(sub(wall.middle, centre), e1)];
        if (first - edge < b && first + length + edge > a) {
          const ways = [b + edge, a - edge - length].filter(within).sort((x, y) => Math.abs(x + length / 2) - Math.abs(y + length / 2));
          first = ways[0] ?? b + edge;
        }
      }
      for (const at of [first - edge, first + length + edge]) flush(wall.middle, e1, wall.across, wall.width, at);
      for (let r = 0; r < rows; r++) d.bolts.push(bolt(d.name(c, `c${r}`), add(wall.middle, e1, first + r * pitch * MM), scale(n, carrierSide), boltD, grade));
      for (const o of carriers) d.seams.push({ part: gusset, to: `m${o.id}`, kind: 'none' });
    } else {
      for (const o of carriers) d.seams.push(lapSeam(gusset, `m${o.id}/${wall.name}`, c.carrierJoin));
    }
    const band = (middle: Vec3, dir: Vec3, across: Vec3, width: number, from: number | null) => {
      const o = flat(middle), f: Point = [dot(dir, e1), dot(dir, e2)];
      const along = points.map((p) => dot2([p[0] - o[0], p[1] - o[1]], f));
      for (const at of [from ?? Math.min(...along), Math.max(...along)]) flush(middle, dir, across, width, at);
    };
    band(wall.middle, e1, wall.across, wall.width, cutAt === null ? null : partner ? cutAt - wall.width : cutAt);
    const mate = partner ? placed.find((p) => p.m === partner) : undefined;
    if (mate) band(add(mate.wall.middle, mate.shift), chords[1]!.dir, mate.wall.across, mate.wall.width, mate.start - mate.wall.width);
  }
  let outline = hull(points);
  const mate = partner && lapWall ? placed.find((p) => p.m === partner) : undefined;
  const ended = d.cuts.get(carrier.id);
  if (ended && !partner) {
    const [at, normal] = ended;
    outline = clip(outline, dot(e1, normal), dot(e2, normal), dot(sub(at, centre), normal) - 1e-9);
  }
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
