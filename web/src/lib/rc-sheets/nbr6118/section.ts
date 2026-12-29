import type { SectionMat } from './basis';

/** Depth from the compression face and area, m and m². */
export interface Layer { depth: number; area: number }

export interface Strip { b: number; h: number; flange?: { bf: number; hf: number }; layers: Layer[] }

export interface StripState { c: number; n: number; m: number; epsT: number; cc: number; a: number }

const KN = 1000;
/** Strain at a depth y for a neutral axis at c: εcu at the face while c ≤ h, then the pivot of εc2 at (1 − εc2/εcu)·h (17.2.2, domain 5). */
export function strainAt(t: SectionMat, y: number, c: number, h: number): number {
  if (c <= h) return t.ecu * (c - y) / c;
  return t.ec2 * (c - y) / (c - (1 - t.ec2 / t.ecu) * h);
}

function block(s: Strip, a: number): { area: number; centroid: number } {
  const x = Math.min(Math.max(a, 0), s.h);
  if (!s.flange || s.flange.bf <= s.b) return { area: s.b * x, centroid: x / 2 };
  const hf = Math.min(s.flange.hf, s.h);
  const top = Math.min(x, hf), web = Math.max(0, x - hf);
  const a1 = s.flange.bf * top, a2 = s.b * web;
  const area = a1 + a2;
  return { area, centroid: area > 0 ? (a1 * top / 2 + a2 * (hf + web / 2)) / area : 0 };
}

/** Forces at a neutral axis depth c: N (kN, + compression) and M about mid-depth (kN·m, + compressing the face). The block of 17.2.2: σ over λ·x. */
export function stripState(s: Strip, t: SectionMat, c: number): StripState {
  const a = t.lambda * c;
  const blk = block(s, a);
  const cc = t.sigmaC * blk.area * KN;
  let n = cc, m = cc * (s.h / 2 - blk.centroid);
  let deepest = 0;
  for (const l of s.layers) {
    if (l.area <= 0) continue;
    const eps = strainAt(t, l.depth, c, s.h);
    let sigma = Math.max(-t.fyd, Math.min(t.fydc, t.es * eps));
    if (sigma > 0 && l.depth < Math.min(a, s.h)) sigma -= t.sigmaC;
    const f = sigma * l.area * KN;
    n += f; m += f * (s.h / 2 - l.depth);
    deepest = Math.max(deepest, l.depth);
  }
  return { c, n, m, epsT: -strainAt(t, deepest, c, s.h), cc, a: Math.min(a, s.h) };
}

export function stripAtAxial(s: Strip, t: SectionMat, n: number): StripState | null {
  let lo = 1e-6 * s.h, hi = 200 * s.h;
  if (stripState(s, t, hi).n < n || stripState(s, t, lo).n > n) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (stripState(s, t, mid).n > n) hi = mid; else lo = mid;
  }
  return stripState(s, t, (lo + hi) / 2);
}

export const stripCapacity = (s: Strip, t: SectionMat, n = 0): number => Math.max(0, stripAtAxial(s, t, n)?.m ?? 0);

/** The tension steel that puts x at the ductility limit x/d of 14.6.4.3 with no axial force, m². */
export function limitingArea(s: Strip, t: SectionMat, d: number): number {
  return block(s, t.lambda * t.xdMax * d).area * t.sigmaC / t.fyd;
}

export interface FlexureDesign {
  /** cm². */
  as: number; asComp: number; asLim: number;
  c: number; epsT: number; z: number;
  impossible: boolean;
}

/** Tension steel for Md (kN·m) at Nd (kN, + compression), with compression steel where x would pass the ductility limit. */
export function designFlexure(geom: Omit<Strip, 'layers'>, t: SectionMat, md: number, nd: number, d: number, dPrime: number): FlexureDesign {
  const s = (as: number): Strip => ({ ...geom, layers: [{ depth: d, area: as }] });
  const asLim = limitingArea(s(0), t, d);
  const none = { as: 0, asComp: 0, asLim: asLim * 1e4, c: 0, epsT: 0, z: 0, impossible: false };
  if (!(md > 1e-9)) return none;
  const mr = (as: number) => stripCapacity(s(as), t, nd);
  const ductile = (as: number) => { const st = stripAtAxial(s(as), t, nd); return !!st && st.c <= t.xdMax * d + 1e-9; };
  let cap = asLim;
  if (!ductile(cap)) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ductile(mid)) lo = mid; else hi = mid; }
    cap = lo;
  }
  if (mr(cap) >= md) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mr(mid) >= md) hi = mid; else lo = mid; }
    const st = stripAtAxial(s(hi), t, nd)!;
    return { ...none, as: hi * 1e4, c: st.c, epsT: st.epsT, z: d - st.a / 2 };
  }
  const st = stripAtAxial(s(cap), t, nd);
  if (!st) return { ...none, impossible: true };
  const dm = md - st.m;
  const lever = d - dPrime;
  const epsC = strainAt(t, dPrime, st.c, geom.h);
  const sigmaC = Math.min(t.fydc, t.es * Math.max(0, epsC)) - t.sigmaC;
  if (lever <= 0 || sigmaC <= 0) return { ...none, as: cap * 1e4, impossible: true, c: st.c, epsT: st.epsT };
  const asComp = dm / (lever * sigmaC * KN);
  return { ...none, as: (cap + dm / (lever * t.fyd * KN)) * 1e4, asComp: asComp * 1e4, c: st.c, epsT: st.epsT, z: d - st.a / 2 };
}
