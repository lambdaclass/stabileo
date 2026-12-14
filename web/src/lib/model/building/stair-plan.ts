/**
 * A stair or ramp as a plan draws it (DIN 1356-1, Neufert): its treads and sides up to where the plan
 * cuts it, a break line across the flight there, what lies over the cut dashed, each landing outlined,
 * and the walking line from a circle at the foot to an arrow at the head.
 */
import { flightCorners3, type CirculationLayout } from './circulation';
import type { P2 } from './draw-on-plan';

export type Seg = [P2, P2];

export interface StairPlan {
  /** Under the cut. */
  solid: Seg[];
  /** Over the cut, drawn dashed. */
  over: Seg[];
  /** The break line where the plan cuts a flight. */
  cut: Seg[];
  landings: Array<{ outline: P2[]; over: boolean }>;
  walk: P2[];
  /** The arrow at the head, two strokes. */
  arrow: Seg[];
  foot: P2 | null;
  labels: Array<{ at: P2; text: 'up' | 'down' | 'slope'; slope?: number }>;
  /** Each flight's quadrilateral and each landing's parts: where a click on the plan takes the stair. */
  footprint: P2[][];
}

/** How high over its floor a plan cuts a stair (DIN 1356-1 cuts storeys at about 1 m; plans of stairs commonly at 1.0–1.5 m). */
export const STAIR_CUT_M = 1.2;

const lerp = (a: P2, b: P2, t: number): P2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** `seg` split at `t` (0 to 1): the part before and the part after. */
function split(a: P2, b: P2, t: number): [Seg | null, Seg | null] {
  if (t <= 0) return [null, [a, b]];
  if (t >= 1) return [[a, b], null];
  const m = lerp(a, b, t);
  return [[a, m], [m, b]];
}

/** The plan of `layout`, `width` wide, cut at `cutZ`; its walking line is the one it was drawn along (`path`), from the foot. */
export function stairPlan(layout: CirculationLayout, width: number, cutZ: number, path: readonly P2[] = []): StairPlan {
  const out: StairPlan = { solid: [], over: [], cut: [], landings: [], walk: [], arrow: [], foot: null, labels: [], footprint: [] };
  const flights = layout.flights;
  if (!flights.length) return out;
  for (const f of flights) {
    const [a0, a1, b1, b0] = flightCorners3(f, width);
    out.footprint.push([a0, a1, b1, b0]);
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1;
    const lo = Math.min(f.zA, f.zB), hi = Math.max(f.zA, f.zB);
    const up = f.zB >= f.zA;
    /** Where the cut crosses the flight along its run (0 at a), slanted across it by ±d; none when the flight lies wholly on one side. */
    const crossing = cutZ > lo && cutZ < hi ? (up ? (cutZ - f.zA) / (f.zB - f.zA) : (f.zA - cutZ) / (f.zA - f.zB)) : null;
    const d = crossing === null ? 0 : Math.min(0.3 * width / L, crossing, 1 - crossing);
    /** The run at which the break line lies on the side `u` (0 on a0–b0, 1 on a1–b1). */
    const breakAt = (u: number) => (crossing === null ? 0 : crossing - d + 2 * d * u);
    const wholly = crossing === null ? (up ? (lo >= cutZ ? 'over' : 'solid') : (hi <= cutZ ? 'solid' : 'over')) : null;
    /** A line across the flight at run `t`, from side 0 to side 1, split where the break crosses it. */
    const across = (t: number) => {
      const p = lerp(a0, b0, t), q = lerp(a1, b1, t);
      if (wholly) { out[wholly].push([p, q]); return; }
      const u = Math.max(0, Math.min(1, (t - crossing! + d) / (2 * d || 1)));
      const [first, second] = split(p, q, u);
      // Up the run, side 0 passes the break first: the part from side 0 to the crossing is beyond it.
      const beyond0 = up ? first : second, before0 = up ? second : first;
      if (beyond0) out.over.push(beyond0);
      if (before0) out.solid.push(before0);
    };
    const side = (a: P2, b: P2, u: number) => {
      if (wholly) { out[wholly].push([a, b]); return; }
      const [first, second] = split(a, b, breakAt(u));
      const below = up ? first : second, above = up ? second : first;
      if (below) out.solid.push(below);
      if (above) out.over.push(above);
    };
    side(a0, b0, 0);
    side(a1, b1, 1);
    if (f.kind === 'stairs' && f.risers && f.risers > 1) for (let k = 0; k < f.risers; k++) across(k / (f.risers - 1));
    else { across(0); across(1); }
    if (crossing !== null) {
      const p = lerp(a0, b0, breakAt(0)), q = lerp(a1, b1, breakAt(1));
      // The break line with its zigzag in the middle, as drafting draws it.
      const m1 = lerp(p, q, 0.44), m2 = lerp(p, q, 0.56), n = { x: (q.y - p.y), y: -(q.x - p.x) }, nl = Math.hypot(n.x, n.y) || 1, z = Math.min(0.08, width * 0.08);
      const k1 = { x: lerp(p, q, 0.48).x + n.x / nl * z, y: lerp(p, q, 0.48).y + n.y / nl * z };
      const k2 = { x: lerp(p, q, 0.52).x - n.x / nl * z, y: lerp(p, q, 0.52).y - n.y / nl * z };
      out.cut.push([p, m1], [m1, k1], [k1, k2], [k2, m2], [m2, q]);
    }
    if (f.kind === 'ramp') out.labels.push({ at: lerp(f.a, f.b, 0.5), text: 'slope', slope: f.slope ?? 0 });
  }
  for (const l of layout.landings) {
    out.landings.push({ outline: l.corners, over: l.z > cutZ + 1e-6 });
    out.footprint.push(...l.parts);
  }
  const first = flights[0]!;
  out.walk = path.length >= 2 ? [...path] : [first.a, ...flights.map((f) => f.b)];
  const head = out.walk[out.walk.length - 1]!, prev = out.walk[out.walk.length - 2]!;
  const hl = Math.hypot(head.x - prev.x, head.y - prev.y) || 1;
  const u = { x: (head.x - prev.x) / hl, y: (head.y - prev.y) / hl }, v = { x: -u.y, y: u.x };
  const s = Math.min(0.25, hl / 4);
  out.arrow.push([head, { x: head.x - u.x * s + v.x * s * 0.5, y: head.y - u.y * s + v.y * s * 0.5 }], [head, { x: head.x - u.x * s - v.x * s * 0.5, y: head.y - u.y * s - v.y * s * 0.5 }]);
  out.foot = out.walk[0]!;
  if (flights.some((f) => f.kind === 'stairs')) {
    const a = first.a, b = first.b;
    const L0 = Math.hypot(b.x - a.x, b.y - a.y) || 1, u0 = { x: (b.x - a.x) / L0, y: (b.y - a.y) / L0 };
    const along = Math.min(0.6, L0 * 0.3);
    out.labels.push({ at: { x: a.x + u0.x * along - u0.y * width * 0.25, y: a.y + u0.y * along + u0.x * width * 0.25 }, text: 'up' });
  }
  return out;
}

/** Whether `p` lies inside any of the polygons of `footprint`. */
export function insideFootprint(p: P2, footprint: readonly (readonly P2[])[]): boolean {
  return footprint.some((poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]!, b = poly[j]!;
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  });
}
