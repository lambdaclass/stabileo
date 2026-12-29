import type { SectionMat } from './basis';
import { strainAt } from './section';

/** A bar about the centre of a b × h rectangle: x along b, y along h, m and m². */
export interface Bar2 { x: number; y: number; area: number }

export interface RectSection { b: number; h: number; bars: Bar2[] }

const KN = 1000;

const PX = new Float64Array(4), PY = new Float64Array(4), OX = new Float64Array(8), OY = new Float64Array(8);
const clip = { area: 0, cx: 0, cy: 0 };

/** The part of the rectangle in PX, PY with x·nx + y·ny ≥ limit, written into `clip`. */
function clipArea(nx: number, ny: number, limit: number): void {
  let m = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const px = PX[i]!, py = PY[i]!, qx = PX[j]!, qy = PY[j]!;
    const ip = px * nx + py * ny >= limit, iq = qx * nx + qy * ny >= limit;
    if (ip) { OX[m] = px; OY[m] = py; m++; }
    if (ip !== iq) {
      const sp = px * nx + py * ny, sq = qx * nx + qy * ny;
      const u = (limit - sp) / (sq - sp);
      OX[m] = px + u * (qx - px); OY[m] = py + u * (qy - py); m++;
    }
  }
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const px = OX[i]!, py = OY[i]!, qx = OX[j]!, qy = OY[j]!;
    const cr = px * qy - qx * py;
    a += cr; cx += (px + qx) * cr; cy += (py + qy) * cr;
  }
  a /= 2;
  if (Math.abs(a) < 1e-14) { clip.area = 0; clip.cx = 0; clip.cy = 0; } else { clip.area = Math.abs(a); clip.cx = cx / (6 * a); clip.cy = cy / (6 * a); }
}

/** Forces with the compressed side towards (cos θ, sin θ) and the neutral axis at c from the extreme fibre: N, Mx = ΣF·y, My = ΣF·x (kN, kN·m). */
export function rectState(s: RectSection, t: SectionMat, theta: number, c: number): { n: number; mx: number; my: number; epsT: number } {
  const nx = Math.cos(theta), ny = Math.sin(theta);
  const smax = (s.b / 2) * Math.abs(nx) + (s.h / 2) * Math.abs(ny);
  const a = t.lambda * c;
  PX[0] = -s.b / 2; PY[0] = -s.h / 2; PX[1] = s.b / 2; PY[1] = -s.h / 2; PX[2] = s.b / 2; PY[2] = s.h / 2; PX[3] = -s.b / 2; PY[3] = s.h / 2;
  clipArea(nx, ny, smax - a);
  const cc = t.sigmaC * clip.area * KN;
  let n = cc, mx = cc * clip.cy, my = cc * clip.cx, epsT = -Infinity;
  for (const bar of s.bars) {
    const depth = smax - (bar.x * nx + bar.y * ny);
    const eps = strainAt(t, depth, c, 2 * smax);
    epsT = Math.max(epsT, -eps);
    let sigma = Math.max(-t.fyd, Math.min(t.fydc, t.es * eps));
    if (sigma > 0 && depth < a) sigma -= t.sigmaC;
    const f = sigma * bar.area * KN;
    n += f; mx += f * bar.y; my += f * bar.x;
  }
  return { n, mx, my, epsT };
}

export function axialLimits(s: RectSection, t: SectionMat): { max: number; min: number } {
  const as = s.bars.reduce((x, b) => x + b.area, 0);
  return { max: (t.sigmaC * (s.b * s.h - as) + Math.min(t.fydc, t.es * 0.002) * as) * KN, min: -t.fyd * as * KN };
}

export function capacityAt(s: RectSection, t: SectionMat, theta: number, n: number): { mx: number; my: number } | null {
  const span = s.b + s.h;
  let lo = 1e-6 * span, hi = 200 * span;
  if (rectState(s, t, theta, hi).n < n || rectState(s, t, theta, lo).n > n) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (rectState(s, t, theta, mid).n > n) hi = mid; else lo = mid;
  }
  const r = rectState(s, t, theta, (lo + hi) / 2);
  return { mx: r.mx, my: r.my };
}

const ANGLES = 24;

interface ContourPoint { mx: number; my: number; alpha: number }

/** The moment contour at axial force n in the first quadrant (the bars are symmetric about both axes). */
export function contour(s: RectSection, t: SectionMat, n: number): ContourPoint[] {
  const pts: ContourPoint[] = [];
  for (let i = 0; i <= ANGLES; i++) {
    const theta = (Math.PI / 2) * i / ANGLES;
    const p = capacityAt(s, t, theta, n);
    if (p) pts.push({ mx: Math.max(0, p.mx), my: Math.max(0, p.my), alpha: Math.atan2(Math.max(0, p.mx), Math.max(0, p.my)) });
  }
  return pts.sort((p, q) => p.alpha - q.alpha);
}

const lastContour = new WeakMap<RectSection, { t: SectionMat; n: number; pts: ContourPoint[] }>();

/** The demands of a column mostly share their axial force: the contour of a section is kept for the last one asked. */
function contourAt(s: RectSection, t: SectionMat, n: number): ContourPoint[] {
  const last = lastContour.get(s);
  if (last?.t === t && last.n === n) return last.pts;
  const pts = contour(s, t, n);
  lastContour.set(s, { t, n, pts });
  return pts;
}

export function utilisation(s: RectSection, t: SectionMat, n: number, mx: number, my: number): number {
  const lim = axialLimits(s, t);
  if (n > lim.max) return n / Math.max(lim.max, 1e-9);
  if (n < lim.min) return n / Math.min(lim.min, -1e-9);
  const m = Math.hypot(mx, my);
  if (m < 1e-6) return n >= 0 ? n / Math.max(lim.max, 1e-9) : n / Math.min(lim.min, -1e-9);
  const pts = contourAt(s, t, n);
  if (pts.length < 2) return Number.POSITIVE_INFINITY;
  const alpha = Math.atan2(Math.abs(mx), Math.abs(my));
  const ux = Math.cos(alpha), uy = Math.sin(alpha);
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!, q = pts[i + 1]!;
    if (alpha < p.alpha - 1e-12 || alpha > q.alpha + 1e-12) continue;
    const dx = q.my - p.my, dy = q.mx - p.mx;
    const den = ux * dy - uy * dx;
    const r = Math.abs(den) < 1e-12 ? Math.hypot(p.my, p.mx) : (p.my * dy - p.mx * dx) / den;
    return r > 1e-9 ? m / r : Number.POSITIVE_INFINITY;
  }
  const near = alpha <= pts[0]!.alpha ? pts[0]! : pts[pts.length - 1]!;
  const r = Math.hypot(near.mx, near.my);
  return r > 1e-9 ? m / r : Number.POSITIVE_INFINITY;
}
