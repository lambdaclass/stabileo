/**
 * Operations on a joint beyond its connections, applied once every connection has laid its plates
 * and before the members that carry the others are laid, so their stubs reach what the operations
 * add:
 * - a stiffener across a member at a distance from the node: for an I a pair of plates between
 *   its flanges, either side of the web or one of them, chamfered at the root; for a channel one
 *   on the side of its toes; for a box a diaphragm inside it;
 * - a doubler plate on the web of an I or a channel, lapped on one side or both and welded round;
 * - an opening, rectangular or round, in a plate of a connection.
 * The engine welds a stiffener where its edges touch the member with the joint's fillet, or with
 * the one given.
 */
import { add, depthOf, lapSeam, outOf, scale, seam, sub, type Draft, type FeJointMember } from '../connection/fe/layout-kit';
import type { FeSection } from '../connection/fe/types';

const MM = 1e-3;
/** How far from the node an operation may lie, in depths of its member: the joint's region, not the member's span. */
const REACH = 5;

export type Operation =
  | { kind: 'stiffener'; id: number; member: number; at: number; thickness: number; sides: 'both' | 'positive' | 'negative'; chamfer: number; weld: number | null }
  | { kind: 'doubler'; id: number; member: number; at: number; length: number; thickness: number; sides: 'both' | 'positive' | 'negative'; weld: number }
  | { kind: 'opening'; id: number; part: string; shape: 'rectangle' | 'circle'; at: [number, number]; size: [number, number] };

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

function layOne(d: Draft, members: readonly FeJointMember[], op: Operation): string | null {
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
