type P2 = { x: number; y: number; z?: number };
type V2 = readonly [number, number];

/** A column's sides in its own plan axes: x along its b, y along its h. */
export type ColumnSide = 'px' | 'nx' | 'py' | 'ny';
/** From the column's centre to where the slab ends on a side, m; a side left out has slab all the way. */
export type EdgeDistances = Partial<Record<ColumnSide, number>>;

/** Where the slab ends at the two ends of an open side's stretch, lower coordinate first, where its edge runs askew. */
export type AskewEnds = Partial<Record<ColumnSide, readonly [number, number]>>;
/** A stretch of the slab's contour, its outward normal, and whether it is the rim rather than a hole's. */
export interface ContourEdge { a: P2; b: P2; out: V2; rim: boolean }
/** A contour stretch a column sees: the side it closes, how far, and from where to where across that side, m. */
export interface FreeEdge { side: ColumnSide; at: number; from: number; to: number; /** Where it runs askew of the column: how far the slab ends at `from` and at `to`, m. */ askew?: readonly [number, number] }

const SIDES: readonly ColumnSide[] = ['px', 'nx', 'py', 'ny'];
const OPPOSITE: Record<ColumnSide, ColumnSide> = { px: 'nx', nx: 'px', py: 'ny', ny: 'py' };
const TOUCH = 1e-3;
/** How far apart in height two shells may meet and still be one slab, m. */
const STEP = 0.1;
/** Floors a ramp joins into one slab lie over each other in plan: an edge farther than this up or down from a joint is another floor's, m. */
const SAME_FLOOR = 0.6;

const keyOf = (p: P2) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round((p.z ?? 0) * 1e4)}`;
const areaOf = (poly: readonly P2[]) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

/** Height of a shell at a point in plan, by its mean plane. */
function heightAt(poly: readonly P2[], p: P2): number {
  const n = poly.reduce(([x, y, z], a, i) => {
    const b = poly[(i + 1) % poly.length]!, az = a.z ?? 0, bz = b.z ?? 0;
    return [x + (a.y - b.y) * (az + bz), y + (az - bz) * (a.x + b.x), z + (a.x - b.x) * (a.y + b.y)] as const;
  }, [0, 0, 0] as readonly [number, number, number]);
  const mean = (k: (q: P2) => number) => poly.reduce((t, q) => t + k(q), 0) / poly.length;
  return mean((q) => q.z ?? 0) - (n[0] * (p.x - mean((q) => q.x)) + n[1] * (p.y - mean((q) => q.y))) / n[2];
}

type Side = { a: P2; b: P2 };
/** A stretch of a side shorter than this is the sliver two meshes leave where they meet, m. */
const SLIVER = 0.01;

/** The stretches of a shell's side no other shell carries on past: whole, in part where a mesh hangs on it, or none. */
function bareStretches({ a, b }: Side, others: ReadonlyArray<readonly P2[]>): Side[] {
  const l = Math.hypot(b.x - a.x, b.y - a.y), nx = ((b.y - a.y) / l) * TOUCH, ny = -((b.x - a.x) / l) * TOUCH;
  const p = { x: a.x + nx, y: a.y + ny }, q = { x: b.x + nx, y: b.y + ny };
  const covered: Array<readonly [number, number]> = [];
  for (const poly of others) {
    let from = 0, to = 1;
    const keep = (f0: number, f1: number) => {
      if (f0 < 0 && f1 < 0) to = -1;
      else if (f0 < 0) from = Math.max(from, f0 / (f0 - f1));
      else if (f1 < 0) to = Math.min(to, f0 / (f0 - f1));
    };
    poly.forEach((u, i) => { const v = poly[(i + 1) % poly.length]!, side = (k: P2) => (v.x - u.x) * (k.y - u.y) - (v.y - u.y) * (k.x - u.x) + 1e-9; keep(side(p), side(q)); });
    if (to <= from) continue;
    const up0 = heightAt(poly, p) - (a.z ?? 0), up1 = heightAt(poly, q) - (b.z ?? 0);
    keep(STEP - up0, STEP - up1);
    keep(STEP + up0, STEP + up1);
    if (to > from) covered.push([from, to]);
  }
  const at = (t: number): P2 => {
    if (t * l < SLIVER) return a;
    if ((1 - t) * l < SLIVER) return b;
    const c = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: (a.z ?? 0) + t * ((b.z ?? 0) - (a.z ?? 0)) };
    return others.flat().find((k) => Math.hypot(k.x - c.x, k.y - c.y) < SLIVER && Math.abs((k.z ?? 0) - c.z) <= STEP) ?? c;
  };
  const bare: Side[] = [];
  let reached = 0;
  for (const [from, to] of [...covered.sort((x, y) => x[0] - y[0]), [1, 1] as const]) {
    if ((from - reached) * l > SLIVER || (reached === 0 && from === 1)) bare.push({ a: at(reached), b: at(from) });
    reached = Math.max(reached, to);
  }
  return bare.filter((k) => keyOf(k.a) !== keyOf(k.b));
}

/** The contour of a slab given as its shells in plan: what no other shell continues, a mesh's hanging nodes included. */
export function slabContour(shells: ReadonlyArray<readonly P2[]>): ContourEdge[] {
  const polys = shells.filter((s) => s.length >= 3 && Math.abs(areaOf(s)) > 1e-9).map((s) => (areaOf(s) < 0 ? [...s].reverse() : [...s]));
  const boxes = polys.map((s) => ({ x0: Math.min(...s.map((p) => p.x)), x1: Math.max(...s.map((p) => p.x)), y0: Math.min(...s.map((p) => p.y)), y1: Math.max(...s.map((p) => p.y)) }));
  const half = new Map<string, Side & { of: number }>();
  polys.forEach((s, of) => s.forEach((a, i) => { const b = s[(i + 1) % s.length]!; if (keyOf(a) !== keyOf(b)) half.set(`${keyOf(a)}>${keyOf(b)}`, { a, b, of }); }));
  const open = [...half].flatMap(([k, e]) => {
    const [from, to] = k.split('>');
    if (half.has(`${to}>${from}`)) return [];
    const x0 = Math.min(e.a.x, e.b.x) - TOUCH, x1 = Math.max(e.a.x, e.b.x) + TOUCH, y0 = Math.min(e.a.y, e.b.y) - TOUCH, y1 = Math.max(e.a.y, e.b.y) + TOUCH;
    return bareStretches(e, polys.filter((_, i) => i !== e.of && boxes[i]!.x0 <= x1 && boxes[i]!.x1 >= x0 && boxes[i]!.y0 <= y1 && boxes[i]!.y1 >= y0));
  });
  const from = new Map<string, Side[]>();
  for (const e of open) from.set(keyOf(e.a), [...(from.get(keyOf(e.a)) ?? []), e]);
  const seen = new Set<Side>(), out: ContourEdge[] = [];
  const meets = (p: P2) => (n: Side) => !seen.has(n) && Math.hypot(n.a.x - p.x, n.a.y - p.y) < SLIVER && Math.abs((n.a.z ?? 0) - (p.z ?? 0)) <= STEP;
  for (const start of open) {
    if (seen.has(start)) continue;
    const loop: Side[] = [];
    for (let e: Side | undefined = start; e && !seen.has(e); e = from.get(keyOf(e.b))?.find((n) => !seen.has(n)) ?? open.find(meets(e.b))) { seen.add(e); loop.push(e); }
    const rim = areaOf(loop.map((e) => e.a)) > 0;
    for (const { a, b } of loop) { const l = Math.hypot(b.x - a.x, b.y - a.y); out.push({ a, b, out: [(b.y - a.y) / l, -(b.x - a.x) / l], rim }); }
  }
  return out;
}

/** Distance in plan from a point to a stretch, and the stretch's height where it is nearest. */
const nearestOn = (p: P2, a: P2, b: P2) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return { off: Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy), z: (a.z ?? 0) + t * ((b.z ?? 0) - (a.z ?? 0)) };
};

/**
 * The contour stretches a column sees within `reach`, in its own axes. The rim counts wherever it
 * is; a hole's edge only where the joint stands on it, its other openings being the perimeter's own rule.
 */
export function freeEdgesAt(contour: readonly ContourEdge[], column: { node: P2; centre: P2; b: V2; h: V2; half: V2 }, reach: number): FreeEdge[] {
  const { node, centre, b, h, half } = column;
  const local = (p: P2): V2 => [(p.x - centre.x) * b[0] + (p.y - centre.y) * b[1], (p.x - centre.x) * h[0] + (p.y - centre.y) * h[1]];
  return contour.flatMap((e) => {
    const near = nearestOn(node, e.a, e.b), touches = near.off < TOUCH;
    if (node.z !== undefined && Math.abs(near.z - node.z) > SAME_FLOOR) return [];
    if (!touches && !e.rim) return [];
    const n: V2 = [e.out[0] * b[0] + e.out[1] * b[1], e.out[0] * h[0] + e.out[1] * h[1]];
    const alongB = Math.abs(n[0]) >= Math.abs(n[1]), side: ColumnSide = alongB ? (n[0] > 0 ? 'px' : 'nx') : n[1] > 0 ? 'py' : 'ny';
    const at = (e.a.x - centre.x) * e.out[0] + (e.a.y - centre.y) * e.out[1];
    if (at > half[alongB ? 0 : 1] + reach || (!touches && at <= -half[alongB ? 0 : 1])) return [];
    const s = side[0] === 'n' ? -1 : 1, [p, q] = [local(e.a), local(e.b)].map((k): V2 => (alongB ? [k[1], s * k[0]] : [k[0], s * k[1]])).sort((u, v) => u[0] - v[0]) as [V2, V2];
    return [{ side, at: at === 0 ? 0 : at, from: p[0], to: q[0], ...(Math.abs(p[1] - q[1]) > 1e-6 * (q[0] - p[0]) ? { askew: [p[1], q[1]] as const } : {}) }];
  });
}

/** A concrete beam at the joint: where it heads from the node, a point of its axis there, and its width, m. */
export interface EdgeBeam { way: V2; at: P2; width: number }

/** Within 10° of the edge a beam runs along it. */
const ALONG = Math.cos(Math.PI / 18);

/**
 * The edges with the floor's concrete out to the outer face of the beam along them, where one runs
 * along all the edge the column sees: on both its sides where the edge passes it.
 */
export function withEdgeBeams(edges: readonly FreeEdge[], beams: readonly EdgeBeam[], column: { centre: P2; b: V2; h: V2 }): FreeEdge[] {
  return edges.map((e) => {
    const alongB = e.side === 'px' || e.side === 'nx', s = e.side[0] === 'n' ? -1 : 1, n = alongB ? column.b : column.h, t = alongB ? column.h : column.b;
    const faces = [...(e.from < -TOUCH ? [-1] : []), ...(e.to > TOUCH ? [1] : [])].map((way) => Math.max(-Infinity, ...beams.map((k) => {
      const line = s * ((k.at.x - column.centre.x) * n[0] + (k.at.y - column.centre.y) * n[1]);
      return way * (k.way[0] * t[0] + k.way[1] * t[1]) >= ALONG && Math.abs(line - e.at) <= k.width / 2 + TOUCH ? line + k.width / 2 : -Infinity;
    })));
    const out = faces.length ? Math.max(0, Math.min(...faces) - e.at) : 0;
    return out > 0 ? { ...e, at: e.at + out, ...(e.askew ? { askew: [e.askew[0] + out, e.askew[1] + out] as const } : {}) } : e;
  });
}

/** Length of the perimeter `off` from the faces of a column b × h, cut where the slab ends; its corners square, or rounded. */
export function perimeterAt(b: number, h: number, off: number, open: EdgeDistances, rounded = false): number {
  const past = rounded ? 0 : off;
  const reachOf = (s: ColumnSide, half: number) => open[s] ?? half + past;
  const alongB = reachOf('px', b / 2) + reachOf('nx', b / 2), alongH = reachOf('py', h / 2) + reachOf('ny', h / 2);
  const closed = (s: ColumnSide) => (open[s] === undefined ? 1 : 0);
  const straight = (closed('py') + closed('ny')) * alongB + (closed('px') + closed('nx')) * alongH;
  return straight + (rounded ? ((closed('px') + closed('nx')) * (closed('py') + closed('ny')) * Math.PI * off) / 2 : 0);
}

const acrossOf = (side: ColumnSide, b: number, h: number, off: number) => (side === 'px' || side === 'nx' ? h : b) / 2 + off;
const reachAt = (e: FreeEdge, t: number) => (e.askew ? e.askew[0] + ((e.askew[1] - e.askew[0]) * (t - e.from)) / (e.to - e.from) : e.at);

/** How far the slab reaches all along the stretch of a side's perimeter an edge crosses, the least of it where the edge runs askew; null where it crosses none. */
function reachAcross(e: FreeEdge, b: number, h: number, off: number): number | null {
  const across = acrossOf(e.side, b, h, off), from = Math.max(e.from, -across), to = Math.min(e.to, across);
  return to - from <= 1e-6 ? null : Math.min(reachAt(e, from), reachAt(e, to));
}

/** How far each of the two sides of the perimeter that run out to an askew edge goes. */
export function askewEnds(edges: readonly FreeEdge[], open: EdgeDistances, b: number, h: number, off: number): AskewEnds | undefined {
  const ends = SIDES.flatMap((s) => {
    const crossing = edges.filter((e) => e.side === s && reachAcross(e, b, h, off) !== null), across = acrossOf(s, b, h, off);
    if (open[s] === undefined || !crossing.some((e) => e.askew)) return [];
    const at = (t: number) => { const met = crossing.filter((e) => e.from <= t + 1e-9 && e.to >= t - 1e-9); return met.length ? Math.min(...met.map((e) => reachAt(e, t))) : open[s]!; };
    return [[s, [at(-across), at(across)]] as const];
  });
  return ends.length ? Object.fromEntries(ends) : undefined;
}

/**
 * The sides the perimeter `off` from a column runs out to the slab's edge on, and how far: of every
 * way of closing it or taking it to an edge, the shortest (ACI 318 §22.6.4.1, EN 1992-1-1 §6.4.2(4)).
 */
export function openSides(edges: readonly FreeEdge[], b: number, h: number, off: number, rounded = false): EdgeDistances {
  const near: EdgeDistances = {};
  for (const e of edges) {
    const at = reachAcross(e, b, h, off);
    if (at !== null) near[e.side] = Math.min(near[e.side] ?? Infinity, at);
  }
  const present = SIDES.filter((s) => near[s] !== undefined);
  let best: EdgeDistances = {}, least = perimeterAt(b, h, off, best, rounded);
  for (let mask = 1; mask < Math.min(1 << present.length, 15); mask++) {
    const open = Object.fromEntries(present.filter((_, i) => mask & (1 << i)).map((s) => [s, near[s]!])) as EdgeDistances;
    const length = perimeterAt(b, h, off, open, rounded);
    if (length < least - 1e-9) { best = open; least = length; }
  }
  return best;
}

/** Up to 2° a code's section, its sides square to the column, is the one the slab leaves. */
const ASKEW = Math.tan(Math.PI / 90) + 1e-6;

/** Whether an edge that ends or cuts the perimeter `off` from a column runs too far askew of it for its section to be read as an edge's or a corner's. */
export function cutAskew(edges: readonly FreeEdge[], open: EdgeDistances, b: number, h: number, off: number): boolean {
  return edges.some((e) => {
    if (!e.askew || Math.abs(e.askew[1] - e.askew[0]) <= ASKEW * (e.to - e.from)) return false;
    const at = reachAcross(e, b, h, off), closed = (e.side === 'px' || e.side === 'nx' ? b : h) / 2 + off;
    return at !== null && at < Math.max(closed, (open[e.side] ?? -Infinity) + TOUCH);
  });
}

/** Interior, edge or corner by the sides left open; null where the slab is a strip or a tongue no code tabulates. */
export function positionOf(open: EdgeDistances): 'interior' | 'edge' | 'corner' | null {
  const sides = SIDES.filter((s) => open[s] !== undefined);
  if (sides.length > 2 || (sides.length === 2 && OPPOSITE[sides[0]!] === sides[1])) return null;
  return sides.length === 0 ? 'interior' : sides.length === 1 ? 'edge' : 'corner';
}
