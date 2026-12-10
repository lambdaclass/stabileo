/**
 * The solids a joint's welds are drawn as, shared by the 3D view and the report's figures. A fillet
 * is a bead in the corner where the edge of its plate meets the face of the other, its legs of the
 * weld's size and its face a little convex, on one side of the plate or on both; on a plate lapped
 * on another it runs along the plate's edge, on the face below. A full penetration weld is a collar
 * round the root of its plate, proud of both faces, or a crowned band across two plates in line.
 */
import type { FeJointGeometry, FePlateGeometry, Vec3 } from './types';

export interface WeldSolid {
  /** The weld's id: one fillet on each side of a plate shares it. */
  id: string;
  kind: 'fillet' | 'butt';
  /** The section at the seam's start and at its end, the same points in order round it. */
  sections: [Vec3[], Vec3[]];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Legs drawn no smaller than this, so a small weld still shows on a joint seen whole. */
const LEAST_LEG = 0.003;
const ARC = 4;
const BULGE = 0.1;
/** Plates whose normals are closer than this are taken as parallel: lapped, or in line. */
const PARALLEL = 0.95;

const normalOf = (p: FePlateGeometry) => unit(cross(p.u, p.v));
function centreOf(p: FePlateGeometry): Vec3 {
  let x = 0, y = 0;
  for (const [a, b] of p.outline) { x += a; y += b; }
  const n = Math.max(p.outline.length, 1);
  return add(add(p.origin, p.u, x / n), p.v, y / n);
}
const mean = (points: Vec3[]): Vec3 => scale(points.reduce((s, p) => add(s, p), [0, 0, 0] as Vec3), 1 / Math.max(points.length, 1));

/** The convex face of a bead from the tip of one leg to the tip of the other, bulging away from the root. */
function face(from: Vec3, to: Vec3, away: Vec3, size: number): Vec3[] {
  const out: Vec3[] = [];
  for (let k = 1; k < ARC; k++) {
    const t = k / ARC;
    out.push(add(add(scale(from, 1 - t), to, t), away, BULGE * size * Math.sin(Math.PI * t)));
  }
  return out;
}

/** How a seam sits between its plate and the other: the frame each section is laid out in. */
interface Seam {
  a: FePlateGeometry;
  b: FePlateGeometry;
  along: Vec3;
  na: Vec3;
  /** In the plane of `a`, across the seam, into `a`. */
  into: Vec3;
  /** The normal of `b` on the side `a` stands. */
  nb: Vec3;
  parallel: boolean;
}

function seamOf(a: FePlateGeometry, b: FePlateGeometry, from: Vec3, until: Vec3): Seam | null {
  const along = sub(until, from);
  if (Math.hypot(...along) < 1e-9) return null;
  const axis = unit(along), na = normalOf(a), middle = scale(add(from, until), 0.5);
  let into = unit(cross(axis, na));
  if (dot(into, sub(centreOf(a), middle)) < 0) into = scale(into, -1);
  const plain = normalOf(b);
  const nb = dot(sub(centreOf(a), b.origin), plain) < 0 ? scale(plain, -1) : plain;
  return { a, b, along: axis, na, into, nb, parallel: Math.abs(dot(na, plain)) > PARALLEL };
}

/** Where the face of `a` on `side` meets the face of `b` that `a` stands on, level with `x` along the seam. */
function root(s: Seam, x: Vec3, side: number): Vec3 | null {
  const lean = dot(s.into, s.nb);
  if (lean < 0.15) return null;
  const across = (side * s.a.thickness) / 2;
  const reach = (s.b.thickness / 2 - dot(sub(x, s.b.origin), s.nb) - across * dot(s.na, s.nb)) / lean;
  return add(add(x, s.into, reach), s.na, across);
}

/** Along the face of `b`, away from `a` on `side`. */
const outward = (s: Seam, side: number) => unit(sub(scale(s.na, side), scale(s.nb, side * dot(s.na, s.nb))));

function teeSection(s: Seam, x: Vec3, side: number, leg: number): Vec3[] | null {
  const c = root(s, x, side);
  if (!c) return null;
  const e = outward(s, side), up = add(c, s.into, leg), out = add(c, e, leg);
  return [c, out, ...face(out, up, unit(add(s.into, e)), leg), up];
}

function lapSection(s: Seam, x: Vec3, leg: number): Vec3[] {
  const c = add(x, s.nb, s.b.thickness / 2 - dot(sub(x, s.b.origin), s.nb));
  const back = scale(s.into, -1), rise = Math.min(leg, s.a.thickness);
  const out = add(c, back, leg), up = add(c, s.nb, rise);
  return [c, out, ...face(out, up, unit(add(back, s.nb)), Math.min(leg, rise)), up];
}

function collarSection(s: Seam, x: Vec3): Vec3[] | null {
  const lo = root(s, x, -1), hi = root(s, x, 1);
  if (!lo || !hi) return null;
  const t = s.a.thickness, foot = Math.min(Math.max(t / 4, 0.002), 0.01), height = 1.8 * foot, proud = Math.max(0.0006, 0.04 * t);
  return [add(lo, outward(s, -1), foot), add(add(lo, s.into, height), s.na, -proud), add(add(hi, s.into, height), s.na, proud), add(hi, outward(s, 1), foot)];
}

function bandSection(s: Seam, x: Vec3): Vec3[] {
  const t = Math.max(s.a.thickness, s.b.thickness), half = t / 2, crown = Math.max(0.0008, 0.08 * t), width = s.a.thickness / 2 + 0.002;
  return [
    add(add(x, s.into, -width), s.na, half), add(x, s.na, half + crown), add(add(x, s.into, width), s.na, half),
    add(add(x, s.into, width), s.na, -half), add(x, s.na, -half - crown), add(add(x, s.into, -width), s.na, -half),
  ];
}

/**
 * The side of a plate a fillet welded on one side only is drawn on: the outside of the member the
 * plate is a wall of, or for a plate of its own, the side away from the joint's middle.
 */
function oneSide(geometry: FeJointGeometry, a: FePlateGeometry, at: Vec3, na: Vec3): number {
  const kin = geometry.plates.filter((p) => p.part === a.part);
  const middle = mean((kin.length > 1 ? kin : geometry.plates).map(centreOf));
  return dot(sub(at, middle), na) < 0 ? -1 : 1;
}

export function weldSolids(geometry: FeJointGeometry): WeldSolid[] {
  const plates = new Map(geometry.plates.map((p) => [p.id, p]));
  const solids: WeldSolid[] = [];
  const both = (make: (x: Vec3) => Vec3[] | null, from: Vec3, until: Vec3): [Vec3[], Vec3[]] | null => {
    const start = make(from), end = make(until);
    return start && end ? [start, end] : null;
  };
  for (const w of geometry.welds) {
    const a = plates.get(w.plate), b = plates.get(w.to);
    const s = a && b ? seamOf(a, b, w.from, w.until) : null;
    if (!s) continue;
    const leg = Math.max(w.throat * Math.SQRT2, LEAST_LEG);
    if (s.parallel) {
      const sections = both((x) => lapSection(s, x, leg), w.from, w.until);
      if (sections) solids.push({ id: w.id, kind: 'fillet', sections });
      continue;
    }
    const sides = w.sides === 'both' ? [1, -1] : [oneSide(geometry, s.a, mean([w.from, w.until]), s.na)];
    for (const side of sides) {
      const sections = both((x) => teeSection(s, x, side, leg), w.from, w.until);
      if (sections) solids.push({ id: w.id, kind: 'fillet', sections });
    }
  }
  for (const w of geometry.butts ?? []) {
    const a = plates.get(w.plate), b = plates.get(w.to);
    const s = a && b ? seamOf(a, b, w.from, w.until) : null;
    if (!s) continue;
    const sections = both((x) => (s.parallel ? bandSection(s, x) : collarSection(s, x)), w.from, w.until);
    if (sections) solids.push({ id: w.id, kind: 'butt', sections });
  }
  return solids;
}

/** A solid's faces as polygons: one strip per side of its section, and both ends. */
export function weldFacesOf(solid: WeldSolid): Vec3[][] {
  const [p, q] = solid.sections, n = p.length, faces: Vec3[][] = [p, [...q].reverse()];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    faces.push([p[k]!, q[k]!, q[j]!, p[j]!]);
  }
  return faces;
}
