import type { Vec3, XNode } from './exchange';
import { dot, norm, sub } from './axes';

export interface RawLine { id: string; start: Vec3; end: Vec3 }
export interface RawPoint { id: string; at: Vec3 }

export interface FramePiece { id: string; i: string; j: string; /** Where the piece starts and ends along the line, m from its start. */ from: number; to: number }

export interface Frame {
  nodes: XNode[];
  /** Each line as the pieces it was cut into at the nodes inside it, in order from its start. */
  pieces: Map<string, FramePiece[]>;
  /** The node within the tolerance of a point, if any. */
  nodeAt(p: Vec3): string | undefined;
  /** The line a point lies on, and how far along it (m), if any. */
  onLine(p: Vec3, only?: string): { line: string; at: number } | undefined;
}

/** A node id from its place, for points no program named: millimetres, stable while the point stays. */
export const placeId = (p: Vec3) => `@${p.map((c) => Math.round(c * 1000)).join(',')}`;

/**
 * The analytical frame of a set of lines: points closer than `tol` (m) are one node (a named point
 * gives it its id), and a line with a node strictly inside it is cut there, as an analytical
 * model connects a beam framing into a girder's span.
 */
export function buildFrame(lines: readonly RawLine[], points: readonly RawPoint[], tol = 1e-3, maxPieces = Infinity): Frame {
  const cell = Math.max(tol * 4, 1e-6);
  const key = (p: Vec3) => p.map((c) => Math.floor(c / cell)).join(',');
  const buckets = new Map<string, XNode[]>();
  const nodes: XNode[] = [];
  const near = (p: Vec3): XNode | undefined => {
    const [cx, cy, cz] = p.map((c) => Math.floor(c / cell));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const n of buckets.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
        if (Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) <= tol) return n;
      }
    }
    return undefined;
  };
  const add = (p: Vec3, id?: string): XNode => {
    const hit = near(p);
    if (hit) return hit;
    const n: XNode = { id: id ?? placeId(p), x: p[0], y: p[1], z: p[2] };
    nodes.push(n);
    const k = key(p);
    buckets.set(k, [...(buckets.get(k) ?? []), n]);
    return n;
  };
  for (const p of points) add(p.at, p.id);
  for (const l of lines) { add(l.start); add(l.end); }

  const big = 1;
  const grid = new Map<string, XNode[]>();
  for (const n of nodes) {
    const k = [n.x, n.y, n.z].map((c) => Math.floor(c / big)).join(',');
    // A dense imported slab can put thousands of nodes in one cubic metre.
    const bucket = grid.get(k);
    if (bucket) bucket.push(n);
    else grid.set(k, [n]);
  }
  const inside = (l: RawLine): Array<{ n: XNode; t: number }> => {
    const d = sub(l.end, l.start), len = norm(d);
    if (len <= tol) return [];
    const u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(l.start[k], l.end[k]) - tol) / big));
    const hi = [0, 1, 2].map((k) => Math.floor((Math.max(l.start[k], l.end[k]) + tol) / big));
    const out: Array<{ n: XNode; t: number }> = [];
    const cells = (hi[0]! - lo[0]! + 1) * (hi[1]! - lo[1]! + 1) * (hi[2]! - lo[2]! + 1);
    const candidates = Number.isFinite(cells) && cells <= Math.max(64, nodes.length)
      ? (function* () { for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) yield* grid.get(`${x},${y},${z}`) ?? []; })()
      : nodes;
    {
      for (const n of candidates) {
        const w = sub([n.x, n.y, n.z], l.start);
        const t = dot(w, u);
        if (t <= tol || t >= len - tol) continue;
        const off = sub(w, [u[0] * t, u[1] * t, u[2] * t]);
        if (norm(off) <= tol) out.push({ n, t });
      }
    }
    return out.sort((a, b) => a.t - b.t);
  };

  const pieces = new Map<string, FramePiece[]>();
  for (const l of lines) {
    const a = near(l.start)!, b = near(l.end)!;
    const len = norm(sub(l.end, l.start));
    const cuts = inside(l);
    const stops = [{ n: a, t: 0 }, ...cuts, { n: b, t: len }];
    const list: FramePiece[] = [];
    for (let k = 0; k < stops.length - 1; k++) {
      if (stops[k].n === stops[k + 1].n) continue;
      list.push({ id: '', i: stops[k].n.id, j: stops[k + 1].n.id, from: stops[k].t, to: stops[k + 1].t });
    }
    list.forEach((p, k) => { p.id = list.length === 1 ? l.id : `${l.id}#${k + 1}`; });
    // Overlapping lines can produce a quadratic number of pieces from a small drawing.
    maxPieces -= list.length;
    if (maxPieces < 0) throw new RangeError('Too many member segments');
    pieces.set(l.id, list);
  }
  const byId = new Map(lines.map((l) => [l.id, l]));
  return {
    nodes,
    pieces,
    nodeAt: (p) => near(p)?.id,
    onLine: (p, only) => {
      for (const l of only ? [byId.get(only)].filter((x): x is RawLine => !!x) : lines) {
        const d = sub(l.end, l.start), len = norm(d);
        if (len <= tol) continue;
        const w = sub(p, l.start);
        const t = dot(w, d) / len;
        if (t < -tol || t > len + tol) continue;
        const off = sub(w, [d[0] * t / len, d[1] * t / len, d[2] * t / len]);
        if (norm(off) <= tol) return { line: l.id, at: Math.min(Math.max(t, 0), len) };
      }
      return undefined;
    },
  };
}

/** The piece of a cut line a distance along it falls in, and the distance from that piece's start. */
export function pieceAt(list: readonly FramePiece[], at: number): { piece: FramePiece; a: number } | undefined {
  for (const p of list) if (at <= p.to + 1e-9) return { piece: p, a: Math.max(0, at - p.from) };
  return list.length ? { piece: list[list.length - 1], a: list[list.length - 1].to - list[list.length - 1].from } : undefined;
}

/**
 * A load along a line from `a` to `b` (m from its start) varying linearly from `q1` to `q2`, as
 * the part of it on each piece: piece-local `a`, `b` and the intensities there.
 */
export function splitAlong(list: readonly FramePiece[], a: number, b: number, q1: Vec3, q2: Vec3): Array<{ piece: FramePiece; a: number; b: number; q1: Vec3; q2: Vec3 }> {
  const out: Array<{ piece: FramePiece; a: number; b: number; q1: Vec3; q2: Vec3 }> = [];
  const span = b - a;
  const at = (s: number): Vec3 => (span <= 0 ? q1 : [0, 1, 2].map((k) => q1[k] + (q2[k] - q1[k]) * (s - a) / span) as Vec3);
  for (const p of list) {
    const s0 = Math.max(a, p.from), s1 = Math.min(b, p.to);
    if (s1 - s0 <= 1e-9) continue;
    out.push({ piece: p, a: s0 - p.from, b: s1 - p.from, q1: at(s0), q2: at(s1) });
  }
  return out;
}
