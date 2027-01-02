import type { P2 } from './wall-bodies';
import { directionOf } from './wall-bodies';
import { polygonArea, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import type { Solid, Vec3 } from './solids';

export interface RoofFace { edge: number; slope: number; plan: XY[]; height: (x: number, y: number) => number }

const signed = (r: readonly P2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

export type RoofProblem = 'shape' | 'notConvex' | 'slope';

export function roofProblem(outline: readonly P2[], slopes: readonly number[]): RoofProblem | null {
  if (outline.length < 3 || Math.abs(signed(outline)) < 0.01) return 'shape';
  if (slopes.length !== outline.length || slopes.some((s) => !(s >= 0 && s < 80))) return 'slope';
  const turn = Math.sign(signed(outline));
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!, c = outline[(i + 2) % outline.length]!;
    if (((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) * turn < -1e-9) return 'notConvex';
  }
  return null;
}

function clip(poly: XY[], f: (p: XY) => number): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!, fa = f(a), fb = f(b);
    if (fa <= 1e-12) out.push(a);
    if ((fa < -1e-12 && fb > 1e-12) || (fa > 1e-12 && fb < -1e-12)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return out;
}

/**
 * The planes of a roof over a convex outline: each sloping side rises inwards from the eaves and
 * every point takes the lowest plane over it. Exact for one, two, four or more slopes; empty when
 * the outline has a re-entrant corner.
 */
export function roofFaces(outline: readonly P2[], slopes: readonly number[]): RoofFace[] {
  if (roofProblem(outline, slopes)) return [];
  const ccw = signed(outline) > 0;
  const ring = outline.map((p) => [p.x, p.y] as XY);
  const planes = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length]!, { n } = directionOf({ a, b });
    const inward = ccw ? n : { x: -n.x, y: -n.y }, k = Math.tan((slopes[i]! * Math.PI) / 180);
    return { edge: i, slope: slopes[i]!, h: (x: number, y: number) => ((x - a.x) * inward.x + (y - a.y) * inward.y) * k };
  }).filter((p) => p.slope > 0);
  if (!planes.length) return [{ edge: -1, slope: 0, plan: ccw ? ring : [...ring].reverse(), height: () => 0 }];
  const out: RoofFace[] = [];
  for (const p of planes) {
    let plan = ccw ? ring : [...ring].reverse();
    for (const q of planes) if (q !== p) plan = clip(plan, ([x, y]) => p.h(x, y) - q.h(x, y) + (q.edge < p.edge ? 1e-13 : 0));
    if (plan.length >= 3 && polygonArea({ outer: plan, holes: [] }) > 1e-6) out.push({ edge: p.edge, slope: p.slope, plan, height: p.h });
  }
  return out;
}

/** The roof's slabs: each face swept upwards by its thickness measured square to the slope. */
export function roofSolids(outline: readonly P2[], slopes: readonly number[], z: number, thickness: number): Solid[] {
  return roofFaces(outline, slopes).map((f) => ({
    base: f.plan.map(([x, y]) => [x, y, z + f.height(x, y)] as Vec3), holes: [],
    extrude: [0, 0, thickness / Math.cos((f.slope * Math.PI) / 180)],
  }));
}

export interface RoofMeasure { plan: number; surface: number; ridge: number }
export function roofMeasure(outline: readonly P2[], slopes: readonly number[]): RoofMeasure {
  const faces = roofFaces(outline, slopes);
  const area = (f: RoofFace) => polygonArea({ outer: f.plan, holes: [] } satisfies PlanPolygon);
  return {
    plan: faces.reduce((s, f) => s + area(f), 0),
    surface: faces.reduce((s, f) => s + area(f) / Math.cos((f.slope * Math.PI) / 180), 0),
    ridge: Math.max(0, ...faces.flatMap((f) => f.plan.map(([x, y]) => f.height(x, y)))),
  };
}

/** The height of the roof's underside over its eaves along a line, as points (station, height); null off the roof. */
export function roofProfile(outline: readonly P2[], slopes: readonly number[], a: P2, b: P2): Array<{ s: number; h: number }> | null {
  const faces = roofFaces(outline, slopes), { u, length } = directionOf({ a, b });
  if (!faces.length || length < 1e-6) return null;
  const at = new Map<number, number>();
  for (const f of faces) {
    let s0 = 0, s1 = length;
    for (let i = 0; i < f.plan.length && s0 < s1; i++) {
      const p = f.plan[i]!, q = f.plan[(i + 1) % f.plan.length]!, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const side = (x: number, y: number) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / L;
      const d0 = side(a.x, a.y), d1 = side(b.x, b.y);
      if (d0 < -1e-9 && d1 < -1e-9) { s0 = s1; break; }
      if (Math.abs(d1 - d0) < 1e-12) continue;
      const s = (length * d0) / (d0 - d1);
      if (d0 < -1e-9) s0 = Math.max(s0, s); else if (d1 < -1e-9) s1 = Math.min(s1, s);
    }
    if (s1 - s0 < 1e-6) continue;
    for (const s of [s0, s1]) at.set(Math.round(s * 1e6) / 1e6, f.height(a.x + u.x * s, a.y + u.y * s));
  }
  return at.size < 2 ? null : [...at].map(([s, h]) => ({ s, h })).sort((p, q) => p.s - q.s);
}
