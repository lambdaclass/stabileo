import { BLOCK_DEPTH, BLOCK_STRESS, EPS_CU, concreteStress, steelStress, xuMaxRatio, type Is456Mat } from './basis';

/** Depth from the compression face and area, m and m². */
export interface Layer { depth: number; area: number }

export interface Strip { b: number; h: number; flange?: { bf: number; hf: number }; layers: Layer[] }

export interface StripState { c: number; n: number; m: number; epsT: number; cc: number; a: number }

const KN = 1000;
const SLICES = 12;

/** The strain of the most compressed fibre: 0.0035 while the neutral axis is within the depth, else 0.0035 − 0.75 times that of the least compressed (39.1(b)). */
export const topStrain = (c: number, depth: number): number => (c <= depth ? EPS_CU : EPS_CU * c / (1.75 * c - 0.75 * depth));

const widthAt = (s: Strip, y: number): number => (s.flange && s.flange.bf > s.b && y < s.flange.hf ? s.flange.bf : s.b);

function block(s: Strip, a: number): { area: number; centroid: number } {
  const x = Math.min(Math.max(a, 0), s.h);
  if (!s.flange || s.flange.bf <= s.b) return { area: s.b * x, centroid: x / 2 };
  const hf = Math.min(s.flange.hf, s.h);
  const top = Math.min(x, hf), web = Math.max(0, x - hf);
  const a1 = s.flange.bf * top, a2 = s.b * web;
  const area = a1 + a2;
  return { area, centroid: area > 0 ? (a1 * top / 2 + a2 * (hf + web / 2)) / area : 0 };
}

function concrete(s: Strip, t: Is456Mat, c: number): { force: number; moment: number; stressAt: (y: number) => number; a: number } {
  if (c <= s.h) {
    const a = BLOCK_DEPTH * c;
    const blk = block(s, a);
    const force = BLOCK_STRESS * t.fck * blk.area * KN;
    return { force, moment: force * (s.h / 2 - blk.centroid), stressAt: (y) => (y < a ? BLOCK_STRESS * t.fck : 0), a };
  }
  const top = topStrain(c, s.h);
  const strain = (y: number) => top * (c - y) / c;
  const hf = s.flange && s.flange.bf > s.b ? Math.min(s.flange.hf, s.h) : 0;
  let force = 0, moment = 0;
  const run = (y0: number, y1: number) => {
    const dy = (y1 - y0) / SLICES;
    for (let i = 0; i < SLICES; i++) {
      const y = y0 + (i + 0.5) * dy;
      const f = concreteStress(t, strain(y)) * widthAt(s, y) * dy * KN;
      force += f; moment += f * (s.h / 2 - y);
    }
  };
  if (hf > 0 && hf < s.h) { run(0, hf); run(hf, s.h); } else run(0, s.h);
  return { force, moment, stressAt: (y) => concreteStress(t, strain(y)), a: s.h };
}

/** Forces at a neutral axis depth c: N (kN, + compression) and M about mid-depth (kN·m, + compressing the face). */
export function stripState(s: Strip, t: Is456Mat, c: number): StripState {
  const conc = concrete(s, t, c);
  const top = topStrain(c, s.h);
  let n = conc.force, m = conc.moment;
  let deepest = 0;
  for (const l of s.layers) {
    if (l.area <= 0) continue;
    const eps = top * (c - l.depth) / c;
    let sigma = steelStress(t, eps);
    if (sigma > 0) sigma -= conc.stressAt(l.depth);
    const f = sigma * l.area * KN;
    n += f; m += f * (s.h / 2 - l.depth);
    deepest = Math.max(deepest, l.depth);
  }
  return { c, n, m, epsT: top * (deepest - c) / c, cc: conc.force, a: Math.min(conc.a, s.h) };
}

export function stripAtAxial(s: Strip, t: Is456Mat, n: number): StripState | null {
  let lo = 1e-6 * s.h, hi = 200 * s.h;
  if (stripState(s, t, hi).n < n || stripState(s, t, lo).n > n) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (stripState(s, t, mid).n > n) hi = mid; else lo = mid;
  }
  return stripState(s, t, (lo + hi) / 2);
}

export const stripCapacity = (s: Strip, t: Is456Mat, n = 0): number => Math.max(0, stripAtAxial(s, t, n)?.m ?? 0);

/** Mu,r of a strip in equilibrium: past xu,max it stays at the limiting moment, whatever tension steel it has (Annex G-1.1(c), (d)). */
export function momentWithinLimit(s: Strip, t: Is456Mat, st: StripState): number {
  if (st.epsT >= t.epsLimit - 1e-9) return st.m;
  const d = Math.max(...s.layers.map((l) => l.depth));
  const held = stripState({ ...s, layers: s.layers.filter((l) => l.depth < d) }, t, xuMaxRatio(t) * d);
  return Math.min(st.m, held.m + (held.n - st.n) * (d - s.h / 2));
}

/** The tension steel that puts the neutral axis at xu,max with no axial force: the most a singly reinforced section takes (38.1(f)), m². */
export function limitingArea(s: Strip, t: Is456Mat, d: number): number {
  const xu = xuMaxRatio(t) * d;
  return block(s, BLOCK_DEPTH * xu).area * BLOCK_STRESS * t.fck / t.fyd;
}

export interface FlexureDesign {
  /** cm². */
  as: number; asComp: number; asLim: number;
  c: number; epsT: number; z: number;
  impossible: boolean;
}

/** Tension steel for Mu (kN·m) at axial force nu (kN, + compression), with compression steel where a singly reinforced section would put xu past xu,max (38.1(f), Annex G). */
export function designFlexure(geom: Omit<Strip, 'layers'>, t: Is456Mat, mu: number, nu: number, d: number, dPrime: number): FlexureDesign {
  const s = (as: number): Strip => ({ ...geom, layers: [{ depth: d, area: as }] });
  const asLim = limitingArea(s(0), t, d);
  const none = { as: 0, asComp: 0, asLim: asLim * 1e4, c: 0, epsT: 0, z: 0, impossible: false };
  if (!(mu > 1e-9)) return none;
  const mr = (as: number) => stripCapacity(s(as), t, nu);
  const ductile = (as: number) => { const st = stripAtAxial(s(as), t, nu); return !!st && st.epsT >= t.epsLimit - 1e-12; };
  let cap = asLim;
  if (!ductile(cap)) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ductile(mid)) lo = mid; else hi = mid; }
    cap = lo;
  }
  if (mr(cap) >= mu) {
    let lo = 0, hi = cap;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mr(mid) >= mu) hi = mid; else lo = mid; }
    const st = stripAtAxial(s(hi), t, nu)!;
    return { ...none, as: hi * 1e4, c: st.c, epsT: st.epsT, z: d - 0.42 * st.c };
  }
  const st = stripAtAxial(s(cap), t, nu);
  if (!st) return { ...none, impossible: true };
  const dm = mu - st.m;
  const lever = d - dPrime;
  const epsC = topStrain(st.c, geom.h) * (st.c - dPrime) / st.c;
  const sigmaC = steelStress(t, Math.max(0, epsC)) - BLOCK_STRESS * t.fck;
  if (lever <= 0 || sigmaC <= 0) return { ...none, as: cap * 1e4, impossible: true, c: st.c, epsT: st.epsT };
  const asComp = dm / (lever * sigmaC * KN);
  return { ...none, as: (cap + dm / (lever * t.fyd * KN)) * 1e4, asComp: asComp * 1e4, c: st.c, epsT: st.epsT, z: d - 0.42 * st.c };
}
