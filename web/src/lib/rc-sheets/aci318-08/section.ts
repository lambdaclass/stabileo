import { EPS_CU, EPS_TENSION, ES, balancedAxis, nominalOf, phiOf, type Aci08Mat } from './basis';

/** Depth from the compression face and area, m and m². */
export interface Layer { depth: number; area: number }
export interface Strip { b: number; h: number; flange?: { bf: number; hf: number }; layers: Layer[] }
/** Nominal forces at a neutral axis (kN, + compression; kN·m about mid-depth), the strength reduction there and the design moment. */
export interface StripState { c: number; n: number; m: number; epsT: number; phi: number; phiMn: number; a: number }

const KN = 1000;

export const strainAt = (y: number, c: number): number => EPS_CU * (c - y) / c;

function block(s: Strip, a: number): { area: number; centroid: number } {
  const x = Math.min(Math.max(a, 0), s.h);
  if (!s.flange || s.flange.bf <= s.b) return { area: s.b * x, centroid: x / 2 };
  const hf = Math.min(s.flange.hf, s.h), top = Math.min(x, hf), web = Math.max(0, x - hf);
  const a1 = s.flange.bf * top, a2 = s.b * web, area = a1 + a2;
  return { area, centroid: area > 0 ? (a1 * top / 2 + a2 * (hf + web / 2)) / area : 0 };
}

const grossArea = (s: Strip): number => s.b * s.h + (s.flange && s.flange.bf > s.b ? (s.flange.bf - s.b) * Math.min(s.flange.hf, s.h) : 0);

function nominal(s: Strip, t: Aci08Mat, c: number): { n: number; m: number; deepest: number; a: number } {
  const a = Math.min(t.beta1 * c, s.h), blk = block(s, a), cc = 0.85 * t.fc * blk.area * KN;
  let n = cc, m = cc * (s.h / 2 - blk.centroid), deepest = 0;
  for (const l of s.layers) {
    if (l.area <= 0) continue;
    let sigma = Math.max(-t.fy, Math.min(t.fy, ES * strainAt(l.depth, c)));
    if (sigma > 0 && l.depth < a) sigma -= 0.85 * t.fc;
    const f = sigma * l.area * KN;
    n += f; m += f * (s.h / 2 - l.depth);
    deepest = Math.max(deepest, l.depth);
  }
  return { n, m, deepest, a };
}

export function stripState(s: Strip, t: Aci08Mat, c: number): StripState {
  const { n, m, deepest, a } = nominal(s, t, c), epsT = -strainAt(deepest, c);
  const phi = phiOf(t, epsT, n, grossArea(s), () => nominal(s, t, balancedAxis(t, deepest)).n);
  return { c, n, m, epsT, phi, phiMn: phi * m, a };
}

/** The section at a factored axial force: φ·Pn = Pu. */
export function stripAtAxial(s: Strip, t: Aci08Mat, pu: number): StripState | null {
  let lo = 1e-6 * s.h, hi = 200 * s.h;
  const deepest = s.layers.reduce((w, l) => (l.area > 0 ? Math.max(w, l.depth) : w), 0);
  const pn = nominalOf(t, pu, grossArea(s), () => nominal(s, t, balancedAxis(t, deepest)).n), target = pn ?? pu;
  const axial = (c: number) => { if (pn !== null) return nominal(s, t, c).n; const k = stripState(s, t, c); return k.phi * k.n; };
  if (axial(hi) < target || axial(lo) > target) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (axial(mid) > target) hi = mid; else lo = mid;
  }
  return stripState(s, t, (lo + hi) / 2);
}

/** The cracking moment of the gross section with `fr` = 0.62·√f'c (9.5.2.3), kN·m; the flange at the compression face when `sagging`. */
export function crackingMoment(g: { b: number; h: number; flange?: { bf: number; hf: number } }, fc: number, sagging: boolean): number {
  const hf = Math.min(g.flange?.hf ?? 0, g.h), wing = Math.max(0, (g.flange?.bf ?? g.b) - g.b) * hf, web = g.b * g.h;
  const top = (web * g.h / 2 + wing * hf / 2) / (web + wing);
  const ig = web * (g.h ** 2 / 12 + (g.h / 2 - top) ** 2) + wing * (hf ** 2 / 12 + (top - hf / 2) ** 2);
  return 0.62 * Math.sqrt(fc) * ig / (sagging ? g.h - top : top) * KN;
}

export const stripCapacity = (s: Strip, t: Aci08Mat, pu = 0): number => Math.max(0, stripAtAxial(s, t, pu)?.phiMn ?? 0);

export interface FlexureDesign {
  /** cm². */
  as: number; asComp: number; asLim: number;
  c: number; epsT: number;
  impossible: boolean;
}

/** Tension steel for Mu at Pu with the section tension-controlled, and compression steel past the moment that strain allows. */
export function designFlexure(geom: Omit<Strip, 'layers'>, t: Aci08Mat, mu: number, pu: number, d: number, dPrime: number): FlexureDesign {
  const s = (as: number): Strip => ({ ...geom, layers: [{ depth: d, area: as }] });
  const cLim = d * EPS_CU / (EPS_CU + EPS_TENSION);
  const asLim = block(s(0), t.beta1 * cLim).area * 0.85 * t.fc / t.fy;
  const none = { as: 0, asComp: 0, asLim: asLim * 1e4, c: 0, epsT: 0, impossible: false };
  if (!(mu > 1e-9)) return none;
  let cap = Math.max(0, asLim - Math.max(0, pu) / (0.9 * t.fy * KN)) + Math.max(0, -pu) / (0.9 * t.fy * KN);
  const ductile = (as: number) => { const st = stripAtAxial(s(as), t, pu); return !!st && st.epsT >= EPS_TENSION - 1e-9; };
  if (!ductile(cap)) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ductile(mid)) lo = mid; else hi = mid; }
    cap = lo;
  }
  const strength = (as: number) => stripCapacity(s(as), t, pu);
  if (strength(cap) >= mu) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (strength(mid) >= mu) hi = mid; else lo = mid; }
    const st = stripAtAxial(s(hi), t, pu)!;
    return { ...none, as: hi * 1e4, c: st.c, epsT: st.epsT };
  }
  const st = stripAtAxial(s(cap), t, pu);
  if (!st) return { ...none, impossible: true };
  const lever = d - dPrime, dm = (mu - st.phiMn) / st.phi;
  const sigma = Math.min(t.fy, ES * Math.max(0, strainAt(dPrime, st.c))) - 0.85 * t.fc;
  if (lever <= 0 || sigma <= 0) return { ...none, as: cap * 1e4, c: st.c, epsT: st.epsT, impossible: true };
  return { ...none, as: (cap + dm / (lever * t.fy * KN)) * 1e4, asComp: dm / (lever * sigma * KN) * 1e4, c: st.c, epsT: st.epsT };
}
