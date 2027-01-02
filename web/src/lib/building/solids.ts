import { ShapeUtils, Vector2 } from 'three';
import { planDifference, planUnion, type PlanPolygon, type PrismLayer, type XY } from '../engine/physical/physical-frame';

export type Vec3 = [number, number, number];

/** A planar ring with its holes swept along `extrude`: every solid of the building is one of these. */
export interface Solid { base: Vec3[]; holes: Vec3[][]; extrude: Vec3 }

/** `u`, `v` span the view and `n` points from the plane towards what lies beyond it. */
export interface ViewPlane { o: Vec3; u: Vec3; v: Vec3; n: Vec3 }

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const EPS = 1e-9;

/** Twice the ring's area times its unit normal (Newell). */
export function ringNormal(r: readonly Vec3[]): Vec3 {
  const n: Vec3 = [0, 0, 0];
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!, b = r[(i + 1) % r.length]!;
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

export function solidVolume(s: Solid): number {
  const n = unit(ringNormal(s.base));
  const area = length(ringNormal(s.base)) / 2 - s.holes.reduce((t, h) => t + length(ringNormal(h)) / 2, 0);
  return area * Math.abs(dot(n, s.extrude));
}

export const volumeOf = (solids: readonly Solid[]): number => solids.reduce((t, s) => t + solidVolume(s), 0);

export const prism = (p: PlanPolygon, z0: number, z1: number): Solid => ({
  base: p.outer.map(([x, y]) => [x, y, z0]),
  holes: p.holes.map((h) => h.map(([x, y]) => [x, y, z0])),
  extrude: [0, 0, z1 - z0],
});

export const prismsOf = (layers: readonly PrismLayer[]): Solid[] => layers.flatMap((l) => l.polygons.map((p) => prism(p, l.z0, l.z1)));

/** The solid as a vertical prism, or null when it is not one. */
export function asPrism(s: Solid): { polygon: PlanPolygon; z0: number; z1: number } | null {
  if (Math.abs(s.extrude[0]) > EPS || Math.abs(s.extrude[1]) > EPS) return null;
  const z = s.base[0]![2];
  if ([...s.base, ...s.holes.flat()].some((p) => Math.abs(p[2] - z) > 1e-7)) return null;
  const flat = (r: Vec3[]) => r.map((p) => [p[0], p[1]] as XY);
  return { polygon: { outer: flat(s.base), holes: s.holes.map(flat) }, z0: Math.min(z, z + s.extrude[2]), z1: Math.max(z, z + s.extrude[2]) };
}

export interface Bounds { min: Vec3; max: Vec3 }
export function boundsOf(solids: readonly Solid[]): Bounds | null {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const s of solids) for (const p of s.base) for (const q of [p, add(p, s.extrude)]) for (const k of [0, 1, 2] as const) {
    min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]);
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}

const ringAxes = (ring: readonly Vec3[]): { o: Vec3; x: Vec3; y: Vec3 } => {
  const n = unit(ringNormal(ring));
  const x = unit(Math.abs(n[2]) > 0.9 ? cross([0, 1, 0], n) : cross([0, 0, 1], n));
  return { o: ring[0]!, x, y: cross(n, x) };
};

/** Triangles covering the base, as indices into the base ring followed by its holes' points. */
export function triangulate(s: Solid): { points: Vec3[]; triangles: number[][] } {
  const { o, x, y } = ringAxes(s.base);
  const flat = (r: readonly Vec3[]) => r.map((p) => new Vector2(dot(sub(p, o), x), dot(sub(p, o), y)));
  return { points: [...s.base, ...s.holes.flat()], triangles: ShapeUtils.triangulateShape(flat(s.base), s.holes.map(flat)) };
}

const ringArea2 = (r: readonly XY[]) => r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]!; return t + p[0] * q[1] - q[0] * p[1]; }, 0);

function convexHull(ps: readonly XY[]): XY[] {
  const s = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: XY[]) => { const h: XY[] = []; for (const q of list) { while (h.length >= 2 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-12) h.pop(); h.push(q); } return h.slice(0, -1); };
  return [...half(s), ...half([...s].reverse())];
}

const inPlane = (pl: ViewPlane, p: Vec3): XY => { const d = sub(p, pl.o); return [dot(d, pl.u), dot(d, pl.v)]; };

/** What the plane cuts of the solid, in the plane's own axes. */
export function cutSolid(s: Solid, pl: ViewPlane): PlanPolygon[] {
  const depth = (p: Vec3) => dot(sub(p, pl.o), pl.n);
  const along = dot(s.extrude, pl.n);
  const all = s.base.flatMap((p) => [depth(p), depth(p) + along]);
  if (Math.min(...all) > -EPS || Math.max(...all) < EPS) return [];
  const upright = asPrism(s);
  if (upright && Math.abs(pl.n[2]) > 1 - EPS) {
    const ring = (r: XY[]) => r.map(([x, y]) => inPlane(pl, [x, y, pl.o[2]]));
    const outer = ring(upright.polygon.outer);
    const turned = ringArea2(outer) < 0;
    const fix = (r: XY[]) => (turned ? [...r].reverse() : r);
    return [{ outer: fix(outer), holes: upright.polygon.holes.map((h) => fix(ring(h))) }];
  }
  const { points, triangles } = triangulate(s);
  const pieces: PlanPolygon[] = [];
  for (const t of triangles) {
    const low = t.map((i) => points[i]!), high = low.map((p) => add(p, s.extrude));
    const edges: Array<[Vec3, Vec3]> = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; edges.push([low[i]!, low[j]!], [high[i]!, high[j]!], [low[i]!, high[i]!]); }
    const hits: XY[] = [];
    for (const [a, b] of edges) {
      const da = depth(a), db = depth(b);
      if ((da > 0) === (db > 0)) continue;
      const k = da / (da - db);
      hits.push(inPlane(pl, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]));
    }
    if (hits.length < 3) continue;
    const outer = convexHull(hits);
    if (outer.length >= 3 && ringArea2(outer) > 1e-10) pieces.push({ outer, holes: [] });
  }
  return pieces.length > 1 ? planUnion(pieces) : pieces;
}

export interface SeenFace { ring: XY[]; holes: XY[][]; near: number; far: number; /** How far beyond the plane it is at a point of the view. */ depth: (p: XY) => number }

export interface SolidFace { r: Vec3[]; holes: Vec3[][]; /** Outward. */ n: Vec3 }

export function facesOf(s: Solid): SolidFace[] {
  const top = (r: readonly Vec3[]) => r.map((p) => add(p, s.extrude));
  const outward = dot(ringNormal(s.base), s.extrude) > 0;
  const rings: SolidFace[] = [];
  const nb = unit(ringNormal(s.base));
  const flip = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];
  rings.push({ r: s.base, holes: s.holes, n: outward ? flip(nb) : nb }, { r: top(s.base), holes: s.holes.map(top), n: outward ? nb : flip(nb) });
  const side = (r: readonly Vec3[], hole: boolean) => {
    const sameTurn = dot(ringNormal(r), ringNormal(s.base)) > 0;
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!, b = r[(i + 1) % r.length]!;
      const q = [a, b, add(b, s.extrude), add(a, s.extrude)];
      let n = unit(cross(sub(b, a), s.extrude));
      if (!outward) n = flip(n);
      if (hole === sameTurn) n = flip(n);
      rings.push({ r: q, holes: [], n });
    }
  };
  side(s.base, false);
  for (const h of s.holes) side(h, true);
  return rings;
}

/** The faces where a body's solids touch, which nobody sees: two of the same place turned to each other. */
export function contactFaces(solids: readonly Solid[]): Set<string> {
  const seen = new Map<string, number>(), all = solids.length > 1 ? solids.flatMap(facesOf) : [];
  for (const f of all) { const k = faceKey(f); seen.set(k, (seen.get(k) ?? 0) + 1); }
  return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
}
const faceKey = (f: SolidFace): string => f.r.map((p) => p.map((v) => Math.round(v * 1e3) + 0).join(',')).sort().join(' ');

/** The solid's faces turned to the viewer and lying wholly or partly beyond the plane, within `reach`. */
export function seenFaces(s: Solid, pl: ViewPlane, reach: number, hidden?: ReadonlySet<string>): SeenFace[] {
  const out: SeenFace[] = [];
  for (const f of facesOf(s)) {
    if (dot(f.n, pl.n) > -1e-6 || hidden?.has(faceKey(f))) continue;
    const clipped = clipBeyond(f.r, pl);
    if (clipped.length < 3) continue;
    const d = clipped.map((p) => dot(sub(p, pl.o), pl.n));
    const near = Math.min(...d), far = Math.max(...d);
    if (near > reach) continue;
    const ring = clipped.map((p) => inPlane(pl, p));
    if (Math.abs(ringArea2(ring)) < 1e-9) continue;
    out.push({ ring, holes: f.holes.map((h) => clipBeyond(h, pl).map((p) => inPlane(pl, p))).filter((h) => h.length >= 3), near, far, depth: depthOf(f, pl) });
  }
  return out;
}

function depthOf(f: SolidFace, pl: ViewPlane): (p: XY) => number {
  const k = dot(f.n, pl.n), c = dot(f.n, sub(f.r[0]!, pl.o)), cu = dot(f.n, pl.u), cv = dot(f.n, pl.v);
  return ([x, y]) => (c - x * cu - y * cv) / k;
}

function clipBeyond(r: readonly Vec3[], pl: ViewPlane): Vec3[] {
  const out: Vec3[] = [];
  const d = (p: Vec3) => dot(sub(p, pl.o), pl.n);
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!, b = r[(i + 1) % r.length]!, da = d(a), db = d(b);
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const k = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
    }
  }
  return out;
}

/** What is left of stacked plan layers once the other prisms are taken out. */
export function withoutPrisms(layers: readonly PrismLayer[], cutters: ReadonlyArray<{ polygon: PlanPolygon; z0: number; z1: number }>, difference: (a: PlanPolygon[], b: PlanPolygon[]) => PlanPolygon[]): PrismLayer[] {
  const out: PrismLayer[] = [];
  for (const l of layers) {
    const near = cutters.filter((c) => c.z1 > l.z0 + 1e-6 && c.z0 < l.z1 - 1e-6);
    if (!near.length) { out.push(l); continue; }
    const zs = [...new Set([l.z0, l.z1, ...near.flatMap((c) => [c.z0, c.z1]).filter((z) => z > l.z0 + 1e-6 && z < l.z1 - 1e-6)])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < zs.length; i++) {
      const z0 = zs[i]!, z1 = zs[i + 1]!;
      if (z1 - z0 < 1e-6) continue;
      const here = near.filter((c) => c.z0 < (z0 + z1) / 2 && c.z1 > (z0 + z1) / 2).map((c) => c.polygon);
      const polygons = here.length ? difference(l.polygons, here) : l.polygons;
      if (!polygons.length) continue;
      out.push({ z0, z1, polygons });
    }
  }
  return tidyLayers(out);
}

export interface BodySurface { layers: PrismLayer[]; caps: Array<{ z: number; up: boolean; polygon: PlanPolygon }>; sweeps: Solid[] }

/** The outer surface of a body made of stacked prisms and other sweeps: nothing of where one prism merely sits on another. */
export function bodySurface(solids: readonly Solid[]): BodySurface {
  const prisms = solids.map(asPrism), sweeps = solids.filter((_, i) => !prisms[i]);
  const layers = tidyLayers(prisms.filter((p): p is NonNullable<typeof p> => !!p).map((p) => ({ z0: p.z0, z1: p.z1, polygons: [p.polygon] })));
  const at = (z: number, side: 'z0' | 'z1') => layers.filter((l) => Math.abs(l[side] - z) < 1e-5).flatMap((l) => l.polygons);
  const caps: BodySurface['caps'] = [];
  for (const z of new Set(layers.flatMap((l) => [l.z0, l.z1].map((v) => Number(v.toFixed(5)))))) {
    const under = at(z, 'z1'), over = at(z, 'z0');
    for (const polygon of under.length && over.length ? planDifference(under, over) : under) caps.push({ z, up: true, polygon });
    for (const polygon of under.length && over.length ? planDifference(over, under) : over) caps.push({ z, up: false, polygon });
  }
  return { layers, caps, sweeps };
}

/** The edges to draw of a body. */
export function bodyEdges(b: BodySurface): Array<[Vec3, Vec3]> {
  const out: Array<[Vec3, Vec3]> = [];
  for (const c of b.caps) for (const r of [c.polygon.outer, ...c.polygon.holes]) r.forEach((p, i) => { const q = r[(i + 1) % r.length]!; out.push([[p[0], p[1], c.z], [q[0], q[1], c.z]]); });
  for (const s of b.sweeps) for (const r of [s.base, ...s.holes]) r.forEach((a, i) => { const q = r[(i + 1) % r.length]!, a2 = add(a, s.extrude), q2 = add(q, s.extrude); out.push([a, q], [a2, q2]); if (r.length <= 16) out.push([a, a2]); });
  for (const l of b.layers) for (const p of l.polygons) for (const r of [p.outer, ...p.holes]) if (r.length <= 24) for (const q of r) out.push([[q[0], q[1], l.z0], [q[0], q[1], l.z1]]);
  return out;
}

const samePolygons = (a: readonly PlanPolygon[], b: readonly PlanPolygon[]): boolean => {
  const text = (ps: readonly PlanPolygon[]) => ps.map((p) => [p.outer, ...p.holes].map((r) => { const t = r.map((q) => `${(q[0] + 0).toFixed(4)},${(q[1] + 0).toFixed(4)}`); const k = t.indexOf([...t].sort()[0]!); return [...t.slice(k), ...t.slice(0, k)].join(' '); }).join('/')).sort().join('|');
  return a.length === b.length && text(a) === text(b);
};

/** The same body in as few prisms as it takes: side by side joined, one over another of the same outline made one. */
export function tidyLayers(layers: readonly PrismLayer[]): PrismLayer[] {
  const bands = new Map<string, PrismLayer>();
  for (const l of layers) {
    const k = `${l.z0.toFixed(5)}|${l.z1.toFixed(5)}`, had = bands.get(k);
    bands.set(k, had ? { ...had, polygons: [...had.polygons, ...l.polygons] } : { ...l });
  }
  const out: PrismLayer[] = [];
  for (const b of [...bands.values()].map((x) => (x.polygons.length > 1 ? { ...x, polygons: planUnion(x.polygons) } : x)).sort((p, q) => p.z0 - q.z0 || p.z1 - q.z1)) {
    const under = out.find((x) => Math.abs(x.z1 - b.z0) < 1e-5 && samePolygons(x.polygons, b.polygons));
    if (under) under.z1 = b.z1; else out.push({ ...b });
  }
  return out;
}

/** `tidyLayers` over solids; those that are no prism stay as they are. */
export function tidySolids(solids: readonly Solid[]): Solid[] {
  const prisms = solids.map(asPrism);
  return [...prismsOf(tidyLayers(prisms.filter((p): p is NonNullable<typeof p> => !!p).map((p) => ({ z0: p.z0, z1: p.z1, polygons: [p.polygon] })))), ...solids.filter((_, i) => !prisms[i])];
}
