/**
 * What a rectangular plate passes to the concrete under an axial force and a moment about either
 * axis: a uniform pressure over the part of the plate beyond a straight line, and the pull of the
 * anchors on the other side, each by its distance from the anchors the pressure is nearest to. With
 * a moment about one axis they are the block and the line of anchors `base-plate.ts` describes.
 *
 * mm, MPa, kN; moments in kN·mm, as the force times how far from the centre it acts.
 */
export type Point = [number, number];

export interface PlateForces {
  /** Pressure and the part of the plate it acts on, mm²; 0 and empty when the plate does not bear. */
  pressure: number; area: number; region: Point[];
  /** Pull of each anchor, kN, in the order given. */
  pulls: number[];
}

const STEPS = 10;

/** The part of a polygon where `u·p ≥ c`. */
function beyond(p: readonly Point[], u: Point, c: number): Point[] {
  const at = (q: Point) => q[0] * u[0] + q[1] * u[1] - c;
  return p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length]!, da = at(a), db = at(b), out: Point[] = da >= 0 ? [a] : [];
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    return out;
  });
}

/** Area and first moments of a polygon drawn counterclockwise. */
function moments(p: readonly Point[]): [number, number, number] {
  let A = 0, x = 0, y = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]!, k = a[0] * b[1] - b[0] * a[1]; A += k / 2; x += ((a[0] + b[0]) * k) / 6; y += ((a[1] + b[1]) * k) / 6; });
  return [A, x, y];
}

const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const none = (pulls: number[]): PlateForces => ({ pressure: 0, area: 0, region: [], pulls });

/** Root of a continuous function between two points where it changes sign (Illinois). */
function root(f: (x: number) => number, a: number, b: number, small: number): number {
  let fa = f(a), fb = f(b), side = 0, x = a;
  for (let k = 0; k < 80; k++) {
    x = (a * fb - b * fa) / (fb - fa);
    const y = f(x);
    if (Math.abs(y) <= small) break;
    if (y * fb > 0) { b = x; fb = y; if (side === 1) fa /= 2; side = 1; } else { a = x; fa = y; if (side === -1) fb /= 2; side = -1; }
  }
  return x;
}

/**
 * The forces under a plate of `N` by `B` with `P` down (negative, lifted) and its moments `mx`, `my`,
 * toward x and toward y, under a pressure of `limit` at most; null when nothing within it holds them.
 */
export function plateForces(N: number, B: number, anchors: readonly Point[], limit: number, P: number, mx: number, my: number): PlateForces | null {
  const sx = mx < 0 ? -1 : 1, sy = my < 0 ? -1 : 1, mirrored = anchors.map(([x, y]): Point => [x * sx, y * sy]);
  const found = quadrant(N, B, mirrored, limit, P, Math.abs(mx), Math.abs(my));
  return found && { ...found, region: found.region.map(([x, y]): Point => [x * sx, y * sy]) };
}

function quadrant(N: number, B: number, anchors: readonly Point[], limit: number, P: number, mx: number, my: number): PlateForces | null {
  const q = limit / 1000, n = anchors.length, plate = rectangle(-N / 2, -B / 2, N / 2, B / 2);
  if (P > 0) {
    const ex = mx / P, ey = my / P, a = N - 2 * ex, b = B - 2 * ey;
    if (a > 0 && b > 0 && P <= q * a * b) return { pressure: (1000 * P) / (a * b), area: a * b, region: rectangle(N / 2 - a, B / 2 - b, N / 2, B / 2), pulls: anchors.map(() => 0) };
  }
  const xx = anchors.reduce((s, [x]) => s + x * x, 0), yy = anchors.reduce((s, [, y]) => s + y * y, 0);
  if (P <= 0) {
    const hung = anchors.map(([x, y]) => -P / n - (mx ? (mx * x) / xx : 0) - (my ? (my * y) / yy : 0));
    if (hung.every((t) => t >= 0)) return none(hung);
  }
  const most = q * N * B;
  if (P > most || (!xx && mx) || (!yy && my)) return null;
  const small = 1e-9 * (Math.abs(P) * N + mx + my);
  const at = (u: Point, c: number) => {
    const region = beyond(plate, u, c), [area, gx, gy] = region.length > 2 ? moments(region) : [0, 0, 0];
    const along = anchors.map(([x, y]) => x * u[0] + y * u[1]), from = Math.min(c, Math.max(...along));
    const far = along.map((s) => Math.max(0, from - s)), sum = far.reduce((s, x) => s + x, 0), T = Math.max(0, q * area - P);
    const pulls = far.map((s) => (sum > 0 ? (T * s) / sum : 0)), ix = q * gx - anchors.reduce((s, [x], i) => s + pulls[i]! * x, 0) - mx, iy = q * gy - anchors.reduce((s, [, y], i) => s + pulls[i]! * y, 0) - my;
    return { region, area, pulls, held: sum > 0 || T <= 1e-9 * most, along: ix * u[0] + iy * u[1], across: iy * u[0] - ix * u[1] };
  };
  /** The narrowest part toward `u` that holds the moment in that direction, with the pull it needs. */
  const toward = (angle: number) => {
    const u: Point = angle === 0 ? [1, 0] : angle === Math.PI / 2 ? [0, 1] : [Math.cos(angle), Math.sin(angle)], end = (N * u[0] + B * u[1]) / 2;
    const first = P > 0 ? root((c) => q * (beyond(plate, u, c).length > 2 ? moments(beyond(plate, u, c))[0] : 0) - P, end, -end, 1e-9 * most) : end;
    let low = first, here = at(u, first);
    if (here.along >= -small) return here;
    for (let k = 1; k <= STEPS; k++) {
      const c = first + ((-end - first) * k) / STEPS, next = at(u, c);
      if (next.along >= 0) { const c0 = root((x) => at(u, x).along, low, c, small); here = at(u, c0); return here.held ? here : null; }
      if (!next.held) return null;
      low = c;
    }
    return null;
  };
  let lost = false;
  const across = (angle: number) => { const t = toward(angle); if (!t) lost = true; return t ? t.across : 0; };
  const angle = my === 0 ? 0 : mx === 0 ? Math.PI / 2 : root(across, 0, Math.PI / 2, 10 * small);
  const t = lost ? null : toward(angle);
  return t && { pressure: limit, area: t.area, region: t.region, pulls: t.pulls };
}

/**
 * How far a uniform pressure on `region` cantilevers a strip of plate past a line `from` the centre
 * across `axis`, mm: the length that bends it as much when it is all pressed. The strip bent most,
 * at either side.
 */
export function reachPast(region: readonly Point[], axis: 0 | 1, from: number, width: number): number {
  let most = 0;
  for (const at of [-0.5, 0, 0.5].map((k) => k * width * (1 - 1e-9))) for (const side of [-1, 1]) {
    const cut = region.flatMap((a, i) => {
      const b = region[(i + 1) % region.length]!, o = 1 - axis, da = a[o]! - at, db = b[o]! - at;
      return da * db <= 0 && da !== db ? [side * (a[axis]! + (da / (da - db)) * (b[axis]! - a[axis]!))] : [];
    });
    const end = Math.max(...cut, from) - from, start = Math.max(0, Math.min(...cut, Infinity) - from);
    if (cut.length && end > start) most = Math.max(most, Math.sqrt(end * end - start * start));
  }
  return most;
}

/** Where the anchors of a base stand: two lines of half of them each, ±`f` along N and over `width` along B. */
export function anchorPoints(count: number, f: number, width: number): Point[] {
  const n = Math.max(1, Math.floor(count / 2));
  return [-1, 1].flatMap((x) => Array.from({ length: n }, (_, k): Point => [x * f, n === 1 ? 0 : width * (k / (n - 1) - 0.5)]));
}
