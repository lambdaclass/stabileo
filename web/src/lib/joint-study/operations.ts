/**
 * Operations on a joint beyond its connections, applied once every connection has laid its plates
 * and before the members that carry the others are laid, so their stubs reach what the operations
 * add:
 * - a stiffener across a member at a distance from the node: for an I a pair of plates between
 *   its flanges, either side of the web or one of them, chamfered at the root; for a channel one
 *   on the side of its toes; for a box a diaphragm inside it;
 * - a doubler plate on the web of an I or a channel, lapped on one side or both and welded round;
 * - an opening, rectangular or round, in a plate of a connection;
 * - a plate of its own on any wall of any member: lying flat on the face, or standing on it along
 *   the member or across it, welded where it meets the wall;
 * - a trim of any plate the joint has laid by then, along a straight line, one side of it kept.
 * The engine welds a stiffener where its edges touch the member with the joint's fillet, or with
 * the one given.
 */
import { add, cross, depthOf, dot, lapSeam, outOf, scale, seam, sub, type Draft, type FeJointMember } from '../connection/fe/layout-kit';
import type { FeJointGeometry, Vec3 } from '../connection/fe/types';
import { wallPlanes } from '../connection/fe/walls';
import type { FeSection } from '../connection/fe/types';

const MM = 1e-3;
/** How far from the node an operation may lie, in depths of its member: the joint's region, not the member's span. */
const REACH = 5;

export type Operation =
  | { kind: 'stiffener'; id: number; member: number; at: number; thickness: number; sides: 'both' | 'positive' | 'negative'; chamfer: number; weld: number | null }
  | { kind: 'doubler'; id: number; member: number; at: number; length: number; thickness: number; sides: 'both' | 'positive' | 'negative'; weld: number }
  | { kind: 'opening'; id: number; part: string; shape: 'rectangle' | 'circle'; at: [number, number]; size: [number, number] }
  | {
    kind: 'plate'; id: number; member: number;
    /** The wall it stands or lies on, as the engine names the walls of the member's section. */
    wall: string;
    /** Its middle, mm: along the member from the node, and across the wall from the wall's middle. */
    at: number; across: number;
    /** Which face of the wall, along the wall's normal. */
    side: 1 | -1;
    /** Lying on the face, standing on it along the member, or standing on it across the member. */
    lay: 'flat' | 'along' | 'across';
    /** Along the member (across it for `across`), and out from the face or across the wall for `flat`, mm. */
    width: number; height: number; thickness: number;
    /** Leg of the fillet round it or at its foot, mm; null for the joint's. */
    weld: number | null;
  }
  | {
    kind: 'trim'; id: number; part: string;
    /** Two points of the line, mm, in the plate's own coordinates. */
    from: [number, number]; to: [number, number];
    /** The side kept: 1 on the left going from `from` to `to`, -1 on the right. */
    keep: 1 | -1;
  };

export type OperationKind = Operation['kind'];

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const positive = (x: unknown): x is number => finite(x) && x > 0;
const side = (x: unknown): 'both' | 'positive' | 'negative' => (x === 'positive' || x === 'negative' ? x : 'both');

/** An operation read back from a saved study, or null when it is not one. */
export function readOperation(raw: unknown): Operation | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || !Number.isInteger(o.id)) return null;
  const id = o.id as number;
  if (o.kind === 'stiffener' && Number.isInteger(o.member) && finite(o.at) && positive(o.thickness) && finite(o.chamfer) && (o.chamfer as number) >= 0)
    return { kind: 'stiffener', id, member: o.member as number, at: o.at, thickness: o.thickness, sides: side(o.sides), chamfer: o.chamfer as number, weld: positive(o.weld) ? o.weld : null };
  if (o.kind === 'doubler' && Number.isInteger(o.member) && finite(o.at) && positive(o.length) && positive(o.thickness) && positive(o.weld))
    return { kind: 'doubler', id, member: o.member as number, at: o.at, length: o.length, thickness: o.thickness, sides: side(o.sides), weld: o.weld };
  if (o.kind === 'plate' && Number.isInteger(o.member) && typeof o.wall === 'string' && finite(o.at) && finite(o.across) && positive(o.width) && positive(o.height) && positive(o.thickness))
    return { kind: 'plate', id, member: o.member as number, wall: o.wall, at: o.at, across: o.across, side: o.side === -1 ? -1 : 1, lay: o.lay === 'flat' || o.lay === 'across' ? o.lay : 'along', width: o.width, height: o.height, thickness: o.thickness, weld: positive(o.weld) ? o.weld : null };
  const from = o.from as unknown[], to = o.to as unknown[];
  if (o.kind === 'trim' && typeof o.part === 'string' && Array.isArray(from) && from.length === 2 && from.every(finite) && Array.isArray(to) && to.length === 2 && to.every(finite))
    return { kind: 'trim', id, part: o.part, from: [from[0] as number, from[1] as number], to: [to[0] as number, to[1] as number], keep: o.keep === -1 ? -1 : 1 };
  const at = o.at as unknown[], size = o.size as unknown[];
  if (o.kind === 'opening' && typeof o.part === 'string' && Array.isArray(at) && at.length === 2 && at.every(finite) && Array.isArray(size) && size.length === 2 && size.every(positive))
    return { kind: 'opening', id, part: o.part, shape: o.shape === 'circle' ? 'circle' : 'rectangle', at: [at[0] as number, at[1] as number], size: [size[0] as number, size[1] as number] };
  return null;
}

/** A new operation of a kind, with the values an engineer would start from. */
export function defaultOperation(kind: OperationKind, id: number, member: number, part = ''): Operation {
  switch (kind) {
    case 'stiffener': return { kind, id, member, at: 0, thickness: 10, sides: 'both', chamfer: 15, weld: null };
    case 'doubler': return { kind, id, member, at: 0, length: 300, thickness: 8, sides: 'positive', weld: 6 };
    case 'opening': return { kind, id, part, shape: 'circle', at: [0, 0], size: [30, 30] };
    case 'plate': return { kind, id, member, wall: part, at: 0, across: 0, side: 1, lay: 'along', width: 200, height: 120, thickness: 10, weld: null };
    case 'trim': return { kind, id, part, from: [0, 0], to: [100, 0], keep: 1 };
  }
}

/** The members an operation of a kind can go on: a stiffener on an I, a channel or a box; a doubler on the web of an I or a channel. */
export function takes(kind: 'stiffener' | 'doubler', s: FeSection | null): boolean {
  if (!s) return false;
  return kind === 'stiffener' ? s.shape === 'i' || s.shape === 'channel' || s.shape === 'box' : s.shape === 'i' || s.shape === 'channel';
}

/** Where a section's web stands across it, and how far it reaches either side, as the engine lays its walls (`section.rs`). */
function webOf(s: Extract<FeSection, { shape: 'i' | 'channel' }>): { y: number; reach: [number, number] } {
  if (s.shape === 'i') return { y: 0, reach: [-s.b / 2, s.b / 2] };
  const z = 0.5 * (s.h - s.tf), reach = s.b - 0.5 * s.tw;
  const back = -(2 * reach * s.tf * 0.5 * reach) / (2 * reach * s.tf + 2 * z * s.tw);
  return { y: back, reach: [back - s.tw / 2, back + reach] };
}

function chamfered(width: number, height: number, c: number): [number, number][] {
  if (!(c > 0) || 2 * c >= height || c >= width) return [[0, 0], [width, 0], [width, height], [0, height]];
  return [[c, 0], [width, 0], [width, height], [c, height], [0, height - c], [0, c]];
}

function polygon(shape: 'rectangle' | 'circle', at: [number, number], size: [number, number]): [number, number][] {
  const [cx, cy] = at, [w, h] = size;
  if (shape === 'rectangle') return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  return Array.from({ length: 24 }, (_, k) => { const a = (2 * Math.PI * k) / 24; return [cx + (w / 2) * Math.cos(a), cy + (w / 2) * Math.sin(a)] as [number, number]; });
}

const inside = (p: [number, number], loop: readonly [number, number][]) => {
  let within = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i]!, loop[j]!];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) within = !within;
  }
  return within;
};

type Flat = [number, number];

const area = (loop: readonly Flat[]) => loop.reduce((sum, q, i) => { const r = loop[(i + 1) % loop.length]!; return sum + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;

/** How far a point stands on the kept side of the line through `from` and `to`, negative on the side cut away; null for no line. */
function keptBy(from: Flat, to: Flat, keep: 1 | -1): ((p: Flat) => number) | null {
  const dx = to[0] - from[0], dy = to[1] - from[1], length = Math.hypot(dx, dy);
  if (length < 1e-3) return null;
  return (p) => (keep * (dx * (p[1] - from[1]) - dy * (p[0] - from[0]))) / length;
}

/** A corner closer to the line than this is on it, so the cut leaves no edge too short to mesh. */
const ON_LINE = 5e-4;

/**
 * An outline with what lies on the negative side of `side` cut away, or the key of why it cannot be:
 * the line misses the plate, takes it all, or crosses it more than once and would leave it in pieces.
 */
export function trimOutline(outline: readonly Flat[], side: (p: Flat) => number): Flat[] | string {
  const s = outline.map(side);
  const signs = s.filter((x) => Math.abs(x) > ON_LINE).map(Math.sign);
  if (!signs.some((x) => x < 0)) return 'jointStudy.operation.refused.trimMisses';
  if (!signs.some((x) => x > 0)) return 'jointStudy.operation.refused.trimAll';
  let changes = 0;
  for (let k = 0; k < signs.length; k++) if (signs[k] !== signs[(k + 1) % signs.length]) changes++;
  if (changes > 2) return 'jointStudy.operation.refused.trimSplits';
  const out: Flat[] = [];
  outline.forEach((q, i) => {
    const j = (i + 1) % outline.length, r = outline[j]!, sq = s[i]!, sr = s[j]!;
    if (sq >= -ON_LINE) out.push(q);
    if ((sq > ON_LINE && sr < -ON_LINE) || (sq < -ON_LINE && sr > ON_LINE)) {
      const t = sq / (sq - sr);
      out.push([q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1])]);
    }
  });
  const kept = out.filter((q, i) => Math.hypot(q[0] - out[(i + 1) % out.length]![0], q[1] - out[(i + 1) % out.length]![1]) > ON_LINE);
  if (kept.length < 3 || Math.abs(area(kept)) < 1e-3 * Math.abs(area(outline))) return 'jointStudy.operation.refused.trimAll';
  return kept;
}

/** A first line for a trim of a plate: its sharpest corner taken off, at most 20 mm along each edge, clear of a bolt at the least edge distance; mm. */
export function cornerTrim(outline: readonly Flat[]): { from: Flat; to: Flat; keep: 1 | -1 } | null {
  const turn = Math.sign(area(outline));
  let best: { k: number; cos: number } | null = null;
  outline.forEach((q, k) => {
    const a = outline[(k + outline.length - 1) % outline.length]!, b = outline[(k + 1) % outline.length]!;
    const e1: Flat = [a[0] - q[0], a[1] - q[1]], e2: Flat = [b[0] - q[0], b[1] - q[1]];
    const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
    if (l1 < 1e-6 || l2 < 1e-6 || turn * (e2[0] * e1[1] - e2[1] * e1[0]) <= 0) return;
    const cos = (e1[0] * e2[0] + e1[1] * e2[1]) / (l1 * l2);
    if (!best || cos > best.cos) best = { k, cos };
  });
  if (!best) return null;
  const k = (best as { k: number }).k, q = outline[k]!;
  const a = outline[(k + outline.length - 1) % outline.length]!, b = outline[(k + 1) % outline.length]!;
  const along = (p: Flat): Flat => {
    const l = Math.hypot(p[0] - q[0], p[1] - q[1]), c = Math.min(0.3 * l, 0.02) / l;
    return [Math.round((q[0] + c * (p[0] - q[0])) / MM), Math.round((q[1] + c * (p[1] - q[1])) / MM)];
  };
  const from = along(a), to = along(b);
  const left = keptBy([from[0] * MM, from[1] * MM], [to[0] * MM, to[1] * MM], 1);
  if (!left) return null;
  return { from, to, keep: left(q) < 0 ? 1 : -1 };
}

/** A plate cut along the line of a trim: refused where the line misses it, takes it all, leaves it in pieces, or runs through one of its openings or a bolt it holds. */
function layTrim(d: Draft, op: Extract<Operation, { kind: 'trim' }>): string | null {
  const plate = d.plates.find((p) => p.id === op.part);
  if (!plate) return 'jointStudy.operation.refused.trimNoPlate';
  const side = keptBy([op.from[0] * MM, op.from[1] * MM], [op.to[0] * MM, op.to[1] * MM], op.keep);
  if (!side) return 'jointStudy.operation.refused.trimLine';
  const outline = trimOutline(plate.outline, side);
  if (typeof outline === 'string') return outline;
  if ((plate.openings ?? []).some((hole) => hole.some((p) => side(p) < 1e-9))) return 'jointStudy.operation.refused.trimOpening';
  const n = cross(plate.u, plate.v);
  for (const b of d.bolts) {
    const axis = scale(b.direction, 1 / Math.hypot(...b.direction)), across = dot(axis, n);
    if (Math.abs(across) < 0.5) continue;
    const t = dot(sub(plate.origin, b.position), n) / across;
    if (Math.abs(t) > 0.1) continue;
    const r = sub(add(b.position, scale(axis, t)), plate.origin);
    const at: Flat = [dot(r, plate.u), dot(r, plate.v)];
    if (inside(at, plate.outline) && !(plate.openings ?? []).some((o) => inside(at, o)) && side(at) < b.holeDiameter / 2) return 'jointStudy.operation.refused.trimBolt';
  }
  plate.outline = outline;
  return null;
}

/** The id of each plate an operation lays, as the engine and the labels know it. */
export const operationPart = (op: Operation, half: 'a' | 'b' | '' = '') => `${op.kind}${op.id}${half}`;

/**
 * Lay the operations of a joint in `d`. A refusal is the key of the reason and the operation's id;
 * a member a connection has laid already must reach the place of a stiffener or a doubler on it,
 * and none lies farther from the node than five depths of its member.
 */
export function layOperations(d: Draft, members: readonly FeJointMember[], operations: readonly Operation[]): { refusedKey: string; operation: number } | null {
  for (const op of operations) {
    const refused = layOne(d, members, op);
    if (refused) return { refusedKey: refused, operation: op.id };
  }
  return null;
}

/** A plate of its own on a wall of a member, where the operation puts it. */
function layPlate(d: Draft, members: readonly FeJointMember[], op: Extract<Operation, { kind: 'plate' }>): string | null {
  const m = members.find((x) => x.id === op.member);
  if (!m?.section) return 'jointStudy.operation.refused.section';
  const axes = d.axesOf(m);
  const node = m.eccentric ? add(d.spec.origin, m.eccentric) : d.spec.origin;
  const wall = wallPlanes({ section: m.section, axes }, node).find((w) => w.name === op.wall);
  if (!wall) return 'jointStudy.operation.refused.wall';
  const out = outOf({ axes, end: m.end });
  const at = op.at * MM, across = op.across * MM, t = op.thickness * MM, width = op.width * MM, height = op.height * MM;
  if (Math.abs(at) + width / 2 > REACH * depthOf(m.section)) return 'jointStudy.operation.refused.beyond';
  const laid = d.members.find((x) => x.id === `m${m.id}`);
  if (laid && op.lay !== 'across' && (at - width / 2 < laid.offset - 1e-9 || at + width / 2 > laid.offset + laid.length + 1e-9)) return 'jointStudy.operation.refused.beyond';
  const normal = scale(wall.normal, op.side);
  const centre = add(add(wall.middle, scale(out, at)), scale(wall.across, across));
  const part = operationPart(op);
  const steel = d.plateSteel;
  const fillet = op.weld ? { type: 'fillet' as const, leg: op.weld, sides: 'both' as const } : null;
  if (op.lay === 'flat') {
    const origin = sub(sub(add(centre, scale(normal, (wall.thickness + t) / 2)), scale(out, width / 2)), scale(wall.across, height / 2));
    d.plates.push({ id: part, origin, u: out, v: wall.across, outline: chamfered(width, height, 0), thickness: t, steel });
    d.seams.push(lapSeam(part, `m${m.id}/${op.wall}`, { by: 'weld', type: 'fillet', leg: op.weld ?? 6, sides: 'one' }));
    return null;
  }
  const u = op.lay === 'along' ? out : wall.across;
  const origin = sub(centre, scale(u, width / 2));
  d.plates.push({ id: part, origin, u, v: normal, outline: chamfered(width, height + wall.thickness / 2, 0), thickness: t, steel });
  if (fillet) d.seams.push(seam(part, `m${m.id}/${op.wall}`, fillet));
  return null;
}

function layOne(d: Draft, members: readonly FeJointMember[], op: Operation): string | null {
  if (op.kind === 'plate') return layPlate(d, members, op);
  if (op.kind === 'trim') return layTrim(d, op);
  if (op.kind === 'opening') {
    const plate = d.plates.find((p) => p.id === op.part);
    if (!plate) return 'jointStudy.operation.refused.noPlate';
    const hole = polygon(op.shape, [op.at[0] * MM, op.at[1] * MM], [op.size[0] * MM, op.size[1] * MM]);
    if (!hole.every((p) => inside(p, plate.outline))) return 'jointStudy.operation.refused.openingOutside';
    plate.openings = [...(plate.openings ?? []), hole];
    return null;
  }
  const m = members.find((x) => x.id === op.member);
  if (!m?.section || !takes(op.kind, m.section)) return 'jointStudy.operation.refused.section';
  const s = m.section;
  const axes = d.axesOf(m);
  const out = outOf({ axes, end: m.end });
  const node = m.eccentric ? add(d.spec.origin, m.eccentric) : d.spec.origin;
  const [y, z] = [axes[1], axes[2]];
  const at = op.at * MM;
  const laid = d.members.find((x) => x.id === `m${m.id}`);
  const span = op.kind === 'doubler' ? [at - (op.length * MM) / 2, at + (op.length * MM) / 2] : [at - op.thickness * MM / 2, at + op.thickness * MM / 2];
  if (laid && (span[0]! < laid.offset - 1e-9 || span[1]! > laid.offset + laid.length + 1e-9)) return 'jointStudy.operation.refused.beyond';
  if (Math.max(Math.abs(span[0]!), Math.abs(span[1]!)) > REACH * depthOf(s)) return 'jointStudy.operation.refused.beyond';
  const base = add(node, scale(out, at));
  const steel = d.plateSteel;
  const t = op.thickness * MM;
  if (op.kind === 'stiffener') {
    const weldWith = (part: string, walls: string[]) => { if (op.weld) for (const w of walls) d.seams.push(seam(part, `m${m.id}/${w}`, { type: 'fillet', leg: op.weld, sides: 'both' })); };
    if (s.shape === 'box') {
      const [hy, hz] = [s.b / 2 - s.t, s.h / 2 - s.t];
      const part = operationPart(op);
      d.plates.push({ id: part, origin: add(add(base, scale(y, -hy)), scale(z, -hz)), u: y, v: z, outline: chamfered(2 * hy, 2 * hz, 0), thickness: t, steel });
      weldWith(part, ['topFlange', 'bottomFlange', 'leftWeb', 'rightWeb']);
      return null;
    }
    if (s.shape !== 'i' && s.shape !== 'channel') return 'jointStudy.operation.refused.section';
    const web = webOf(s);
    const inner = s.h / 2 - s.tf;
    const halves: { sign: 1 | -1; half: 'a' | 'b' | '' }[] = s.shape === 'channel' ? [{ sign: 1, half: '' }] : [{ sign: 1, half: 'a' }, { sign: -1, half: 'b' }];
    for (const { sign, half } of halves) {
      if (s.shape === 'i' && ((op.sides === 'positive' && sign < 0) || (op.sides === 'negative' && sign > 0))) continue;
      const face = web.y + (sign * s.tw) / 2;
      const width = Math.abs((sign > 0 ? web.reach[1] : web.reach[0]) - face);
      const part = operationPart(op, half);
      const u = scale(y, sign);
      d.plates.push({ id: part, origin: add(add(base, scale(y, face)), scale(z, -inner)), u, v: z, outline: chamfered(width, 2 * inner, op.chamfer * MM), thickness: t, steel });
      weldWith(part, ['topFlange', 'bottomFlange', 'web']);
    }
    return null;
  }
  if (s.shape !== 'i' && s.shape !== 'channel') return 'jointStudy.operation.refused.section';
  const web = webOf(s);
  const inner = s.h / 2 - s.tf;
  const tw = s.tw;
  const length = op.length * MM;
  for (const sign of [1, -1] as const) {
    if ((op.sides === 'positive' && sign < 0) || (op.sides === 'negative' && sign > 0)) continue;
    if (s.shape === 'channel' && sign < 0) continue;
    const part = operationPart(op, op.sides === 'both' ? (sign > 0 ? 'a' : 'b') : '');
    const centre = web.y + sign * (tw / 2 + t / 2);
    const start = sub(add(base, scale(y, centre)), scale(out, length / 2));
    d.plates.push({ id: part, origin: add(start, scale(z, -inner)), u: out, v: z, outline: chamfered(length, 2 * inner, 0), thickness: t, steel });
    d.seams.push(lapSeam(part, `m${m.id}/web`, { by: 'weld', type: 'fillet', leg: op.weld, sides: 'one' }));
  }
  return null;
}

/** A click in the view of the joint: the plate hit, the point and the normal of the face hit. */
export interface Pick {
  plate: string;
  point: Vec3;
  normal: Vec3;
}

const round = (v: number, step: number) => Math.round(v / step) * step;

/**
 * Where a click puts an operation: an opening at the point of the connection plate clicked, in the
 * plate's own coordinates; anything else at the point of the member wall clicked, its distance from
 * the node along the member (and for a plate of its own, the wall, the offset across it and the
 * face); a trim on the plate of its first point, the line waiting for the second (`trimBetween`).
 * Null when what was clicked cannot take it: a member wall for an opening or a trim, a plate for the
 * rest, a member a stiffener or a doubler does not go on.
 */
export function placed(op: Operation, hit: Pick, geometry: FeJointGeometry, members: readonly FeJointMember[], origin: Vec3): Partial<Operation> | null {
  const plate = geometry.plates.find((p) => p.id === hit.plate);
  if (!plate) return null;
  const wall = /^m(\d+)\/(.+)$/.exec(hit.plate);
  if (op.kind === 'trim') {
    const laid = /^(?:stiffener|doubler|plate)(\d+)/.exec(plate.id);
    return wall || (laid && Number(laid[1]) >= op.id) ? null : { part: plate.id };
  }
  if (op.kind === 'opening') {
    if (wall || plate.part !== plate.id || /^(stiffener|doubler|plate)\d+/.test(plate.id)) return null;
    const r = sub(hit.point, plate.origin);
    return { part: plate.id, at: [round(dot(r, plate.u) / MM, 1), round(dot(r, plate.v) / MM, 1)] };
  }
  if (!wall) return null;
  const m = members.find((x) => x.id === Number(wall[1]));
  if (!m?.section) return null;
  if ((op.kind === 'stiffener' || op.kind === 'doubler') && !takes(op.kind, m.section)) return null;
  const node = m.eccentric ? add(origin, m.eccentric) : origin;
  const out = outOf({ axes: m.axes, end: m.end });
  const at = round(dot(sub(hit.point, node), out) / MM, 5);
  if (op.kind !== 'plate') return { member: m.id, at };
  const plane = wallPlanes({ section: m.section, axes: m.axes }, node).find((w) => w.name === wall[2]);
  if (!plane) return null;
  const across = round(dot(sub(hit.point, plane.middle), plane.across) / MM, 5);
  return { member: m.id, wall: plane.name, at, across, side: dot(hit.normal, plane.normal) < 0 ? -1 : 1 };
}

/**
 * The trim two clicks on one plate make: the line through them, each point on a corner of the plate
 * when one is within 10 mm, the larger side kept. Null when they are not on one plate of the joint
 * or stand closer than 5 mm.
 */
export function trimBetween(first: Pick, second: Pick, geometry: FeJointGeometry): Partial<Operation> | null {
  if (first.plate !== second.plate || /^m\d+\//.test(first.plate)) return null;
  const plate = geometry.plates.find((p) => p.id === first.plate);
  if (!plate) return null;
  const local = (point: Vec3): Flat => {
    const r = sub(point, plate.origin), q: Flat = [dot(r, plate.u), dot(r, plate.v)];
    const near = plate.outline.reduce<{ c: Flat; d: number } | null>((best, c) => { const dist = Math.hypot(c[0] - q[0], c[1] - q[1]); return dist < 0.01 && (!best || dist < best.d) ? { c, d: dist } : best; }, null);
    return near ? near.c : q;
  };
  const a = local(first.point), b = local(second.point);
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.005) return null;
  const left = keptBy(a, b, 1)!;
  const kept = trimOutline(plate.outline, left), other = trimOutline(plate.outline, (p) => -left(p));
  const keep = typeof kept === 'string' ? (typeof other === 'string' ? 1 : -1) : typeof other !== 'string' && Math.abs(area(other)) > Math.abs(area(kept)) ? -1 : 1;
  return { part: plate.id, from: [round(a[0] / MM, 1), round(a[1] / MM, 1)], to: [round(b[0] / MM, 1), round(b[1] / MM, 1)], keep };
}
