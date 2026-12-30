import { ES, balancedAxis, nominalOf, phiOf, type Aci08Mat } from './basis';
import { strainAt } from './section';

/** A bar about the centre of a b × h rectangle: x along b, y along h, m and m². */
export interface Bar2 { x: number; y: number; area: number }
export interface RectSection { b: number; h: number; bars: Bar2[] }

const KN = 1000, ANGLES = 24;
const PX = new Float64Array(4), PY = new Float64Array(4), OX = new Float64Array(8), OY = new Float64Array(8);
const clip = { area: 0, cx: 0, cy: 0 };

function clipCompressed(nx: number, ny: number, limit: number): void {
  let m = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, px = PX[i]!, py = PY[i]!, qx = PX[j]!, qy = PY[j]!;
    const sp = px * nx + py * ny, sq = qx * nx + qy * ny;
    if (sp >= limit) { OX[m] = px; OY[m] = py; m++; }
    if (sp >= limit !== sq >= limit) {
      const u = (limit - sp) / (sq - sp);
      OX[m] = px + u * (qx - px); OY[m] = py + u * (qy - py); m++;
    }
  }
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, cross = OX[i]! * OY[j]! - OX[j]! * OY[i]!;
    a += cross; cx += (OX[i]! + OX[j]!) * cross; cy += (OY[i]! + OY[j]!) * cross;
  }
  a /= 2;
  const flat = Math.abs(a) < 1e-14;
  clip.area = flat ? 0 : Math.abs(a); clip.cx = flat ? 0 : cx / (6 * a); clip.cy = flat ? 0 : cy / (6 * a);
}

function nominal(s: RectSection, t: Aci08Mat, nx: number, ny: number, far: number, c: number): { n: number; mx: number; my: number; epsT: number } {
  const a = t.beta1 * c;
  PX[0] = -s.b / 2; PY[0] = -s.h / 2; PX[1] = s.b / 2; PY[1] = -s.h / 2; PX[2] = s.b / 2; PY[2] = s.h / 2; PX[3] = -s.b / 2; PY[3] = s.h / 2;
  clipCompressed(nx, ny, far - a);
  const cc = 0.85 * t.fc * clip.area * KN;
  let n = cc, mx = cc * clip.cy, my = cc * clip.cx, epsT = -Infinity;
  for (const bar of s.bars) {
    const depth = far - (bar.x * nx + bar.y * ny), eps = strainAt(depth, c);
    epsT = Math.max(epsT, -eps);
    let sigma = Math.max(-t.fy, Math.min(t.fy, ES * eps));
    if (sigma > 0 && depth < a) sigma -= 0.85 * t.fc;
    const f = sigma * bar.area * KN;
    n += f; mx += f * bar.y; my += f * bar.x;
  }
  return { n, mx, my, epsT };
}

const balancedForce = (s: RectSection, t: Aci08Mat, nx: number, ny: number, far: number): number =>
  nominal(s, t, nx, ny, far, balancedAxis(t, s.bars.reduce((w, bar) => Math.max(w, far - (bar.x * nx + bar.y * ny)), 0))).n;

/** Design forces with the compressed side towards (cos θ, sin θ) and the neutral axis at c from its extreme fibre: φN, φΣF·y, φΣF·x (kN, kN·m). */
export function rectState(s: RectSection, t: Aci08Mat, theta: number, c: number): { n: number; mx: number; my: number; epsT: number; phi: number } {
  const nx = Math.cos(theta), ny = Math.sin(theta), far = (s.b / 2) * Math.abs(nx) + (s.h / 2) * Math.abs(ny);
  const { n, mx, my, epsT } = nominal(s, t, nx, ny, far, c);
  const phi = phiOf(t, epsT, n, s.b * s.h, () => balancedForce(s, t, nx, ny, far));
  return { n: phi * n, mx: phi * mx, my: phi * my, epsT, phi };
}

/** 10.3.6: φPn,max = cap·φ·[0.85·f'c·(Ag − Ast) + fy·Ast]; in tension 0.90·fy·Ast. */
export function axialLimits(s: RectSection, t: Aci08Mat): { max: number; min: number } {
  const as = s.bars.reduce((x, b) => x + b.area, 0);
  return { max: t.set.axialCap * t.set.phiTies * (0.85 * t.fc * (s.b * s.h - as) + t.fy * as) * KN, min: -0.9 * t.fy * as * KN };
}

export function capacityAt(s: RectSection, t: Aci08Mat, theta: number, pu: number): { mx: number; my: number; c: number } | null {
  const span = s.b + s.h;
  let lo = 1e-6 * span, hi = 200 * span;
  const nx = Math.cos(theta), ny = Math.sin(theta), far = (s.b / 2) * Math.abs(nx) + (s.h / 2) * Math.abs(ny);
  const pn = nominalOf(t, pu, s.b * s.h, () => balancedForce(s, t, nx, ny, far)), target = pn ?? pu;
  const axial = (c: number) => (pn === null ? rectState(s, t, theta, c) : nominal(s, t, nx, ny, far, c)).n;
  if (axial(hi) < target || axial(lo) > target) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (axial(mid) > target) hi = mid; else lo = mid;
  }
  const c = (lo + hi) / 2, r = rectState(s, t, theta, c);
  return { mx: r.mx, my: r.my, c };
}

/** The nominal moments and the neutral axis at Pn, kN and + in compression, with the compressed side towards (cos θ, sin θ); null past the section's own forces. */
export function nominalAt(s: RectSection, t: Aci08Mat, theta: number, pn: number): { mx: number; my: number; c: number } | null {
  const nx = Math.cos(theta), ny = Math.sin(theta), far = (s.b / 2) * Math.abs(nx) + (s.h / 2) * Math.abs(ny);
  let lo = 1e-6 * (s.b + s.h), hi = 200 * (s.b + s.h);
  const axial = (c: number) => nominal(s, t, nx, ny, far, c).n;
  if (axial(hi) < pn || axial(lo) > pn) return null;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (axial(mid) > pn) hi = mid; else lo = mid; }
  const c = (lo + hi) / 2, r = nominal(s, t, nx, ny, far, c);
  return { mx: r.mx, my: r.my, c };
}

const axialRatio = (lim: { max: number; min: number }, pu: number): number => (pu >= 0 ? pu / Math.max(lim.max, 1e-9) : pu / Math.min(lim.min, -1e-9));

/** The design moment at Pu about one axis alone, kN·m; 0 past the section's axial limits. */
export function uniaxialMoment(s: RectSection, t: Aci08Mat, theta: number, pu: number): number {
  const lim = axialLimits(s, t), p = pu > lim.max || pu < lim.min ? null : capacityAt(s, t, theta, pu);
  return p ? Math.abs(Math.abs(Math.cos(theta)) > 0.5 ? p.my : p.mx) : 0;
}

/** The ratio about one axis alone, as a wall reads it. */
export function uniaxialRatio(s: RectSection, t: Aci08Mat, theta: number, pu: number, m: number): number {
  const lim = axialLimits(s, t);
  if (pu > lim.max || pu < lim.min || m < 1e-6) return axialRatio(lim, pu);
  const p = capacityAt(s, t, theta, pu), cap = p ? Math.abs(Math.abs(Math.cos(theta)) > 0.5 ? p.my : p.mx) : 0;
  return cap > 1e-9 ? m / cap : Number.POSITIVE_INFINITY;
}

export type Contour = Array<{ mx: number; my: number; alpha: number }>;

/** The design moments at Pu over the first quadrant, for bars symmetric about both axes. */
export function contour(s: RectSection, t: Aci08Mat, pu: number): Contour {
  const pts: Contour = [];
  for (let i = 0; i <= ANGLES; i++) {
    const p = capacityAt(s, t, (Math.PI / 2) * i / ANGLES, pu);
    if (!p) continue;
    const mx = Math.max(0, p.mx), my = Math.max(0, p.my);
    pts.push({ mx, my, alpha: Math.atan2(mx, my) });
  }
  return pts.sort((p, q) => p.alpha - q.alpha);
}

export function utilisation(s: RectSection, t: Aci08Mat, pu: number, mx: number, my: number): number {
  const lim = axialLimits(s, t), m = Math.hypot(mx, my);
  if (pu > lim.max || pu < lim.min || m < 1e-6) return axialRatio(lim, pu);
  const pts = contour(s, t, pu);
  if (pts.length < 2) return Number.POSITIVE_INFINITY;
  const alpha = Math.atan2(Math.abs(mx), Math.abs(my)), ux = Math.cos(alpha), uy = Math.sin(alpha);
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!, q = pts[i + 1]!;
    if (alpha < p.alpha - 1e-12 || alpha > q.alpha + 1e-12) continue;
    const dx = q.my - p.my, dy = q.mx - p.mx, den = ux * dy - uy * dx;
    const r = Math.abs(den) < 1e-12 ? Math.hypot(p.my, p.mx) : (p.my * dy - p.mx * dx) / den;
    return r > 1e-9 ? m / r : Number.POSITIVE_INFINITY;
  }
  const near = alpha <= pts[0]!.alpha ? pts[0]! : pts[pts.length - 1]!, r = Math.hypot(near.mx, near.my);
  return r > 1e-9 ? m / r : Number.POSITIVE_INFINITY;
}
