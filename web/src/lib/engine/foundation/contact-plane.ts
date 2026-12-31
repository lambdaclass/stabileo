/**
 * The plane of soil pressure under a rigid rectangle pressed off its middle, integrated exactly over
 * the polygon it touches the ground on: for a contact too narrow for a grid of cells.
 */

type Point = readonly [number, number];
type Triple = [number, number, number];

/** The part of a convex polygon where p + q·x + r·y is not negative. */
function keep(poly: readonly Point[], [p, q, r]: Readonly<Triple>): Point[] {
  const out: Point[] = [], value = ([x, y]: Point) => p + q * x + r * y;
  poly.forEach((from, i) => {
    const to = poly[(i + 1) % poly.length]!, f = value(from), t = value(to);
    if (f >= 0) out.push(from);
    if ((f > 0 && t < 0) || (f < 0 && t > 0)) { const s = f / (f - t); out.push([from[0] + s * (to[0] - from[0]), from[1] + s * (to[1] - from[1])]); }
  });
  return out;
}

/** ∫1, ∫x, ∫y, ∫x², ∫xy, ∫y² over a polygon, as the matrix of [1, x, y]·[1, x, y]ᵀ. */
function moments(poly: readonly Point[]): [Triple, Triple, Triple] {
  let A = 0, X = 0, Y = 0, XX = 0, XY = 0, YY = 0;
  const [ox, oy] = poly[0] ?? [0, 0];
  for (let i = 1; i < poly.length - 1; i++) {
    const [ax, ay] = poly[i]!, [bx, by] = poly[i + 1]!, area = ((ax - ox) * (by - oy) - (bx - ox) * (ay - oy)) / 2;
    const sx = ox + ax + bx, sy = oy + ay + by;
    A += area; X += (area * sx) / 3; Y += (area * sy) / 3;
    XX += (area * (sx * sx + ox * ox + ax * ax + bx * bx)) / 12;
    YY += (area * (sy * sy + oy * oy + ay * ay + by * by)) / 12;
    XY += (area * (sx * sy + ox * oy + ax * ay + bx * by)) / 12;
  }
  return [[A, X, Y], [X, XX, XY], [Y, XY, YY]];
}

const dot = (p: Readonly<Triple>, q: Readonly<Triple>): number => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/** The plane whose resultant over a contact of these moments is 1 at the origin. */
function unitAtOrigin([[A, X, Y], [, XX, XY], [, , YY]]: readonly [Triple, Triple, Triple]): Triple {
  const c0 = XX * YY - XY * XY, c1 = Y * XY - X * YY, c2 = X * XY - Y * XX, det = A * c0 + X * c1 + Y * c2;
  return [c0 / det, c1 / det, c2 / det];
}

export interface ContactPlane {
  plane: { a: number; b: number; c: number };
  qMax: number;
  /** Share of the base in contact. */
  contact: number;
  /** The soil's force between two lines across `dir`, kN. */
  between(dir: 'x' | 'y', lo: number, hi: number): number;
}

/**
 * The plane in equilibrium with a load N at (eB, eL) inside the base. Each side is measured from the
 * load and in units of its distance to the nearer edge, so a sliver is as well scaled as a full base.
 * The plane is the least of a convex function; the step is cut until that function falls. Null where it does not settle.
 */
export function contactPlane(B: number, L: number, N: number, eB: number, eL: number): ContactPlane | null {
  const ux = B / 2 - Math.abs(eB), uy = L / 2 - Math.abs(eL);
  if (!(ux > 0) || !(uy > 0) || !(N > 0)) return null;
  const sx = eB < 0 ? -1 : 1, sy = eL < 0 ? -1 : 1, farX = 1 - B / ux, farY = 1 - L / uy;
  const base: Point[] = [[farX, farY], [1, farY], [1, 1], [farX, 1]];
  const energy = (p: Triple) => { const m = moments(keep(base, p)); return { m, value: dot(p, [dot(m[0], p), dot(m[1], p), dot(m[2], p)]) / 2 - p[0] }; };
  let p: Triple = [1, farX < -2 ? 0.5 : 0, farY < -2 ? 0.5 : 0], now = energy(p), settled = false;
  for (let k = 0; k < 200 && !settled; k++) {
    const next = unitAtOrigin(now.m), step = next.map((v, i) => v - p[i]!) as Triple;
    if (!step.every(Number.isFinite)) return null;
    let s = 1, trial = energy(next);
    let at = next;
    while (trial.value > now.value + 1e-15 && s > 1e-6) { s /= 2; at = p.map((v, i) => v + s * step[i]!) as Triple; trial = energy(at); }
    p = at; now = trial;
    settled = Math.abs(dot(now.m[0], p) - 1) < 1e-10 && Math.abs(dot(now.m[1], p)) < 1e-10 && Math.abs(dot(now.m[2], p)) < 1e-10;
  }
  if (!settled) return null;
  const scale = N / (ux * uy), touching = keep(base, p);
  const plane = { a: scale * (p[0] - (p[1] * Math.abs(eB)) / ux - (p[2] * Math.abs(eL)) / uy), b: (scale * sx * p[1]) / ux, c: (scale * sy * p[2]) / uy };
  const between = (dir: 'x' | 'y', lo: number, hi: number): number => {
    const [s, e, u] = dir === 'x' ? [sx, Math.abs(eB), ux] : [sy, Math.abs(eL), uy];
    const [from, to] = [(s * lo - e) / u, (s * hi - e) / u].sort((q, r) => q - r) as [number, number];
    const line = (at: number, sign: 1 | -1): Triple => (dir === 'x' ? [-sign * at, sign, 0] : [-sign * at, 0, sign]);
    return N * dot(moments(keep(keep(touching, line(from, 1)), line(to, -1)))[0], p);
  };
  return { plane, qMax: scale * Math.max(...base.map(([x, y]) => p[0] + p[1] * x + p[2] * y)), contact: (now.m[0][0] * ux * uy) / (B * L), between };
}
