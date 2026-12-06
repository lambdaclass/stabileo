/**
 * EN 1992-1-1:2004 and EN 1992-2:2005 for the bridge, recommended values: the concrete's and the
 * steels' properties, the long-term prestress losses, and reinforced concrete sections. f'c is read
 * as fck. SI: MPa, m, kN, kN·m.
 *
 *   γc 1.50, γs 1.15 (2.4.2.4); αcc 0.85 for bridges (EN 1992-2 3.1.6(101)P); αct 1.0
 *   fcm = fck + 8, fctm = 0.30·fck^(2/3) (≤ C50/60), Ecm = 22·(fcm/10)^0.3 GPa (Table 3.1)
 *   strands: Ep 195 GPa (3.3.6(3)), fp0,1k = 0.88·fpk; bars Es 200 GPa
 */

export const GAMMA_C = 1.5, GAMMA_S = 1.15, ALPHA_CC = 0.85;
export const EP = 195000, ES_EC = 200000;

export const fcm = (fck: number) => fck + 8;
export const fctm = (fck: number) => (fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm(fck) / 10));
export const fctk005 = (fck: number) => 0.7 * fctm(fck);
export const fctd = (fck: number) => fctk005(fck) / GAMMA_C;
export const ecm = (fck: number) => 22000 * (fcm(fck) / 10) ** 0.3;
export const fcd = (fck: number) => (ALPHA_CC * fck) / GAMMA_C;
export const fyd = (fyk: number) => fyk / GAMMA_S;
/** 6.2.2(6) eq. 6.6N. */
export const nu1 = (fck: number) => 0.6 * (1 - fck / 250);
export const fp01k = (fpk: number) => 0.88 * fpk;

/**
 * Creep coefficient φ(∞, t0) (Annex B.1) and total shrinkage strain εcs,∞ = εcd,∞ + εca,∞ (3.1.4,
 * Annex B.2, cement class N), for relative humidity `rh` (%), notional size h0 = 2Ac/u (mm) and
 * loading at `t0` days.
 */
export function creepShrinkage(fck: number, rh: number, h0mm: number, t0: number): { phi: number; eps: number } {
  const f = fcm(fck), h = Math.max(50, h0mm), r = Math.min(99, Math.max(40, rh));
  const a1 = (35 / f) ** 0.7, a2 = (35 / f) ** 0.2;
  const phiRH = f <= 35 ? 1 + (1 - r / 100) / (0.1 * h ** (1 / 3)) : (1 + ((1 - r / 100) / (0.1 * h ** (1 / 3))) * a1) * a2;
  const phi = phiRH * (16.8 / Math.sqrt(f)) * (1 / (0.1 + Math.max(0.5, t0) ** 0.2));
  const betaRH = 1.55 * (1 - (r / 100) ** 3);
  const ecd0 = 0.85 * ((220 + 110 * 4) * Math.exp((-0.12 * f) / 10)) * 1e-6 * betaRH;
  const kh = h <= 100 ? 1 : h <= 200 ? 1 - 0.15 * ((h - 100) / 100) : h <= 300 ? 0.85 - 0.1 * ((h - 200) / 100) : h <= 500 ? 0.75 - 0.05 * ((h - 300) / 200) : 0.7;
  const eca = 2.5 * (fck - 10) * 1e-6;
  return { phi, eps: kh * ecd0 + Math.max(0, eca) };
}

/** The creep coefficient φ(t, t0) of a member loaded at `t0` days, `t` days old (Infinity: the final one), by Annex B (B.1, B.7, B.8a/b). */
export function creepAt(fck: number, rh: number, h0mm: number, t0: number, t: number): number {
  const phi0 = creepShrinkage(fck, rh, h0mm, t0).phi;
  if (!Number.isFinite(t)) return phi0;
  const f = fcm(fck), h = Math.max(50, h0mm), r = Math.min(99, Math.max(40, rh));
  const a3 = f <= 35 ? 1 : Math.sqrt(35 / f);
  const betaH = Math.min(1.5 * (1 + (0.012 * r) ** 18) * h + 250 * a3, 1500 * a3);
  const dt = Math.max(0, t - t0);
  return phi0 * (dt / (betaH + dt)) ** 0.3;
}

/** Relaxation loss of a class 2 (low relaxation) strand, MPa, at 500 000 hours (3.3.2(7), eq. 3.29; 5.10.6(1)). */
export function relaxation(sigmaPi: number, fpk: number, hours = 500000): number {
  const mu = sigmaPi / fpk;
  return sigmaPi * 0.66 * 2.5 * Math.exp(9.1 * mu) * (hours / 1000) ** (0.75 * (1 - mu)) * 1e-5;
}

/** A rectangle b × d's steel for MEd with the rectangular block (λ 0.8, η 1.0, 3.1.7(3)); Infinity past xu/d = 0.45 (5.6.3(2)). */
export function flexureSteelEC(med: number, b: number, d: number, fck: number, fyk: number): number {
  if (med <= 0) return 0;
  const mu = med / 1000 / (b * d * d * fcd(fck));
  const disc = 1 - 2 * mu;
  if (disc < 0) return Infinity;
  const omega = 1 - Math.sqrt(disc);
  const x = (omega * d) / 0.8;
  return x / d > 0.45 ? Infinity : (omega * b * d * fcd(fck)) / fyd(fyk);
}

export function flexureCapacityEC(as: number, b: number, d: number, fck: number, fyk: number): number {
  const x = (as * fyd(fyk)) / (0.8 * b * fcd(fck));
  return as * fyd(fyk) * (d - 0.4 * x) * 1000;
}

/** 9.2.1.1(1): As,min = 0.26·fctm/fyk·bt·d, no less than 0.0013·bt·d. */
export const leastSteelEC = (b: number, d: number, fck: number, fyk: number) => Math.max((0.26 * fctm(fck)) / fyk, 0.0013) * b * d;

/** Table 7.2N, wk = 0.3 mm: the steel stress a bar of `dia` mm may work at for crack control, MPa (no larger than fyk). */
export function barStressEC(dia: number, fyk: number): number {
  const t: Array<[number, number]> = [[32, 160], [25, 200], [16, 240], [12, 280], [10, 320], [8, 360], [6, 400], [5, 450]];
  if (dia >= 32) return 160;
  for (let i = 0; i < t.length - 1; i++) {
    const [d0, s0] = t[i]!, [d1, s1] = t[i + 1]!;
    if (dia <= d0 && dia >= d1) return Math.min(fyk, s0 + ((d0 - dia) / (d0 - d1)) * (s1 - s0));
  }
  return Math.min(fyk, 450);
}

/**
 * 7.3.2(2): the least steel limiting cracks in a tension zone b × h/2, kc 0.4 in bending (1.0 in
 * pure tension), k from 1.0 (h ≤ 0.3 m) to 0.65 (h ≥ 0.8 m), fct,eff = fctm, σs from Table 7.2N for
 * the bar `dia`.
 */
export function crackSteelEC(b: number, h: number, fck: number, fyk: number, dia: number, kc = 0.4): number {
  const k = h <= 0.3 ? 1 : h >= 0.8 ? 0.65 : 1 - (0.35 * (h - 0.3)) / 0.5;
  return (kc * k * fctm(fck) * (b * h) / 2) / barStressEC(dia, fyk);
}

/** Table 7.3N, wk = 0.3 mm: the largest bar spacing for the steel stress σs (MPa) under the quasi-permanent combination, m. */
export function crackSpacingEC(sigmaS: number): number {
  const table: Array<[number, number]> = [[160, 300], [200, 250], [240, 200], [280, 150], [320, 100], [360, 50]];
  if (sigmaS <= 160) return 0.3;
  for (let i = 0; i < table.length - 1; i++) {
    const [a, sa] = table[i]!, [b, sb] = table[i + 1]!;
    if (sigmaS <= b) return (sa + ((sigmaS - a) / (b - a)) * (sb - sa)) / 1000;
  }
  return 0.05;
}

/** The steel stress of a cracked rectangle under a service moment (kN·m), αe = Es / Ecm,eff with φ 2 under quasi-permanent loads, MPa. */
export function steelStressEC(ms: number, as: number, b: number, d: number, fck: number): number {
  if (as <= 0 || ms <= 0) return 0;
  const n = ES_EC / (ecm(fck) / 3), rho = as / (b * d);
  const k = Math.sqrt(2 * rho * n + (rho * n) ** 2) - rho * n;
  return ms / 1000 / (as * (1 - k / 3) * d);
}

/**
 * Stirrups by the variable strut inclination method (6.2.3): the flattest strut 1 ≤ cotθ ≤ 2.5
 * (6.7N) whose crushing resistance VRd,max (6.9, αcw from σcp, 6.11aN–c) carries VEd, the spacing
 * the legs `asw` need there (6.8), within ρw,min = 0.08·√fck/fyk (9.5N) and sl,max = 0.75·d (9.6N).
 */
export function stirrupsEC(ved: number, bw: number, d: number, fck: number, fyk: number, asw: number, sigmaCp = 0): { s: number; cot: number; vrdMax: number; crushes: boolean; smax: number; least: number; perSpacing: number } {
  const z = 0.9 * d, f = fcd(fck);
  const acw = sigmaCp <= 0 ? 1 : sigmaCp <= 0.25 * f ? 1 + sigmaCp / f : sigmaCp <= 0.5 * f ? 1.25 : 2.5 * (1 - sigmaCp / f);
  const vMax = (cot: number) => (acw * bw * z * nu1(fck) * f * 1000) / (cot + 1 / cot);
  let cot = 2.5;
  while (cot > 1 && vMax(cot) < ved) cot -= 0.05;
  cot = Math.max(1, cot);
  const perSpacing = asw * z * fyd(fyk) * cot * 1000;
  const least = asw / ((0.08 * Math.sqrt(fck)) / fyk * bw);
  const smax = 0.75 * d;
  return { s: Math.min(smax, least, ved > 0 ? perSpacing / ved : Infinity), cot, vrdMax: vMax(cot), crushes: vMax(cot) < ved, smax, least, perSpacing };
}

/**
 * 8.4.2–8.4.4 and 8.7.3: the design anchorage length lbd of a straight bar at fyd (fbd = 2.25·η1·η2·fctd,
 * η1 0.7 for a top bar), no less than lb,min; and the lap l0 = 1.5·lb,rqd (α6 at 50 % lapped).
 */
export function anchorageEC(dia: number, fyk: number, fck: number, top = false): { lbd: number; lap: number } {
  const fbd = 2.25 * (top ? 0.7 : 1) * (dia <= 32 ? 1 : (132 - dia) / 100) * fctd(Math.min(fck, 60));
  const lbrqd = (dia / 4) * (fyd(fyk) / fbd) / 1000;
  const lbmin = Math.max(0.3 * lbrqd, (10 * dia) / 1000, 0.1);
  return { lbd: Math.max(lbrqd, lbmin), lap: Math.max(1.5 * lbrqd, 0.3 * 1.5 * lbrqd, (15 * dia) / 1000, 0.2) };
}

/**
 * 8.10.2.2: the basic transmission length of a 7-wire strand of `dia` mm released at σpm0 (MPa),
 * m: lpt = α1·α2·φ·σpm0/fbpt, α1 1.25 for a sudden release, α2 0.19, fbpt = ηp1·η1·fctd(t) with
 * ηp1 3.2 and η1 1.0 (good bond), fctd(t) from the strength at release (fck(t) ≤ C60/75, 8.10.2.3(3)).
 */
export function transmissionLength(dia: number, sigmaPm0: number, fci: number, sudden = true): number {
  const fbpt = 3.2 * 1.0 * fctd(Math.min(fci, 60));
  return ((sudden ? 1.25 : 1) * 0.19 * dia * sigmaPm0) / fbpt / 1000;
}

