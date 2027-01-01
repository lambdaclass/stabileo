/** A straight run of the contour from (x0, y0) to (x1, y1), about the column's centre, m. */
interface Run { x0: number; y0: number; x1: number; y1: number }

export interface Contour { u: number; wx: number; wy: number; ex: number; ey: number }

/** u, the least W about each centroidal axis (8.1.6.3) and the centroid's offset from the column, every run of unit width. */
export function contourOf(runs: readonly Run[]): Contour {
  const len = (r: Run) => Math.hypot(r.x1 - r.x0, r.y1 - r.y0);
  const u = runs.reduce((s, r) => s + len(r), 0);
  const ex = runs.reduce((s, r) => s + len(r) * (r.x0 + r.x1) / 2, 0) / u, ey = runs.reduce((s, r) => s + len(r) * (r.y0 + r.y1) / 2, 0) / u;
  const second = (p: number, q: number, at: number, l: number) => l * ((p - at) ** 2 + (p - at) * (q - at) + (q - at) ** 2) / 3;
  const iy = runs.reduce((s, r) => s + second(r.x0, r.x1, ex, len(r)), 0), ix = runs.reduce((s, r) => s + second(r.y0, r.y1, ey, len(r)), 0);
  const far = (f: (r: Run) => number[], at: number) => Math.max(...runs.flatMap(f).map((v) => Math.abs(v - at)));
  return { u, wx: iy / far((r) => [r.x0, r.x1], ex), wy: ix / far((r) => [r.y0, r.y1], ey), ex, ey };
}

/**
 * The contour at h0/2 round a column of bx × by (8.1.6.1): closed inside a slab, open to the edge where the
 * column stands on one, its face taken flush with it. `edgeX` and `edgeY` say on which axis the slab ends.
 */
export function columnContour(bx: number, by: number, h0: number, edgeX: boolean, edgeY: boolean): Contour {
  const X = (bx + h0) / 2, Y = (by + h0) / 2, L = -bx / 2, B = -by / 2;
  const closed: Run[] = [{ x0: -X, y0: -Y, x1: X, y1: -Y }, { x0: X, y0: -Y, x1: X, y1: Y }, { x0: X, y0: Y, x1: -X, y1: Y }, { x0: -X, y0: Y, x1: -X, y1: -Y }];
  if (!edgeX && !edgeY) return contourOf(closed);
  const open: Run[] = edgeX && edgeY
    ? [{ x0: X, y0: B, x1: X, y1: Y }, { x0: X, y0: Y, x1: L, y1: Y }]
    : edgeX
      ? [{ x0: L, y0: -Y, x1: X, y1: -Y }, { x0: X, y0: -Y, x1: X, y1: Y }, { x0: X, y0: Y, x1: L, y1: Y }]
      : [{ x0: -X, y0: B, x1: -X, y1: Y }, { x0: -X, y0: Y, x1: X, y1: Y }, { x0: X, y0: Y, x1: X, y1: B }];
  return contourOf(open);
}

/**
 * F/Fb,u + Mx/Mbx,u + My/Mby,u (8.1.6.3), kN and kN·m: mx turns the column about x, my about y, each
 * already halved (8.1.6.1); an open contour adds F times its centroid's offset. The moments' share counts
 * up to half the force's.
 */
export function punchingRatio(c: Contour, rbt: number, h0: number, f: number, mx: number, my: number): { force: number; moments: number; ratio: number } {
  const force = f / (rbt * 1000 * c.u * h0);
  const my0 = Math.abs(my) + f * Math.abs(c.ex), mx0 = Math.abs(mx) + f * Math.abs(c.ey);
  const moments = my0 / (rbt * 1000 * c.wx * h0) + mx0 / (rbt * 1000 * c.wy * h0);
  return { force, moments, ratio: force + Math.min(moments, 0.5 * force) };
}
