/**
 * EN 1993-1-1 for a channel, a tee and an angle, as the member checker reads them: the class of
 * Table 5.2 (a class 4 section is refused), the moduli of the real outline (the least fibre of a
 * monosymmetric section; an angle's from unsymmetric bending, either orientation), the buckling
 * curves of Table 6.2, and what 6.3.1.4 needs. All in m, from the section as the model holds it.
 * 6.2.9.1 gives no plastic interaction for these sections, so a tee and an angle are read
 * elastically throughout, and a channel whenever it carries an axial force with bending.
 *
 * The checker is property-driven, so these sections take its flexural buckling, section and
 * interaction expressions with these properties. An angle buckles about its principal axes, both
 * over the longer of the member's buckling lengths since they do not follow its braced axes. A
 * tee or an angle has no lateral-torsional buckling expression in EN 1993-1-1, so the checker is
 * given none and a bending demand over an unbraced length is named, not checked; a channel is
 * symmetric about the axis it bends about, so the doubly symmetric Mcr holds, with the load on its
 * top flange.
 */
import type { Section } from '../../../store/model.svelte';
import { steelSectionConstants } from '../../steel/section-constants';

export type OpenShape = 'U' | 'T' | 'L';

export interface OpenProps {
  shape: OpenShape;
  A: number;
  /** Second moments the checker buckles about: the section's own axes, an angle's principal ones. */
  Iy: number; Iz: number;
  J: number; Cw: number;
  Wely: number; Welz: number; Wply: number; Wplz: number;
  h: number; b: number; tw: number; tf: number;
  Aw: number; AwWeak: number;
  cls: 1 | 2 | 3;
  curves: { y: 'b' | 'c'; z: 'b' | 'c'; lt: 'd' };
  /**
   * 6.3.1.4: the principal second moments, the shear centre's offsets from the centroid along each
   * of those axes, It and Iw.
   */
  torsion: { i1: number; i2: number; o1: number; o2: number; It: number; Iw: number };
  /** The axis a bending demand over an unbraced length is not checked about: none for a channel, every axis for an angle. */
  ltbUnchecked: 'y' | 'z' | 'any' | null;
  /** Height of a top-flange load above the shear centre, for a channel's Mcr. */
  zg?: number;
  /** Clear depth of the web for 6.2.6(6), a channel's only. */
  webSlenderness: number | null;
}

const SHAPES: ReadonlySet<string> = new Set(['U', 'C', 'T', 'L']);

function classOf(eps: number, outstands: number[], internal?: { ct: number; compressed: boolean }): 1 | 2 | 3 | 4 {
  const out = Math.max(...outstands);
  const byOut = out <= 9 * eps ? 1 : out <= 10 * eps ? 2 : out <= 14 * eps ? 3 : 4;
  if (!internal) return byOut;
  const [a, b, c] = internal.compressed ? [33, 38, 42] : [72, 83, 124];
  const byWeb = internal.ct <= a * eps ? 1 : internal.ct <= b * eps ? 2 : internal.ct <= c * eps ? 3 : 4;
  return Math.max(byOut, byWeb) as 1 | 2 | 3 | 4;
}

/** The section as EN 1993-1-1 reads a channel, a tee or an angle; null for any other shape. */
export function ec3OpenProps(sec: Section, fy: number, compressed: boolean): OpenProps | { skip: string } | null {
  const shape = sec.shape === 'C' ? 'U' : sec.shape;
  if (!shape || !SHAPES.has(shape)) return null;
  const A = sec.a, Iy = sec.iy ?? 0, Iz = sec.iz;
  if (!(A > 0 && Iy > 0 && Iz > 0)) return { skip: 'otherCodes.skip.noProperties' };
  const h = sec.h ?? 0, b = sec.b ?? 0;
  if (!(h > 0 && b > 0)) return { skip: 'otherCodes.skip.noDimensions' };
  const eps = Math.sqrt(235 / fy);
  const k = steelSectionConstants(sec as never);
  if (shape === 'U') {
    const tw = sec.tw ?? 0, tf = sec.tf ?? 0;
    if (!(tw > 0 && tf > 0 && 2 * tf < h && tw < b)) return { skip: 'otherCodes.skip.noThickness' };
    const cls = classOf(eps, [(b - tw) / tf], { ct: (h - 2 * tf) / tw, compressed });
    if (cls === 4) return { skip: 'otherCodes.skip.ec3Class4' };
    const aw = h * tw, af = (b - tw) * tf;
    const xbar = (aw * tw / 2 + 2 * af * (tw + (b - tw) / 2)) / (aw + 2 * af);
    const hp = h - tf, bp = b - tw / 2;
    const e = (3 * bp * bp * tf) / (6 * bp * tf + hp * tw);
    const Cw = k.Cw ?? (tf * bp ** 3 * hp ** 2 / 12) * (3 * bp * tf + 2 * hp * tw) / (6 * bp * tf + hp * tw);
    const J = k.J > 0 ? k.J : (2 * bp * tf ** 3 + hp * tw ** 3) / 3;
    const Welz = Iz / Math.max(xbar, b - xbar);
    return {
      shape, A, Iy, Iz, J, Cw, h, b, tw, tf, cls,
      Wely: Iy / (h / 2), Welz, Wply: k.Zx ?? tw * h * h / 4 + (b - tw) * tf * (h - tf), Wplz: k.Zy ?? Welz,
      Aw: (h - 2 * tf) * tw, AwWeak: 2 * b * tf,
      curves: { y: 'c', z: 'c', lt: 'd' },
      torsion: { i1: Iy, i2: Iz, o1: e + xbar - tw / 2, o2: 0, It: J, Iw: Cw },
      ltbUnchecked: null, zg: h / 2, webSlenderness: (h - 2 * tf) / tw,
    };
  }
  if (shape === 'T') {
    const tw = sec.tw ?? 0, tf = sec.tf ?? 0;
    if (!(tw > 0 && tf > 0 && tf < h && tw < b)) return { skip: 'otherCodes.skip.noThickness' };
    const cls = classOf(eps, [(b - tw) / 2 / tf, (h - tf) / tw]);
    if (cls === 4) return { skip: 'otherCodes.skip.ec3Class4' };
    const af = b * tf, as = (h - tf) * tw;
    const ybar = (af * tf / 2 + as * (tf + (h - tf) / 2)) / (af + as);
    const J = k.J > 0 ? k.J : (b * tf ** 3 + (h - tf / 2) * tw ** 3) / 3;
    const Cw = (tf ** 3 * b ** 3) / 144 + (tw ** 3 * (h - tf / 2) ** 3) / 36;
    const Wely = Iy / Math.max(ybar, h - ybar), Welz = Iz / (b / 2);
    return {
      shape, A, Iy, Iz, J, Cw, h, b, tw, tf, cls,
      Wely, Welz, Wply: Wely, Wplz: Welz,
      Aw: (h - tf) * tw, AwWeak: b * tf,
      curves: { y: 'c', z: 'c', lt: 'd' },
      torsion: { i1: Iz, i2: Iy, o1: ybar - tf / 2, o2: 0, It: J, Iw: Cw },
      ltbUnchecked: Iy >= Iz ? 'y' : 'z', webSlenderness: null,
    };
  }
  const t = sec.t ?? sec.tw ?? sec.tf ?? 0;
  const H = Math.max(h, b), B = Math.min(h, b);
  if (!(t > 0 && 2 * t < B)) return { skip: 'otherCodes.skip.noThickness' };
  // Table 5.2 sheet 3 under compression; in bending alone, each leg as an outstand.
  const class3 = compressed ? H / t <= 15 * eps && (B + H) / (2 * t) <= 11.5 * eps : (H - t) / t <= 14 * eps;
  if (!class3) return { skip: 'otherCodes.skip.ec3Class4' };
  const g = angleGeometry(H, B, t);
  const s = Math.min(1, Math.max(Iy, Iz) / Math.max(g.ixx, g.iyy), Math.min(Iy, Iz) / Math.min(g.ixx, g.iyy));
  const [ixx, iyy, ixy, iu, iv] = [g.ixx * s, g.iyy * s, Math.abs(g.ixy) * s, g.iu * s, g.iv * s];
  const D = ixx * iyy - ixy * ixy;
  // σ = Mx·(Iyy·y − Ixy·x)/D for a moment about the axis parallel to the short leg; the leg the angle
  // turns towards decides the sign of Ixy, so both are read.
  const reach = (f: (x: number, y: number, sgn: number) => number) => Math.max(...[1, -1].flatMap((sgn) => g.corners.map(([x, y]) => Math.abs(f(x, y, sgn)))));
  const Wx = D / reach((x, y, sgn) => iyy * y - sgn * ixy * x);
  const Wy = D / reach((x, y, sgn) => ixx * x - sgn * ixy * y);
  // The model's y axis is the one `h` bends about: parallel to the short leg when h is the long leg.
  const strongIsX = h >= b;
  const J = k.J > 0 ? k.J : ((H - t / 2) + (B - t / 2)) * t ** 3 / 3;
  const Wely = strongIsX ? Wx : Wy, Welz = strongIsX ? Wy : Wx;
  return {
    shape: 'L', A, Iy: iu, Iz: iv, J, Cw: 0, h: H, b: B, tw: t, tf: t, cls: 3,
    Wely, Welz, Wply: Wely, Wplz: Welz,
    Aw: (H - t) * t, AwWeak: (B - t) * t,
    curves: { y: 'b', z: 'b', lt: 'd' },
    torsion: { i1: iu, i2: iv, o1: g.u0, o2: g.v0, It: J, Iw: 0 },
    ltbUnchecked: 'any', webSlenderness: null,
  };
}

/** An angle with sharp corners, long leg H along y and short leg B along x: its corners from the centroid, inertias and principal frame. */
function angleGeometry(H: number, B: number, t: number) {
  const rects: Array<[number, number, number, number]> = [[0, t, 0, H], [t, B, 0, t]];
  const area = rects.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0), 0);
  const xc = rects.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0) * (x0 + x1) / 2, 0) / area;
  const yc = rects.reduce((s, [x0, x1, y0, y1]) => s + (x1 - x0) * (y1 - y0) * (y0 + y1) / 2, 0) / area;
  let ixx = 0, iyy = 0, ixy = 0;
  for (const [x0, x1, y0, y1] of rects) {
    const w = x1 - x0, d = y1 - y0, dx = (x0 + x1) / 2 - xc, dy = (y0 + y1) / 2 - yc;
    ixx += w * d ** 3 / 12 + w * d * dy * dy;
    iyy += d * w ** 3 / 12 + w * d * dx * dx;
    ixy += w * d * dx * dy;
  }
  const avg = (ixx + iyy) / 2, rad = Math.hypot((ixx - iyy) / 2, ixy);
  const theta = 0.5 * Math.atan2(-2 * ixy, ixx - iyy);
  const c = Math.cos(theta), s = Math.sin(theta);
  const [dx, dy] = [t / 2 - xc, t / 2 - yc];
  const corners = [[0, 0], [B, 0], [B, t], [t, t], [t, H], [0, H]].map(([x, y]) => [x! - xc, y! - yc] as [number, number]);
  return { ixx, iyy, ixy, iu: avg + rad, iv: avg - rad, u0: dx * c + dy * s, v0: -dx * s + dy * c, corners };
}

/**
 * The least elastic critical force of an open section in flexural, torsional or flexural-torsional
 * buckling: the least root of (N − N1)(N − N2)(N − NT) − N²(N − N2)(o1/i0)² − N²(N − N1)(o2/i0)² = 0,
 * with N1, N2 the flexural forces about the principal axes, NT the torsional one and o1, o2 the
 * shear centre's offsets along those axes. It lies in (0, min(N1, N2, NT)], found by bisection.
 */
export function ncrFlexuralTorsional(n1: number, n2: number, nT: number, o1: number, o2: number, i0sq: number): number {
  const a = (o1 * o1) / i0sq, b = (o2 * o2) / i0sq;
  const f = (n: number) => (n - n1) * (n - n2) * (n - nT) - n * n * (n - n2) * a - n * n * (n - n1) * b;
  let lo = 0, hi = Math.min(n1, n2, nT);
  if (!(hi > 0) || !Number.isFinite(hi)) return hi;
  for (let i = 0; i < 200 && hi - lo > 1e-12 * hi; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
