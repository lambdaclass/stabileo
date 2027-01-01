import type { DimensionItem, PlanLevel, PlanSheet, Pt, WallItem } from './types';

export const dist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Positive counterclockwise in a y-up frame, so clockwise on a page image. */
export function signedArea(poly: readonly Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export const area = (poly: readonly Pt[]): number => Math.abs(signedArea(poly));

/** How much of an outline, of any shape, lies in a convex one. */
export function areaInConvex(poly: readonly Pt[], convex: readonly Pt[]): number {
  let out = [...poly];
  const turn = Math.sign(signedArea(convex));
  for (const [k, u] of convex.entries()) {
    const v = convex[(k + 1) % convex.length]!, inside = (p: Pt) => turn * ((v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]));
    out = out.flatMap((p, i) => {
      const q = out[(i + 1) % out.length]!, a = inside(p), b = inside(q);
      const cut = (): Pt => [p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)];
      return a >= 0 ? (b >= 0 ? [p] : [p, cut()]) : b > 0 ? [cut()] : [];
    });
  }
  return out.length > 2 ? area(out) : 0;
}

export function centroid(poly: readonly Pt[]): Pt {
  const A = signedArea(poly);
  if (Math.abs(A) < 1e-12) {
    const n = poly.length || 1;
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  }
  let cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const f = a[0] * b[1] - b[0] * a[1];
    cx += (a[0] + b[0]) * f;
    cy += (a[1] + b[1]) * f;
  }
  return [cx / (6 * A), cy / (6 * A)];
}

export function bbox(points: readonly Pt[]): { min: Pt; max: Pt } {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

export function pointInPolygon(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  if (L2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

export function scaleFromDimensions(dims: readonly DimensionItem[]): { metresPerUnit: number; spread: number; used: number } | null {
  const usable = dims.filter((d) => d.valueM > 0 && dist(d.a, d.b) > 0);
  if (!usable.length) return null;
  const longest = Math.max(...usable.map((d) => dist(d.a, d.b)));
  const kept = usable.filter((d) => dist(d.a, d.b) >= longest / 100);
  const ratios = kept.map((d) => d.valueM / dist(d.a, d.b)).sort((x, y) => x - y);
  const mid = ratios.length / 2;
  const metresPerUnit = ratios.length % 2 ? ratios[Math.floor(mid)]! : (ratios[mid - 1]! + ratios[mid]!) / 2;
  const spread = Math.max(...ratios.map((r) => Math.abs(r / metresPerUnit - 1)));
  return { metresPerUnit, spread, used: kept.length };
}

export function scaleFromTwoPoints(a: Pt, b: Pt, distanceM: number): number | null {
  const d = dist(a, b);
  return d > 0 && distanceM > 0 ? distanceM / d : null;
}

const STRAIGHTEN_DEG = 3;

export function straightenWalls(walls: readonly WallItem[]): WallItem[] {
  return walls.map((w) => {
    const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1];
    const ang = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
    if (ang > STRAIGHTEN_DEG && ang < 90 - STRAIGHTEN_DEG) return w;
    const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2;
    return ang <= STRAIGHTEN_DEG
      ? { ...w, a: [w.a[0], my], b: [w.b[0], my] }
      : { ...w, a: [mx, w.a[1]], b: [mx, w.b[1]] };
  });
}

export function mergeCollinearWalls(walls: readonly WallItem[], tol: number): WallItem[] {
  const out: WallItem[] = [];
  const used = new Set<number>();
  for (let i = 0; i < walls.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    let w = walls[i]!;
    for (let grew = true; grew;) {
      grew = false;
      for (let j = 0; j < walls.length; j++) {
        if (used.has(j)) continue;
        const v = walls[j]!;
        if (v.bearing !== w.bearing || !joinable(w, v, tol)) continue;
        w = spanOf(w, v);
        used.add(j);
        grew = true;
      }
    }
    out.push(w);
  }
  return out;
}

function joinable(w: WallItem, v: WallItem, tol: number): boolean {
  if (lineDistance(v.a, w.a, w.b) > tol || lineDistance(v.b, w.a, w.b) > tol) return false;
  const L = dist(w.a, w.b);
  if (L === 0) return false;
  const u: Pt = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
  const along = (p: Pt) => (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
  const [lo, hi] = [along(v.a), along(v.b)].sort((x, y) => x - y) as [number, number];
  return lo <= L + tol && hi >= -tol;
}

function lineDistance(p: Pt, a: Pt, b: Pt): number {
  const L = dist(a, b);
  if (L === 0) return dist(p, a);
  return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
}

function spanOf(w: WallItem, v: WallItem): WallItem {
  const dir: Pt = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
  const L = Math.hypot(dir[0], dir[1]) || 1;
  const u: Pt = [dir[0] / L, dir[1] / L];
  const along = (p: Pt) => (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
  const pts = [w.a, w.b, v.a, v.b].sort((p, q) => along(p) - along(q));
  const lo = along(pts[0]!), hi = along(pts[3]!);
  return { ...w, a: [w.a[0] + lo * u[0], w.a[1] + lo * u[1]], b: [w.a[0] + hi * u[0], w.a[1] + hi * u[1]], certainty: w.certainty === 'read' && v.certainty === 'read' ? 'read' : 'inferred' };
}

export const metres = (sheet: PlanSheet, units: number): number | null =>
  sheet.scale.metresPerUnit === null ? null : units * sheet.scale.metresPerUnit;

export const squareMetres = (sheet: PlanSheet, unitsSquared: number): number | null =>
  sheet.scale.metresPerUnit === null ? null : unitsSquared * sheet.scale.metresPerUnit ** 2;

export function expandLevels(levels: readonly PlanLevel[]): Array<{ name: string; elevationM: number; heightM: number; sheetId: string | null; of: string }> {
  const out: Array<{ name: string; elevationM: number; heightM: number; sheetId: string | null; of: string }> = [];
  for (const l of [...levels].sort((a, b) => a.elevationM - b.elevationM)) {
    const n = Math.max(1, Math.floor(l.repeats));
    for (let k = 0; k < n; k++) {
      out.push({ name: n > 1 ? `${l.name} ${k + 1}` : l.name, elevationM: l.elevationM + k * l.heightM, heightM: l.heightM, sheetId: l.sheetId, of: l.id });
    }
  }
  return out;
}

export function overlappingLevels(levels: readonly PlanLevel[]): string[] {
  const sorted = [...levels].sort((a, b) => a.elevationM - b.elevationM);
  const out: string[] = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const l = sorted[i]!, next = sorted[i + 1]!;
    if (l.elevationM + Math.max(1, l.repeats) * l.heightM > next.elevationM + 1e-6) out.push(l.id);
  }
  return out;
}
