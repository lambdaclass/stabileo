/**
 * Reinforced concrete for the bridge's elements, CIRSOC 802-2019 (AASHTO LRFD 2012) chapter 5:
 * rectangular sections in flexure with the least reinforcement and the crack control, shear with
 * stirrups by the simplified procedure, shrinkage and temperature steel, development and laps, and
 * columns in compression with biaxial bending. SI throughout: m, kN, kN·m, MPa; areas in m²
 * unless the name says otherwise.
 */
import { concreteModulus } from '../codes';

export const ES = 200000;

/** Area of a bar of `dia` mm, m². */
export const barArea = (dia: number) => (Math.PI * (dia / 1000) ** 2) / 4;

/** The bar diameters offered, mm. */
export const BAR_SIZES = [10, 12, 16, 20, 25, 32] as const;

const beta1 = (fc: number) => Math.max(0.65, Math.min(0.85, 0.85 - (0.05 * (fc - 28)) / 7));

/** Modulus of rupture, 5.4.2.6, MPa. */
export const rupture = (fc: number) => 0.63 * Math.sqrt(fc);

/** φMn of a singly reinforced rectangle, kN·m (5.7.3.2, rectangular block, φ = 0.9 tension-controlled). */
export function flexureCapacity(as: number, b: number, d: number, fc: number, fy: number): number {
  const a = (as * fy) / (0.85 * fc * b);
  return 0.9 * as * fy * (d - a / 2) * 1000;
}

/** The steel a rectangle needs for `mu` (kN·m), m²; Infinity when the section cannot carry it singly reinforced. */
export function flexureSteel(mu: number, b: number, d: number, fc: number, fy: number): number {
  if (mu <= 0) return 0;
  const rn = mu / 1000 / (0.9 * b * d * d);
  const disc = 1 - (2 * rn) / (0.85 * fc);
  if (disc < 0) return Infinity;
  const as = ((0.85 * fc * b * d) / fy) * (1 - Math.sqrt(disc));
  const c = (as * fy) / (0.85 * fc * b * beta1(fc));
  return c / d > 0.375 ? Infinity : as;
}

/** 5.7.3.3.2: the moment the least reinforcement has to resist, the lesser of 1.2·Mcr and 1.33·Mu, kN·m. */
export function leastMoment(mu: number, b: number, h: number, fc: number): number {
  const mcr = (rupture(fc) * (b * h * h)) / 6 * 1000;
  return Math.max(mu, Math.min(1.2 * mcr, 1.33 * mu));
}

/**
 * The steel stress under a service moment `ms` (kN·m) of a cracked rectangle with `as`, MPa, and
 * the largest spacing 5.7.3.4 allows the bars there: s ≤ 123000·γe/(βs·fss) − 2·dc (mm), class 1
 * exposure (γe 1.00) or class 2 (0.75).
 */
export function crackSpacing(ms: number, as: number, b: number, d: number, h: number, fc: number, fy: number, exposure: 1 | 2): { fss: number; smax: number } {
  if (as <= 0 || ms <= 0) return { fss: 0, smax: Infinity };
  const n = ES / concreteModulus(fc), rho = as / (b * d);
  const k = Math.sqrt(2 * rho * n + (rho * n) ** 2) - rho * n;
  const fss = Math.min(0.6 * fy, ms / 1000 / (as * (1 - k / 3) * d));
  const dc = (h - d) * 1000, hm = h * 1000;
  const betaS = 1 + dc / (0.7 * (hm - dc));
  const gammaE = exposure === 1 ? 1 : 0.75;
  return { fss, smax: Math.max(0, (123000 * gammaE) / (betaS * Math.max(fss, 1e-6)) - 2 * dc) / 1000 };
}

/** 5.10.8: shrinkage and temperature steel in each direction and face, m² per m: 0.75·b·h/(2(b + h)·fy) within 233–1270 mm²/m, b the component's least width and h its least thickness. */
export function shrinkageSteel(b: number, h: number, fy: number): number {
  const bm = b * 1000, hm = h * 1000;
  const mm2PerMm = (0.75 * bm * hm) / (2 * (bm + hm) * fy);
  return Math.min(1.27, Math.max(0.233, mm2PerMm)) * 1e-3;
}

/** 5.10.8: the largest spacing of shrinkage and temperature bars: three times the thickness and 450 mm. */
export const shrinkageSpacing = (h: number) => Math.min(3 * h, 0.45);

/** 5.11.2.1.1 development of a straight bar in tension, m: 0.02·Ab·fy/√f'c and no less than 0.06·db·fy (mm), × 1.4 for top bars. */
export function development(dia: number, fy: number, fc: number, top = false): number {
  const ab = barArea(dia) * 1e6;
  const ldb = Math.max((0.02 * ab * fy) / Math.sqrt(fc), 0.06 * dia * fy);
  return Math.max(0.3, (ldb * (top ? 1.4 : 1)) / 1000);
}

/** 5.11.2.4.1 development of a standard hook in tension, m: 100·db/√f'c, scaled by fy/420. */
export function hookDevelopment(dia: number, fy: number, fc: number): number {
  return Math.max(0.15, 8 * dia / 1000, ((100 * dia) / Math.sqrt(fc)) * (fy / 420) / 1000);
}

/** 5.11.5.3.1: a class B lap, 1.3·ld. */
export const lapLength = (dia: number, fy: number, fc: number, top = false) => 1.3 * development(dia, fy, fc, top);

/**
 * Stirrups by the simplified procedure (5.8.3.4.1, β = 2, θ = 45°): the spacing `vu` (kN) needs
 * with `av` (m²) of legs, within the largest spacing (5.8.2.7) and the least area (5.8.2.5); and
 * whether the section's 0.25·f'c·bv·dv is enough.
 */
export function stirrupSpacing(vu: number, bv: number, dv: number, fc: number, fy: number, av: number): { s: number; vc: number; crushes: boolean; smax: number } {
  const vc = 0.083 * 2 * Math.sqrt(fc) * bv * dv * 1000;
  const vs = Math.max(0, vu / 0.9 - vc);
  const vMax = 0.25 * fc * bv * dv * 1000;
  const stress = vu / 1000 / (0.9 * bv * dv);
  const smax = stress < 0.125 * fc ? Math.min(0.8 * dv, 0.6) : Math.min(0.4 * dv, 0.3);
  const sMin = (av * fy) / (0.083 * Math.sqrt(fc) * bv);
  const sForce = vs > 0 ? (av * fy * dv * 1000) / vs : Infinity;
  return { s: Math.min(smax, sMin, sForce), vc, crushes: vu / 0.9 > vMax, smax };
}

/** A bar spacing rounded down to 25 mm, no closer than `least`. */
export const roundSpacing = (s: number, least = 0.075) => Math.max(least, Math.floor((s + 1e-9) / 0.025) * 0.025);

/** The bars that give `as` per metre: the smallest of `sizes` at a spacing within `smax`, no closer than 100 mm. */
export function barsPerMetre(as: number, smax: number, sizes: readonly number[] = BAR_SIZES): { dia: number; spacing: number; provided: number } {
  for (const dia of sizes) {
    const s = roundSpacing(Math.min(smax, as > 0 ? barArea(dia) / as : smax), 0.1);
    if (s >= 0.1 && barArea(dia) / s >= as - 1e-12) return { dia, spacing: s, provided: barArea(dia) / s };
  }
  const dia = sizes[sizes.length - 1]!;
  return { dia, spacing: 0.1, provided: barArea(dia) / 0.1 };
}

/** How many bars of `dia` give `as`, at least `least`. */
export const barCount = (as: number, dia: number, least = 2) => Math.max(least, Math.ceil(as / barArea(dia) - 1e-9));

export interface ColumnSection {
  b: number; h: number;
  /** Bars along each face: `nb` along b (top and bottom faces), `nh` along h (the sides), corners counted in both. */
  nb: number; nh: number; dia: number;
  /** To the bars' centres, m. */
  cover: number;
}

/** Every bar of the section, its coordinates from the centroid, m. */
export function columnBars(c: ColumnSection): Array<[number, number]> {
  const xs = (n: number, w: number) => Array.from({ length: n }, (_, i) => -w / 2 + c.cover + ((w - 2 * c.cover) * i) / Math.max(1, n - 1));
  const out = new Map<string, [number, number]>();
  const add = (x: number, y: number) => out.set(`${x.toFixed(4)},${y.toFixed(4)}`, [x, y]);
  for (const x of xs(c.nb, c.b)) { add(x, -c.h / 2 + c.cover); add(x, c.h / 2 - c.cover); }
  for (const y of xs(c.nh, c.h)) { add(-c.b / 2 + c.cover, y); add(c.b / 2 - c.cover, y); }
  return [...out.values()];
}

/**
 * φPn and φMn about the axis parallel to b (bending in h) for a neutral axis depth `cDepth`, by
 * strain compatibility (εcu 0.003, rectangular block), φ from the extreme tension steel's strain
 * (5.5.4.2: 0.75 compression-controlled for tied members, 0.90 past εt 0.005). Compression positive; kN, kN·m.
 */
function sectionAt(c: ColumnSection, fc: number, fy: number, cDepth: number): { p: number; m: number } {
  const bars = columnBars(c).map(([, y]) => y), ab = barArea(c.dia);
  const b1 = beta1(fc), a = Math.min(c.h, b1 * cDepth);
  const cc = 0.85 * fc * a * c.b;
  let p = cc, m = cc * (c.h / 2 - a / 2), dt = 0, et = 0;
  for (const y of bars) {
    const di = c.h / 2 - y;
    const eps = (0.003 * (cDepth - di)) / cDepth;
    let fs = Math.max(-fy, Math.min(fy, eps * ES));
    if (di < a) fs -= 0.85 * fc;
    p += fs * ab; m += fs * ab * y;
    if (di > dt) { dt = di; et = -eps; }
  }
  const ey = fy / ES;
  const phi = et <= ey ? 0.75 : et >= 0.005 ? 0.9 : 0.75 + (0.15 * (et - ey)) / (0.005 - ey);
  return { p: phi * p * 1000, m: phi * Math.abs(m) * 1000 };
}

/** The section's interaction diagram about one axis, φPn falling with φMn rising, kN and kN·m; φPn capped at 0.80·φPo (5.7.4.4) unless `capped` is false. */
export function interaction(c: ColumnSection, fc: number, fy: number, capped = true): Array<{ p: number; m: number }> {
  const ast = columnBars(c).length * barArea(c.dia), ag = c.b * c.h;
  const po = 0.85 * fc * (ag - ast) + fy * ast;
  const cap = capped ? 0.8 * 0.75 * po * 1000 : Infinity;
  const pts: Array<{ p: number; m: number }> = [];
  for (let i = 0; i <= 60; i++) {
    const cDepth = c.h * (3 - (2.95 * i) / 60);
    const r = sectionAt(c, fc, fy, Math.max(0.02 * c.h, cDepth));
    pts.push({ p: Math.min(cap, r.p), m: r.m });
  }
  pts.push({ p: -0.9 * fy * ast * 1000, m: 0 });
  return pts;
}

/** φMn at the axial force `pu` (kN, compression positive) read off the interaction diagram, kN·m. */
export function momentAt(diagram: ReadonlyArray<{ p: number; m: number }>, pu: number): number {
  for (let i = 0; i < diagram.length - 1; i++) {
    const a = diagram[i]!, b = diagram[i + 1]!;
    if ((pu <= a.p && pu >= b.p) || (pu >= a.p && pu <= b.p)) {
      const u = (pu - a.p) / ((b.p - a.p) || 1e-9);
      return a.m + u * (b.m - a.m);
    }
  }
  return 0;
}

/** The section turned a quarter: bending in b. */
export const turned = (c: ColumnSection): ColumnSection => ({ ...c, b: c.h, h: c.b, nb: c.nh, nh: c.nb });

/**
 * 5.7.4.5 biaxial flexure, its demand over capacity: the reciprocal load method where
 * Pu ≥ 0.1·φ·f'c·Ag (1/Prxy = 1/Prx + 1/Pry − 1/φPo, each Pr at the eccentricity the moment about
 * that axis gives, read off the diagram without the 0.80 cap, and Prxy then held to 0.80·φPo),
 * Mux/Mrx + Muy/Mry otherwise.
 */
export function biaxialRatio(c: ColumnSection, fc: number, fy: number, pu: number, mux: number, muy: number): number {
  const ag = c.b * c.h, ast = columnBars(c).length * barArea(c.dia);
  if (pu < 0.1 * 0.75 * fc * ag * 1000) {
    const dx = interaction(c, fc, fy), dy = interaction(turned(c), fc, fy);
    return Math.abs(mux) / Math.max(momentAt(dx, pu), 1e-9) + Math.abs(muy) / Math.max(momentAt(dy, pu), 1e-9);
  }
  const dx = interaction(c, fc, fy, false), dy = interaction(turned(c), fc, fy, false);
  const phiPo = 0.75 * (0.85 * fc * (ag - ast) + fy * ast) * 1000;
  const prx = rayP(dx, Math.abs(mux) / pu), pry = rayP(dy, Math.abs(muy) / pu);
  const prxy = Math.min(0.8 * phiPo, 1 / Math.max(1e-12, 1 / prx + 1 / pry - 1 / phiPo));
  return prxy > 0 ? pu / prxy : Infinity;
}

/** φPn where the ray M = e·P meets the diagram on its compression side, kN. */
function rayP(diagram: ReadonlyArray<{ p: number; m: number }>, e: number): number {
  const g = (i: number) => diagram[i]!.m - e * diagram[i]!.p;
  if (g(0) >= 0) return diagram[0]!.p;
  for (let i = 0; i < diagram.length - 1; i++) {
    if (g(i) < 0 && g(i + 1) >= 0) {
      const u = -g(i) / (g(i + 1) - g(i));
      return diagram[i]!.p + u * (diagram[i + 1]!.p - diagram[i]!.p);
    }
  }
  return 0;
}
