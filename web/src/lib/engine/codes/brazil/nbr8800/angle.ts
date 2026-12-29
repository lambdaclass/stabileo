import type { AngleParams, SteelDesignParams } from '../../argentina/cirsoc301';
import { GAMMA_A1, chiOf, effectiveWidth, line, note, round, type Steps } from './section';

export const legLimit = (fy: number, E: number): number => 0.45 * Math.sqrt(E / fy);

/** One angle with sharp corners, in mm: principal axes w (major) and z (minor). */
export interface AngleGeometry {
  bl: number; bs: number; t: number;
  /** The area radii of gyration are read with, and the one a strength multiplies: the larger and the smaller of the catalogue's and the plates'. */
  A: number; strengthArea: number;
  /** About the axes parallel to the short and to the long leg. */
  iParShort: number; iParLong: number;
  Iw: number; Iz: number; Ww: number; Wz: number; J: number;
  /** From the axis parallel to the short leg to the major principal one. */
  theta: number;
  shearCentre: readonly [number, number];
  betaW: number;
  /** Centroid from the back of the long leg and from the back of the short one. */
  cLong: number; cShort: number;
}

export function angleGeometry(a: AngleParams): AngleGeometry | null {
  const bl = a.legLong * 1e3, bs = a.legShort * 1e3, t = a.t * 1e3;
  if (!(bl >= bs && t > 0 && bs > 2 * t)) return null;
  const rects = [[0, t, 0, bl], [t, bs, 0, t]] as const;
  const area = t * (bl + bs - t);
  const first = (i: 0 | 2) => rects.reduce((s, r) => s + (r[1] - r[0]) * (r[3] - r[2]) * (r[i] + r[i + 1]!) / 2, 0) / area;
  const xc = first(0), yc = first(2), gauss = 1 / Math.sqrt(3);
  const integrate = (f: (x: number, y: number) => number) => {
    let sum = 0;
    for (const [x0, x1, y0, y1] of rects) for (const a1 of [-gauss, gauss]) for (const b1 of [-gauss, gauss]) {
      sum += f((x0 + x1) / 2 + a1 * (x1 - x0) / 2 - xc, (y0 + y1) / 2 + b1 * (y1 - y0) / 2 - yc) * (x1 - x0) * (y1 - y0) / 4;
    }
    return sum;
  };
  const ixx = integrate((_, y) => y * y), iyy = integrate((x) => x * x), ixy = integrate((x, y) => x * y);
  const theta = 0.5 * Math.atan2(-2 * ixy, ixx - iyy), c = Math.cos(theta), sn = Math.sin(theta);
  const w = (x: number, y: number) => x * c + y * sn, z = (x: number, y: number) => -x * sn + y * c;
  const iw0 = integrate((x, y) => z(x, y) ** 2), iz0 = integrate((x, y) => w(x, y) ** 2);
  const sc = [w(t / 2 - xc, t / 2 - yc), z(t / 2 - xc, t / 2 - yc)] as const;
  const k = Math.min(1, a.iParLong ? a.iParLong * 1e12 / iyy : 1, a.iParShort ? a.iParShort * 1e12 / ixx : 1);
  const corners = [[0, 0], [bs, 0], [bs, t], [t, t], [t, bl], [0, bl]] as const;
  const reach = (f: (x: number, y: number) => number) => Math.max(...corners.map(([x, y]) => Math.abs(f(x - xc, y - yc))));
  const given = a.area ? a.area * 1e6 : area;
  return {
    bl, bs, t, A: Math.max(given, area), strengthArea: Math.min(given, area),
    iParShort: k * ixx, iParLong: k * iyy, Iw: k * iw0, Iz: k * iz0, Ww: k * iw0 / reach(z), Wz: k * iz0 / reach(w),
    J: (bl + bs - t) * t ** 3 / 3, theta, shearCentre: sc,
    betaW: Math.abs(integrate((x, y) => z(x, y) * (w(x, y) ** 2 + z(x, y) ** 2)) / iw0 - 2 * sc[1]),
    cLong: xc, cShort: yc,
  };
}

/** The area an angle loses to local buckling of its legs at `chi` (5.3.4.2), mm². */
export function legLoss(g: AngleGeometry, fy: number, E: number, chi: number): number {
  const lim = legLimit(fy, E);
  return [g.bl, g.bs].reduce((s, b) => s + (b - effectiveWidth(b, g.t, lim, 'AL', chi)) * g.t, 0);
}

export interface AnglePrincipal { MwRd: number; MzRd: number; theta: number }

/**
 * A single angle in bending by 5.5.2.3, the elastic stresses of any section: yielding, the legs'
 * local buckling, and about the major axis the elastic critical moment through χ. kN·m.
 */
export function anglePrincipal(g: AngleGeometry, p: Pick<SteelDesignParams, 'Fy' | 'E' | 'Lb' | 'Cb'>, steps: Steps): AnglePrincipal {
  const { Fy: fy, E } = p;
  const legs = Math.min(...[g.bl, g.bs].map((b) => effectiveWidth(b, g.t, legLimit(fy, E), 'AL', 1) / b));
  const myw = fy * g.Ww * legs / 1e6, myz = fy * g.Wz * legs / 1e6;
  let chi = 1;
  const Lb = p.Lb * 1e3;
  if (Lb > 0) {
    const rz = Math.sqrt(g.Iz / g.A), x = -4.4 * (g.bl > g.bs * (1 + 1e-9) ? g.betaW : 0) * rz / (Lb * g.t);
    const mcr = 9 * E * g.A * rz * g.t * Math.min(p.Cb ?? 1, 1.5) / (8 * Lb) * (Math.sqrt(1 + x * x) + x) / 1e6;
    chi = chiOf(Math.sqrt(fy * g.Ww / 1e6 / mcr));
    steps.push(line('Mcr', '9·E·A·rz·t·Cb/(8·Lb)·[√(1 + x²) + x]', mcr, 'kN·m'));
  }
  const MwRd = chi * myw / GAMMA_A1, MzRd = myz / GAMMA_A1;
  steps.push(note('angle.principal', { theta: round(Math.abs(g.theta) * 180 / Math.PI, 1), chi: round(chi), mw: round(MwRd), mz: round(MzRd) }));
  return { MwRd, MzRd, theta: g.theta };
}

/** A moment about the geometric axis parallel to the long leg (or to the short one), carried on the principal axes. */
export function resolvedAngleMoment(r: AnglePrincipal, parallelToLong: boolean): number {
  const c = Math.abs(Math.cos(r.theta)), s = Math.abs(Math.sin(r.theta));
  const [cw, cz] = parallelToLong ? [s, c] : [c, s];
  return 1 / (cw / r.MwRd + cz / r.MzRd);
}

export interface DoubleAngle {
  g: AngleGeometry; longBack: boolean; gap: number;
  /** Leg along the web and outstanding leg. */
  web: number; out: number;
  A: number; Ix: number; Iy: number; rx: number; ry: number; rmin: number;
  /** Centroid from the outer face of the outstanding legs. */
  yc: number; J: number;
}

export function doubleAngle(a: AngleParams): DoubleAngle | null {
  const g = angleGeometry(a);
  if (!g) return null;
  const longBack = (a.backToBack ?? 'long') === 'long', gap = Math.max(0, (a.gap ?? 0) * 1e3), A = 2 * g.A;
  const [ix, iy, back, yc] = longBack ? [g.iParShort, g.iParLong, g.cLong, g.cShort] : [g.iParLong, g.iParShort, g.cShort, g.cLong];
  const Ix = 2 * ix, Iy = 2 * (iy + g.A * (back + gap / 2) ** 2);
  return {
    g, longBack, gap, web: longBack ? g.bl : g.bs, out: longBack ? g.bs : g.bl,
    A, Ix, Iy, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), rmin: Math.sqrt(g.Iz / g.A), yc, J: 2 * g.J,
  };
}
