/**
 * The bridge's axis: a plan of tangents and circular arcs from a start point and bearing, and a
 * profile of grades joined by symmetric parabolic curves at their intersections. `s` is measured
 * along the axis from the first abutment; `t` across it, positive to the left of travel.
 */

export interface PlanSegment {
  kind: 'tangent' | 'arc';
  length: number;
  /** Arcs only, m: positive turns left (counter-clockwise seen from above). */
  radius?: number;
}

export interface ProfilePoint {
  /** Distance along the axis from the first abutment, m. */
  s: number;
  z: number;
  /** Length of the vertical curve centred here, m; 0 at the ends. */
  curve: number;
}

export interface Alignment {
  x0: number;
  y0: number;
  /** Bearing of the axis at the start, degrees counter-clockwise from +X. */
  bearing: number;
  /** The chainage printed at the first abutment, m. */
  chainage: number;
  plan: PlanSegment[];
  profile: ProfilePoint[];
  /** The plan as drawn: its vertices. When present the plan, start point and bearing follow from them. */
  vertices?: PlanVertex[];
}

export interface AxisPoint { x: number; y: number; z: number; heading: number }

const RAD = Math.PI / 180;

/** Where the plan puts the axis at `s`, and its heading in radians; past the last segment it runs straight on. */
export function planAt(a: Alignment, s: number): { x: number; y: number; heading: number } {
  let x = a.x0, y = a.y0, h = a.bearing * RAD, left = s;
  for (const seg of a.plan) {
    const len = Math.max(0, seg.length);
    const d = Math.min(left, len);
    if (seg.kind === 'arc' && seg.radius && Math.abs(seg.radius) > 1e-9) {
      const r = seg.radius, dh = d / r;
      x += r * (Math.sin(h + dh) - Math.sin(h));
      y -= r * (Math.cos(h + dh) - Math.cos(h));
      h += dh;
    } else {
      x += d * Math.cos(h);
      y += d * Math.sin(h);
    }
    left -= d;
    if (left <= 0) return { x, y, heading: h };
  }
  return { x: x + left * Math.cos(h), y: y + left * Math.sin(h), heading: h };
}

/** The profile's elevation at `s`: the grade lines, rounded by each curve within half its length of its point. */
export function profileAt(a: Alignment, s: number): number {
  const p = [...a.profile].sort((u, v) => u.s - v.s);
  if (p.length === 0) return 0;
  if (p.length === 1) return p[0]!.z;
  const grade = (i: number) => (p[i + 1]!.z - p[i]!.z) / Math.max(1e-9, p[i + 1]!.s - p[i]!.s);
  let k = p.findIndex((_, i) => i < p.length - 1 && s <= p[i + 1]!.s);
  if (k < 0) k = p.length - 2;
  let z = p[k]!.z + grade(k) * (s - p[k]!.s);
  for (let i = 1; i < p.length - 1; i++) {
    const L = Math.max(0, p[i]!.curve);
    if (L <= 0) continue;
    const g1 = grade(i - 1), g2 = grade(i), u = s - (p[i]!.s - L / 2);
    if (u <= 0 || u >= L) continue;
    z = p[i]!.z + g1 * (s - p[i]!.s) + ((g2 - g1) / (2 * L)) * u * u;
  }
  return z;
}

export function axisAt(a: Alignment, s: number): AxisPoint {
  const { x, y, heading } = planAt(a, s);
  return { x, y, z: profileAt(a, s), heading };
}

/** A point `t` to the left of the axis at `s`, `dz` above the profile. */
export function offsetPoint(a: Alignment, s: number, t: number, dz = 0): [number, number, number] {
  const p = axisAt(a, s);
  return [p.x - t * Math.sin(p.heading), p.y + t * Math.cos(p.heading), p.z + dz];
}

export function planLength(a: Alignment): number {
  return a.plan.reduce((n, seg) => n + Math.max(0, seg.length), 0);
}

/** A chainage as surveyors write it: kilometres + metres. */
export function formatChainage(m: number): string {
  const km = Math.floor(m / 1000), rest = m - km * 1000;
  return `${km}+${rest.toFixed(2).padStart(6, '0')}`;
}

/** A vertex of the plan as a road is drawn: the tangents meet at it, rounded by an arc of radius `r` (none at the ends). */
export interface PlanVertex { x: number; y: number; r: number }

/**
 * The plan of tangents and arcs through vertices: each interior vertex rounds its corner with its
 * arc, the radius cut down where the tangents on either side are too short for it. The start point
 * and bearing come from the first leg.
 */
export function planFromVertices(v: PlanVertex[]): Pick<Alignment, 'x0' | 'y0' | 'bearing' | 'plan'> {
  if (v.length < 2) return { x0: v[0]?.x ?? 0, y0: v[0]?.y ?? 0, bearing: 0, plan: [] };
  const legs = v.slice(1).map((p, i) => {
    const dx = p.x - v[i]!.x, dy = p.y - v[i]!.y, len = Math.hypot(dx, dy);
    return { len, dir: Math.atan2(dy, dx) };
  });
  const turns = v.map((p, i) => {
    if (i === 0 || i === v.length - 1 || legs[i - 1]!.len < 1e-9 || legs[i]!.len < 1e-9) return { delta: 0, r: 0, t: 0 };
    let delta = legs[i]!.dir - legs[i - 1]!.dir;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const half = Math.tan(Math.abs(delta) / 2);
    if (half < 1e-9 || !(p.r > 0)) return { delta, r: 0, t: 0 };
    const room = Math.min(legs[i - 1]!.len * (i - 1 === 0 ? 1 : 0.5), legs[i]!.len * (i + 1 === v.length - 1 ? 1 : 0.5));
    const r = Math.min(p.r, room / half);
    return { delta, r, t: r * half };
  });
  const plan: PlanSegment[] = [];
  legs.forEach((leg, i) => {
    const straight = leg.len - turns[i]!.t - turns[i + 1]!.t;
    if (straight > 1e-6) plan.push({ kind: 'tangent', length: straight });
    const turn = turns[i + 1]!;
    if (i < legs.length - 1 && turn.r > 0) plan.push({ kind: 'arc', length: turn.r * Math.abs(turn.delta), radius: Math.sign(turn.delta) * turn.r });
  });
  return { x0: v[0]!.x, y0: v[0]!.y, bearing: (legs[0]!.dir * 180) / Math.PI, plan };
}

/** The vertices of a plan of tangents and arcs: its start, the meeting point of the tangents at each arc, and its end. */
export function verticesFromPlan(a: Alignment): PlanVertex[] {
  const out: PlanVertex[] = [{ x: a.x0, y: a.y0, r: 0 }];
  let s = 0;
  for (const seg of a.plan) {
    const len = Math.max(0, seg.length);
    if (seg.kind === 'arc' && seg.radius && Math.abs(seg.radius) > 1e-9 && len > 1e-9) {
      const start = planAt(a, s);
      const half = len / Math.abs(seg.radius) / 2, t = Math.abs(seg.radius) * Math.tan(half);
      out.push({ x: start.x + t * Math.cos(start.heading), y: start.y + t * Math.sin(start.heading), r: Math.abs(seg.radius) });
    }
    s += len;
  }
  const end = planAt(a, s);
  out.push({ x: end.x, y: end.y, r: 0 });
  return out;
}
