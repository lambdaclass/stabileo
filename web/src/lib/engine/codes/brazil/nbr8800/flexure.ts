import type { SteelDesignParams } from '../../argentina/cirsoc301';
import { anglePrincipal, angleGeometry, doubleAngle, resolvedAngleMoment, type DoubleAngle } from './angle';
import type { Refusal } from './compression';
import { GAMMA_A1, RESIDUAL, effectiveWidth, kcOf, line, note, round, type NbrSection, type Steps } from './section';

export interface FlexureStrength { Mrd: number; Mpl: number; Mn: number; Lp: number; Lr: number; clause: string }
type State = 'plastic' | 'yield' | 'tensionFlange' | 'flt' | 'fltStem' | 'flm' | 'fla' | 'wall';
interface Reading { state: State; Mn: number }

/** Factor on Cb with gravity load on the top flange: 1.4^(2y/h0) at y = −h0/2 (Guide to Stability Design Criteria, which 5.4.2.5 refers to). */
export const TOP_FLANGE_CB = 1 / 1.4;

/** D.2.1 and D.2.2: the plateau, the straight line to (λr, Mr) and the elastic branch. */
export function branch(lambda: number, lp: number, lr: number, top: number, Mr: number, Mcr: number): number {
  if (lambda <= lp) return top;
  if (lambda <= lr) return Math.min(top, top - (top - Mr) * (lambda - lp) / (lr - lp));
  return Math.min(top, Mcr);
}

const kNm = (Nmm: number) => Nmm / 1e6;
const root = (s: Pick<NbrSection, 'E' | 'fy'>) => Math.sqrt(s.E / s.fy);

function push(steps: Steps, out: Reading[], state: State, lambda: number, lp: number, lr: number, Mn: number): void {
  out.push({ state, Mn });
  steps.push(note(`m.${state}`, { lam: round(lambda, 1), lp: round(lp, 1), lr: round(lr, 1), Mn: round(kNm(Mn), 2) }));
}

/** 5.4.2.2 caps the governing state at 1.50·W·fy. */
function close(steps: Steps, out: Reading[], W: number, fy: number, Mpl: number, clause: string, Lp = 0, Lr = 0): FlexureStrength {
  const least = out.reduce((a, b) => (b.Mn < a.Mn ? b : a));
  const cap = 1.5 * W * fy, Mn = Math.min(least.Mn, cap);
  if (cap < least.Mn) steps.push(note('m.cap', { Mn: round(kNm(cap), 2) }));
  steps.push(line('MRd', `Mn/γa1 = ${round(kNm(Mn), 2)}/1.10`, kNm(Mn) / GAMMA_A1, 'kN·m', 2));
  return { Mrd: kNm(Mn) / GAMMA_A1, Mpl: kNm(Mpl), Mn: kNm(Mn), Lp: Lp / 1e3, Lr: Lr / 1e3, clause };
}

/** Elastic lateral-torsional moment of D.2.8-a, N·mm. */
export function elasticFlt(s: NbrSection, Lb: number, Cb: number): number {
  return Cb * Math.PI ** 2 * s.E * s.Iy / Lb ** 2 * Math.sqrt(s.Cw / s.Iy * (1 + 0.039 * s.J * Lb ** 2 / s.Cw));
}

function unbraced(p: SteelDesignParams, family: NbrSection['family'], steps: Steps): { Lb: number; Cb: number } {
  const Lb = Math.max(0, p.Lb * 1e3), top = p.loadPosition === 'topFlange' && (family === 'I' || family === 'U');
  const base = p.Cb ?? 1, Cb = top ? base * TOP_FLANGE_CB : base;
  if (Lb > 0) steps.push(note(top ? 'm.cbTop' : 'm.cb', { Lb: round(p.Lb, 2), Cb: round(Cb, 2), base: round(base, 2) }));
  return { Lb, Cb };
}

export function flangeLocal(s: NbrSection, lambda: number, Mpl: number, W: number): { Mn: number; lp: number; lr: number } {
  const fr = (1 - RESIDUAL) * s.fy, lp = 0.38 * root(s), kc = kcOf(s);
  const lr = s.welded ? 0.95 * Math.sqrt(s.E * kc / fr) : 0.83 * Math.sqrt(s.E / fr);
  const mcr = (s.welded ? 0.9 * kc : 0.69) * s.E * W / lambda ** 2;
  return { Mn: branch(lambda, lp, lr, Mpl, fr * W, mcr), lp, lr };
}

/** Annex E: an I whose web is past 5.70·√(E/fy). */
function slenderWebI(p: SteelDesignParams, s: NbrSection, steps: Steps): FlexureStrength | Refusal {
  const lam = s.h / s.tw, clause = 'E.2', max = Math.min(260, 0.42 * s.E / s.fy), ar = s.h * s.tw / (s.bf * s.tf);
  if (lam > max) return { refused: note('refuse.webTooSlender', { ht: round(lam, 1), lim: round(max, 1) }), clause: 'E.1.3' };
  if (ar > 10) return { refused: note('refuse.webArea', { ar: round(ar, 1) }), clause: 'E.2.2' };
  const kpg = Math.min(1, 1 - ar / (1200 + 300 * ar) * (lam - 5.7 * root(s))), fr = (1 - RESIDUAL) * s.fy;
  steps.push(line('kpg', '1 − ar/(1200 + 300·ar)·(hc/tw − 5.70·√(E/fy))', kpg));
  const out: Reading[] = [], My = kpg * s.fy * s.Wx, Mr = kpg * fr * s.Wx;
  push(steps, out, 'tensionFlange', lam, 0, 5.7 * root(s), s.fy * s.Wx);
  const { Lb, Cb } = unbraced(p, 'I', steps);
  const third = s.h / 6, ryc = Math.sqrt((s.tf * s.bf ** 3 + third * s.tw ** 3) / 12 / (s.bf * s.tf + third * s.tw));
  const lp = 1.1 * root(s), lr = Math.PI * Math.sqrt(s.E * Cb / fr), lb = Lb / ryc;
  push(steps, out, 'flt', lb, lp, lr, lb > 0 ? branch(lb, lp, lr, My, Mr, Cb * kpg * Math.PI ** 2 * s.E * s.Wx / lb ** 2) : My);
  const kc = kcOf(s), lf = s.bf / (2 * s.tf), lfp = 0.38 * root(s), lfr = 0.95 * Math.sqrt(kc * s.E / fr);
  push(steps, out, 'flm', lf, lfp, lfr, branch(lf, lfp, lfr, My, Mr, 0.9 * kpg * s.E * kc * s.Wx / lf ** 2));
  return close(steps, out, s.Wx, s.fy, s.Zx * s.fy, clause, lp * ryc, lr * ryc);
}

function strongOpen(p: SteelDesignParams, s: NbrSection, steps: Steps): FlexureStrength | Refusal {
  const web = s.h / s.tw, r = root(s);
  if (web > 5.7 * r) return s.family === 'I' ? slenderWebI(p, s, steps) : { refused: note('refuse.channelWeb', { ht: round(web, 1), lim: round(5.7 * r, 1) }), clause: 'E.1.2' };
  const Mpl = s.Zx * s.fy, fr = (1 - RESIDUAL) * s.fy, Mr = fr * s.Wx, out: Reading[] = [];
  steps.push(line('Mpl', 'Zx·fy', kNm(Mpl), 'kN·m', 2));
  const { Lb, Cb } = unbraced(p, s.family, steps), ry = Math.sqrt(s.Iy / s.A), b1 = Mr / (s.E * s.J);
  const lp = 1.76 * r;
  const lr = 1.38 * Cb * Math.sqrt(s.Iy * s.J) / (ry * s.J * b1) * Math.sqrt(1 + Math.sqrt(1 + 27 * s.Cw * b1 ** 2 / (Cb ** 2 * s.Iy)));
  push(steps, out, 'flt', Lb / ry, lp, lr, Lb > 0 ? branch(Lb / ry, lp, Math.max(lp, lr), Mpl, Mr, elasticFlt(s, Lb, Cb)) : Mpl);
  const flange = s.family === 'U' ? s.bf / s.tf : s.bf / (2 * s.tf), f = flangeLocal(s, flange, Mpl, s.Wx);
  push(steps, out, 'flm', flange, f.lp, f.lr, f.Mn);
  push(steps, out, 'fla', web, 3.76 * r, 5.7 * r, branch(web, 3.76 * r, 5.7 * r, Mpl, s.fy * s.Wx, s.fy * s.Wx));
  return close(steps, out, s.Wx, s.fy, Mpl, 'D.2.1', lp * ry, lr * ry);
}

/** The elastic modulus to the flange tips of a channel whose web is cut to `hef` (D.2.8-d), over that of the whole one. */
export function channelEffectiveRatio(s: NbrSection, hef: number): number {
  const modulus = (web: number) => {
    const aw = web * s.tw, b = s.bf - s.tw, af = 2 * b * s.tf;
    const x = (aw * s.tw / 2 + af * (s.tw + b / 2)) / (aw + af);
    const I = web * s.tw ** 3 / 12 + aw * (x - s.tw / 2) ** 2 + 2 * s.tf * b ** 3 / 12 + af * (s.tw + b / 2 - x) ** 2;
    return I / (s.bf - x);
  };
  return modulus(Math.max(0, s.d - s.h + hef)) / modulus(s.d);
}

function weakOpen(s: NbrSection, steps: Steps): FlexureStrength {
  const Mpl = s.Zy * s.fy, out: Reading[] = [];
  steps.push(line('Mpl', 'Zy·fy', kNm(Mpl), 'kN·m', 2));
  const flange = s.family === 'U' ? s.bf / s.tf : s.bf / (2 * s.tf), f = flangeLocal(s, flange, Mpl, s.Wy);
  push(steps, out, 'flm', flange, f.lp, f.lr, f.Mn);
  if (s.family === 'U') {
    const r = root(s), lam = s.h / s.tw, hef = effectiveWidth(s.h, s.tw, 1.49 * r, 'AA', 1), Wef = s.Wy * channelEffectiveRatio(s, hef);
    push(steps, out, 'fla', lam, 1.12 * r, 1.4 * r, branch(lam, 1.12 * r, 1.4 * r, Mpl, s.fy * Wef, Wef ** 2 / s.Wy * s.fy));
  }
  return close(steps, out, s.Wy, s.fy, Mpl, 'D.2.2');
}

/** A box or rectangular tube about one axis: the walls across it are its flanges. */
interface BoxAxis { flange: number; tf: number; web: number; tw: number; depth: number; Z: number; W: number; I: number; other: number }

function boxAxis(s: NbrSection, axis: 'strong' | 'weak'): BoxAxis {
  const tube = s.family === 'RHS', across = tube ? s.bf - 4 * s.tf : s.bf - 2 * s.tw, along = s.h;
  return axis === 'strong'
    ? { flange: across, tf: s.tf, web: along, tw: s.tw, depth: s.d, Z: s.Zx, W: s.Wx, I: s.Ix, other: s.Iy }
    : { flange: along, tf: s.tw, web: across, tw: s.tf, depth: s.bf, Z: s.Zy, W: s.Wy, I: s.Iy, other: s.Ix };
}

/** Wef of D.2.7: the compressed flange cut to bef, the least modulus. */
export function boxEffectiveModulus(a: Pick<BoxAxis, 'flange' | 'tf' | 'depth' | 'I'>, A: number, bef: number): number {
  const lost = Math.max(0, a.flange - bef) * a.tf, y = a.depth / 2 - a.tf / 2, shift = lost * y / (A - lost);
  const I = a.I - lost * y * y - (A - lost) * shift * shift;
  return I / (a.depth / 2 + shift);
}

function closedFlexure(p: SteelDesignParams, s: NbrSection, axis: 'strong' | 'weak', steps: Steps): FlexureStrength | Refusal {
  const a = boxAxis(s, axis), r = root(s), Mpl = a.Z * s.fy, My = a.W * s.fy, out: Reading[] = [];
  const web = a.web / a.tw, flange = a.flange / a.tf, limit = (s.family === 'RHS' ? 1.4 : 1.49) * r;
  steps.push(line('Mpl', 'Z·fy', kNm(Mpl), 'kN·m', 2));
  let Lp = 0, Lr = 0;
  if (a.I > a.other * (1 + 1e-9)) {
    const { Lb, Cb } = axis === 'strong' ? unbraced(p, s.family, steps) : { Lb: Math.max(0, p.Lb * 1e3), Cb: 1 };
    const ry = Math.sqrt(a.other / s.A), Mr = (1 - RESIDUAL) * My, k = s.E * Math.sqrt(s.J * s.A), lam = Lb / ry;
    Lp = 0.13 * k / Mpl * ry; Lr = 2 * Cb * k / Mr * ry;
    push(steps, out, 'flt', lam, Lp / ry, Lr / ry, lam > 0 ? branch(lam, Lp / ry, Math.max(Lp, Lr) / ry, Mpl, Mr, 2 * Cb * k / lam) : Mpl);
  }
  const bef = effectiveWidth(a.flange, a.tf, limit, s.family === 'RHS' ? 'tube' : 'AA', 1);
  if (web > 5.7 * r) {
    const max = Math.min(260, 0.42 * s.E / s.fy), ar = 2 * a.web * a.tw / (a.flange * a.tf);
    if (web > max) return { refused: note('refuse.webTooSlender', { ht: round(web, 1), lim: round(max, 1) }), clause: 'E.1.3' };
    if (ar > 10) return { refused: note('refuse.webArea', { ar: round(ar, 1) }), clause: 'E.2.2' };
    const kpg = Math.min(1, 1 - ar / (1200 + 300 * ar) * (web - 5.7 * r));
    steps.push(line('kpg', '1 − ar/(1200 + 300·ar)·(hc/tw − 5.70·√(E/fy))', kpg));
    push(steps, out, 'tensionFlange', web, 0, 5.7 * r, My);
    push(steps, out, 'flm', flange, 0, 0, Math.min(kpg * My, 0.9 * kpg * s.E * 4 * a.W / flange ** 2));
    return close(steps, out, a.W, s.fy, Mpl, 'E.2', Lp, Lr);
  }
  const flm = flange <= 1.12 * r ? Mpl : flange <= limit ? Math.min(Mpl, Mpl - (Mpl - My) * (3.57 * flange / r - 4)) : s.fy * boxEffectiveModulus(a, s.A, bef) * (a.W / (a.I / (a.depth / 2)));
  push(steps, out, 'flm', flange, 1.12 * r, limit, flm);
  push(steps, out, 'fla', web, 2.42 * r, 5.7 * r, web <= 2.42 * r ? Mpl : Math.min(Mpl, Mpl - (Mpl - My) * (0.305 * web / r - 0.738)));
  return close(steps, out, a.W, s.fy, Mpl, 'D.2.7', Lp, Lr);
}

function roundTube(s: NbrSection, steps: Steps): FlexureStrength | Refusal {
  const lam = s.d / s.tw, k = s.E / s.fy, Mpl = s.Zx * s.fy;
  if (lam > 0.45 * k) return { refused: note('refuse.tubeWall', { dt: round(lam, 1), lim: round(0.45 * k, 1) }), clause: 'D.2.6' };
  const Mn = lam <= 0.07 * k ? Mpl : lam <= 0.31 * k ? Math.min(Mpl, (0.021 * s.E / lam + s.fy) * s.Wx) : 0.33 * s.E / lam * s.Wx;
  const out: Reading[] = [];
  push(steps, out, 'wall', lam, 0.07 * k, 0.31 * k, Mn);
  return close(steps, out, s.Wx, s.fy, Mpl, 'D.2.6');
}

function solidBar(p: SteelDesignParams, s: NbrSection, axis: 'strong' | 'weak', steps: Steps): FlexureStrength {
  const [Z, W, I, other] = axis === 'strong' ? [s.Zx, s.Wx, s.Ix, s.Iy] : [s.Zy, s.Wy, s.Iy, s.Ix], Mpl = Z * s.fy, out: Reading[] = [];
  if (s.family === 'rod' || I <= other * (1 + 1e-9)) {
    push(steps, out, 'plastic', 0, 0, 0, Mpl);
    return close(steps, out, W, s.fy, Mpl, 'D.2.5');
  }
  const { Lb, Cb } = axis === 'strong' ? unbraced(p, s.family, steps) : { Lb: Math.max(0, p.Lb * 1e3), Cb: 1 };
  const ry = Math.sqrt(other / s.A), k = s.E * Math.sqrt(s.J * s.A), Mr = s.fy * W, lp = 0.13 * k / Mpl, lr = 2 * Cb * k / Mr, lam = Lb / ry;
  push(steps, out, 'flt', lam, lp, lr, lam > 0 ? branch(lam, lp, lr, Mpl, Mr, 2 * Cb * k / lam) : Mpl);
  return close(steps, out, W, s.fy, Mpl, 'D.2.1', lp * ry, lr * ry);
}

/** The lateral-torsional moment of a tee or a pair of angles, its stem in tension (+1) or in compression (−1), N·mm. */
export function teeElasticMoment(E: number, Iy: number, J: number, d: number, Lb: number, sign: 1 | -1): number {
  const B = 2.3 * d / Lb * Math.sqrt(Iy / J);
  return 1.95 * E / Lb * Math.sqrt(Iy * J) * (sign * B + Math.sqrt(1 + B * B));
}

interface TeeShape { E: number; fy: number; Iy: number; J: number; A: number; d: number; Z: number; Wstem: number; Wflange: number }

function stemInTension(t: TeeShape, Lb: number): { lam: number; lp: number; lr: number; Mn: number } {
  const W = Math.min(t.Wstem, t.Wflange), Mpl = Math.min(t.Z * t.fy, 1.5 * W * t.fy), My = t.fy * W, ry = Math.sqrt(t.Iy / t.A), lam = Lb / ry;
  const lp = 1.76 * Math.sqrt(t.E / t.fy);
  const lr = 1.95 * t.E / (ry * t.fy) * Math.sqrt(t.Iy * t.J) / W * Math.sqrt(2.36 * t.fy / t.E * t.d * W / t.J + 1);
  return { lam, lp, lr, Mn: Lb > 0 ? branch(lam, lp, Math.max(lp, lr), Mpl, My, teeElasticMoment(t.E, t.Iy, t.J, t.d, Lb, 1)) : Mpl };
}

/** D.2.3. Which face the stem hangs from is not known, so both readings are made and the lower governs. */
function teeFlexure(p: SteelDesignParams, s: NbrSection, steps: Steps): FlexureStrength {
  const yc = s.Ix / s.Wx > s.d / 2 ? s.d - s.Ix / s.Wx : s.Ix / s.Wx, Wflange = s.Ix / yc, Wstem = s.Ix / (s.d - yc), Lb = Math.max(0, p.Lb * 1e3), r = root(s);
  const t: TeeShape = { E: s.E, fy: s.fy, Iy: s.Iy, J: s.J, A: s.A, d: s.d, Z: s.Zx, Wstem, Wflange }, Mpl = s.Zx * s.fy, out: Reading[] = [];
  steps.push(note('m.stem'));
  const flt = stemInTension(t, Lb), stem = s.d / s.tw, flange = s.bf / (2 * s.tf);
  push(steps, out, 'flt', flt.lam, flt.lp, flt.lr, flt.Mn);
  const Mr = Math.min((1 - RESIDUAL) * s.fy * Wflange, s.fy * Wstem), lfp = 0.38 * r, lfr = 0.83 * Math.sqrt(s.E / ((1 - RESIDUAL) * s.fy));
  push(steps, out, 'flm', flange, lfp, lfr, branch(flange, lfp, lfr, Mpl, Mr, 0.7 * s.E * Wflange / flange ** 2));
  const My = s.fy * s.Wx, y = 0.84 * r, lr = 1.52 * r;
  push(steps, out, 'fla', stem, y, lr, stem <= y ? My : stem <= lr ? (1.43 - 0.515 * stem / r) * My : 1.52 * s.E * s.Wx / stem ** 2);
  if (Lb > 0) push(steps, out, 'fltStem', Lb / Math.sqrt(s.Iy / s.A), 0, 0, Math.min(My, teeElasticMoment(s.E, s.Iy, s.J, s.d, Lb, -1)));
  return close(steps, out, s.Wx, s.fy, Mpl, 'D.2.3');
}

/** The legs of a pair of angles in bending (D.2.4), over fy·W. */
export function pairLegFactor(bt: number, E: number, fy: number): number {
  const r = Math.sqrt(E / fy);
  return bt <= 0.54 * r ? 1.5 : bt <= 0.91 * r ? Math.min(1.5, 2.43 - 1.72 * bt / r) : 0.7 * E / (fy * bt * bt);
}

function pairFlexure(p: SteelDesignParams, a: DoubleAngle, steps: Steps): FlexureStrength {
  const { Fy: fy, E } = p, t = a.g.t, Lb = Math.max(0, p.Lb * 1e3), Wflange = a.Ix / a.yc, Wstem = a.Ix / (a.web - a.yc), W = Math.min(Wflange, Wstem), My = fy * W;
  const bf = 2 * a.out, tw = 2 * t, af = bf * t, aw = (a.web - t) * tw, half = (af + aw) / 2, yp = af >= half ? half / bf : t + (half - af) / tw;
  const Z = af >= half ? bf * yp * yp / 2 + bf * (t - yp) ** 2 / 2 + aw * (t + (a.web - t) / 2 - yp) : af * (yp - t / 2) + tw * (yp - t) ** 2 / 2 + tw * (a.web - yp) ** 2 / 2;
  const s: TeeShape = { E, fy, Iy: a.Iy, J: a.J, A: a.A, d: a.web, Z, Wstem, Wflange }, out: Reading[] = [], r = Math.sqrt(E / fy);
  steps.push(note('m.stem'));
  const flt = stemInTension(s, Lb);
  push(steps, out, 'flt', flt.lam, flt.lp, flt.lr, flt.Mn);
  push(steps, out, 'flm', a.out / t, 0.54 * r, 0.91 * r, Math.min(1.5 * My, pairLegFactor(a.out / t, E, fy) * fy * Wflange));
  push(steps, out, 'fla', a.web / t, 0.54 * r, 0.91 * r, pairLegFactor(a.web / t, E, fy) * My);
  if (Lb > 0) {
    const mcr = teeElasticMoment(E, a.Iy, a.J, a.web, Lb, -1);
    push(steps, out, 'fltStem', Lb / a.ry, 0, 0, My <= mcr ? Math.min(1.5, 1.92 - 1.17 * Math.sqrt(My / mcr)) * My : (0.92 - 0.17 * mcr / My) * mcr);
  }
  return close(steps, out, W, fy, Z * fy, 'D.2.4');
}

/** The elastic moment of a tee about its axis of symmetry (5.5.2.3), read only where no instability lowers it. */
function teeWeak(s: NbrSection, steps: Steps): FlexureStrength | Refusal {
  const lam = s.bf / (2 * s.tf), lim = 0.56 * root(s), out: Reading[] = [];
  if (s.Iy > s.Ix || lam > lim) return { refused: note('refuse.teeWeak', { lam: round(lam, 1), lim: round(lim, 1) }), clause: '5.5.2.3' };
  push(steps, out, 'yield', lam, 0, lim, s.fy * s.Wy);
  return close(steps, out, s.Wy, s.fy, s.fy * s.Wy, '5.5.2.3');
}

export function flexureStrength(p: SteelDesignParams, s: NbrSection, axis: 'strong' | 'weak', steps: Steps): FlexureStrength | Refusal {
  switch (s.family) {
    case 'I': case 'U': return axis === 'strong' ? strongOpen(p, s, steps) : weakOpen(s, steps);
    case 'box': case 'RHS': return closedFlexure(p, s, axis, steps);
    case 'CHS': return roundTube(s, steps);
    case 'T': return axis === 'strong' ? teeFlexure(p, s, steps) : teeWeak(s, steps);
    case 'rod': case 'solid': return solidBar(p, s, axis, steps);
  }
}

const elastic = (Mrd: number, steps: Steps): FlexureStrength => {
  steps.push(line('MRd', '5.5.2.3', Mrd, 'kN·m', 2));
  return { Mrd, Mpl: Mrd * GAMMA_A1, Mn: Mrd * GAMMA_A1, Lp: 0, Lr: 0, clause: '5.5.2.3' };
};

/** A single angle, its strong axis parallel to the short leg unless the long one lies along `b`. */
export function angleFlexure(p: SteelDesignParams, axis: 'strong' | 'weak', steps: Steps): FlexureStrength | Refusal {
  const g = p.angle && angleGeometry(p.angle);
  if (!g) return { refused: note('refuse.angleData'), clause: '5.5.2.3' };
  return elastic(resolvedAngleMoment(anglePrincipal(g, p, steps), (axis === 'strong') === (p.b > p.h)), steps);
}

export function doubleAngleFlexure(p: SteelDesignParams, axis: 'strong' | 'weak', steps: Steps): FlexureStrength | Refusal {
  const a = p.angle && doubleAngle(p.angle);
  if (!a) return { refused: note('refuse.angleData'), clause: 'D.2.4' };
  if (axis === 'strong') return pairFlexure(p, a, steps);
  return elastic(2 * resolvedAngleMoment(anglePrincipal(a.g, p, steps), a.longBack), steps);
}
