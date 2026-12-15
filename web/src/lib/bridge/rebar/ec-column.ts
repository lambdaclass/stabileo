/**
 * A rectangular column to EN 1992-1-1, recommended values, SI (m, kN, kN·m, MPa):
 *
 *   section        strain compatibility with the rectangular block (3.1.7(3): λ 0.8, η 1.0, εcu3
 *                  0.0035, εc3 0.00175 at the pivot h/2 deep when the whole section is compressed),
 *                  bars elastic-plastic at fyd; NRd = Ac·fcd + As·fyd
 *   biaxial        5.8.9(4): (MEdx/MRdx)^a + (MEdy/MRdy)^a ≤ 1, a 1.0 at NEd/NRd 0.1, 1.5 at 0.7, 2.0 at 1.0
 *   imperfection   5.2(7): ei = θi·l0/2, θi = θ0·αh·αm (θ0 1/200, αh = 2/√l within 2/3 and 1, αm 1);
 *                  and the least eccentricity of 6.1(4), max(h/30, 20 mm)
 *   slenderness    5.8.3.1: λlim = 20·A·B·C/√n (A 0.7, B 1.1, C 0.7); past it, nominal curvature
 *                  (5.8.8): e2 = Kr·Kφ·(εyd/0.45d)·l0²/10, Kr = (nu − n)/(nu − 0.4) ≤ 1,
 *                  Kφ = 1 + β·φef ≥ 1, β = 0.35 + fck/200 − λ/150
 *   steel          9.5.2: max(0.10·NEd/fyd, 0.002·Ac) ≤ As ≤ 0.04·Ac
 */
import { ES_EC, GAMMA_S, fcd as fcdOf } from '../ec2';
import { barArea, columnBars, turned, type ColumnSection } from './rc';

const ECU = 0.0035, EC3 = 0.00175;

/** NRd and MRd about the axis parallel to b for a neutral axis `x` deep, compression positive. */
function sectionAt(c: ColumnSection, fck: number, fyk: number, x: number): { n: number; m: number } {
  const f = fcdOf(fck), fyd = fyk / GAMMA_S, ab = barArea(c.dia);
  const whole = x > c.h;
  const strain = (depth: number) => (whole ? (EC3 * (x - depth)) / (x - c.h / 2) : (ECU * (x - depth)) / x);
  const a = Math.min(c.h, 0.8 * x), cc = f * a * c.b;
  let n = cc, m = cc * (c.h / 2 - a / 2);
  for (const [, y] of columnBars(c)) {
    const depth = c.h / 2 - y;
    let s = Math.max(-fyd, Math.min(fyd, strain(depth) * ES_EC));
    if (depth < a) s -= f;
    n += s * ab; m += s * ab * y;
  }
  return { n: n * 1000, m: Math.abs(m) * 1000 };
}

/** The interaction diagram about one axis, NRd falling as MRd rises, kN and kN·m. */
export function interactionEC(c: ColumnSection, fck: number, fyk: number): Array<{ p: number; m: number }> {
  const pts: Array<{ p: number; m: number }> = [];
  for (let i = 0; i <= 80; i++) {
    const x = c.h * (4 - (3.97 * i) / 80);
    const r = sectionAt(c, fck, fyk, Math.max(0.01 * c.h, x));
    pts.push({ p: r.n, m: r.m });
  }
  const as = columnBars(c).length * barArea(c.dia);
  pts.push({ p: (-as * fyk) / GAMMA_S * 1000, m: 0 });
  return pts;
}

export function momentAtEC(d: ReadonlyArray<{ p: number; m: number }>, n: number): number {
  for (let i = 0; i < d.length - 1; i++) {
    const a = d[i]!, b = d[i + 1]!;
    if ((n <= a.p && n >= b.p) || (n >= a.p && n <= b.p)) return a.m + ((n - a.p) / ((b.p - a.p) || 1e-9)) * (b.m - a.m);
  }
  return 0;
}

/** NRd = Ac·fcd + As·fyd, kN. */
export function squashEC(c: ColumnSection, fck: number, fyk: number): number {
  const as = columnBars(c).length * barArea(c.dia);
  return ((c.b * c.h - as) * fcdOf(fck) + as * (fyk / GAMMA_S)) * 1000;
}

/** 5.8.9(4) Expression (5.39), the demand over capacity of a biaxially bent section. */
export function biaxialEC(c: ColumnSection, fck: number, fyk: number, ned: number, mx: number, my: number): number {
  const nrd = squashEC(c, fck, fyk);
  if (ned >= nrd) return Infinity;
  const rx = momentAtEC(interactionEC(c, fck, fyk), ned), ry = momentAtEC(interactionEC(turned(c), fck, fyk), ned);
  if (rx <= 0 || ry <= 0) return Infinity;
  const u = Math.max(0, ned / nrd);
  const a = u <= 0.1 ? 1 : u <= 0.7 ? 1 + ((u - 0.1) / 0.6) * 0.5 : 1.5 + ((u - 0.7) / 0.3) * 0.5;
  const s = (Math.abs(mx) / rx) ** a + (Math.abs(my) / ry) ** a;
  return s ** (1 / a);
}

/**
 * The first-order moment with the imperfection and the least eccentricity, magnified by the
 * nominal curvature where the column is slender about that axis: MEd, kN·m. `h` the depth in the
 * plane of bending, `d` to the far bars, `l` the column's length, `l0` its effective length, `phiEf`
 * the effective creep ratio, `omega` = As·fyd/(Ac·fcd).
 */
export function designMomentEC(m0: number, ned: number, h: number, d: number, b: number, l: number, l0: number, fck: number, fyk: number, phiEf: number, omega: number): { med: number; slender: boolean; lambda: number; lambdaLim: number } {
  const ac = b * h, n = Math.max(1e-9, ned / 1000 / (ac * fcdOf(fck)));
  const lambda = l0 / (h / Math.sqrt(12));
  const lambdaLim = (20 * 0.7 * 1.1 * 0.7) / Math.sqrt(n);
  const ah = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(Math.max(l, 1e-9))));
  const ei = ((1 / 200) * ah * l0) / 2;
  const first = Math.max(Math.abs(m0) + ned * ei, ned * Math.max(h / 30, 0.02));
  if (lambda <= lambdaLim || ned <= 0) return { med: first, slender: false, lambda, lambdaLim };
  const nu = 1 + omega, kr = Math.min(1, Math.max(0, (nu - n) / (nu - 0.4)));
  const beta = 0.35 + fck / 200 - lambda / 150, kphi = Math.max(1, 1 + beta * phiEf);
  const curvature = (fyk / GAMMA_S / ES_EC) / (0.45 * d);
  const e2 = (kr * kphi * curvature * l0 * l0) / 10;
  return { med: first + ned * e2, slender: true, lambda, lambdaLim };
}

/** 9.5.2(2) and (3): the least and the largest longitudinal steel, m². */
export function columnSteelLimitsEC(ac: number, ned: number, fyk: number): { min: number; max: number } {
  return { min: Math.max((0.1 * ned) / 1000 / (fyk / GAMMA_S), 0.002 * ac), max: 0.04 * ac };
}

/** 9.5.3: the ties' least diameter and their largest spacing, mm and m (0.6 of it within the larger side of the column's ends, (4)). */
export function columnTiesEC(longDia: number, b: number, h: number): { dia: number; s: number; sEnd: number } {
  const s = Math.min((20 * longDia) / 1000, Math.min(b, h), 0.4);
  return { dia: Math.max(6, longDia / 4), s, sEnd: 0.6 * s };
}
