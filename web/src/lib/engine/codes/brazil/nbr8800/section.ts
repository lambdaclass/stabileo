import type { EngineMessage } from '../../../../codes/message';
import type { SteelDesignParams, SteelShape } from '../../argentina/cirsoc301';

export const GAMMA_A1 = 1.1;
export const GAMMA_A2 = 1.35;
export const RESIDUAL = 0.3;
const G_STEEL = 77000;

/** A steel section in N and mm, x the strong axis of the app and y the weak one. */
export interface NbrSection {
  family: Exclude<SteelShape, 'L' | '2L'>;
  fy: number; fu: number; E: number; G: number;
  A: number; Ix: number; Iy: number; J: number; Cw: number;
  Zx: number; Zy: number; Wx: number; Wy: number;
  d: number; bf: number; tw: number; tf: number;
  /** Clear web: between flanges, or the flat part of a tube's side. */
  h: number;
  welded: boolean;
  /** From the shear centre to the centroid, along the axis of symmetry. */
  offset: number;
}

export type Steps = EngineMessage[];
export const round = (v: number, d = 3): number => Math.round(v * 10 ** d) / 10 ** d;
/** One line of the working, its symbols the same in every language. */
export const line = (s: string, e: string, v: number, u = '', d = 3): EngineMessage =>
  ({ key: 'nbr88.eq', params: { s, e, v: round(v, d), u } });
export const note = (key: string, params: Record<string, number | string> = {}): EngineMessage => ({ key: `nbr88.${key}`, params });

const finite = (...xs: number[]) => xs.every((x) => Number.isFinite(x) && x > 0);

/** The centroid of a tee from the outer face of its flange. */
export function teeCentroid(d: number, bf: number, tf: number, tw: number): number {
  const af = bf * tf, aw = (d - tf) * tw;
  return (af * tf / 2 + aw * (tf + (d - tf) / 2)) / (af + aw);
}

/** The centroid of a channel from the back of its web. */
export function channelCentroid(d: number, bf: number, tf: number, tw: number): number {
  const web = d * tw, flanges = 2 * (bf - tw) * tf;
  return (web * tw / 2 + flanges * (tw + (bf - tw) / 2)) / (web + flanges);
}

function channelShearOffset(d: number, bf: number, tf: number, tw: number): number {
  const b = bf - tw / 2, h = d - tf;
  const e = 3 * b * b * tf / (6 * b * tf + h * tw);
  return e + channelCentroid(d, bf, tf, tw) - tw / 2;
}

function plasticTee(d: number, bf: number, tf: number, tw: number): number {
  const af = bf * tf, aw = (d - tf) * tw, half = (af + aw) / 2;
  if (af >= half) {
    const y = half / bf;
    return bf * y * y / 2 + bf * (tf - y) ** 2 / 2 + aw * (tf + (d - tf) / 2 - y);
  }
  const y = tf + (half - af) / tw;
  return af * (y - tf / 2) + tw * (y - tf) ** 2 / 2 + tw * (d - y) ** 2 / 2;
}

/** Cw of D.2.8-a for an I and a channel. */
function warping(family: NbrSection['family'], d: number, bf: number, tf: number, tw: number, Iy: number): number {
  if (family === 'I') return Iy * (d - tf) ** 2 / 4;
  if (family !== 'U') return 0;
  const b = bf - 0.5 * tw, h = d - tf;
  return tf * b ** 3 * h * h / 12 * (3 * b * tf + 2 * h * tw) / (6 * b * tf + h * tw);
}

/** The section of `p` in N and mm; null when a dimension the clauses need is missing. */
export function nbrSection(p: SteelDesignParams, family: NbrSection['family']): NbrSection | null {
  const round_ = family === 'CHS' || family === 'rod';
  const d = p.h * 1e3, bf = (round_ ? p.h : p.b) * 1e3, tw = p.tw * 1e3, tf = p.tf * 1e3;
  const A = p.A * 1e6, Ix = p.Iz * 1e12, Iy = p.Iy * 1e12;
  if (!finite(p.Fy, p.Fu, p.E, A, Ix, Iy, d, bf)) return null;
  const solid = family === 'solid' || family === 'rod';
  if (!solid && !(finite(tw, tf) && 2 * tf < d && tw < bf)) return null;
  const hw = p.hw !== undefined ? p.hw * 1e3 : undefined;
  const h = family === 'T' ? d - tf : family === 'RHS' ? d - 4 * tf : solid || round_ ? d : hw ?? d - 2 * tf;
  const di = d - 2 * tf, bi = bf - 2 * tw, D = d, Di = d - 2 * tw;
  const cx = family === 'U' ? channelCentroid(d, bf, tf, tw) : bf / 2;
  const plates: { Zx: number; Zy: number; J: number } =
    family === 'I' ? { Zx: bf * tf * (d - tf) + tw * di * di / 4, Zy: tf * bf * bf / 2 + di * tw * tw / 4, J: (2 * bf * tf ** 3 + (d - tf) * tw ** 3) / 3 }
    : family === 'U' ? { Zx: bf * tf * (d - tf) + tw * di * di / 4, Zy: 1.5 * Iy / (bf - cx), J: (2 * (bf - tw / 2) * tf ** 3 + (d - tf) * tw ** 3) / 3 }
    : family === 'T' ? { Zx: plasticTee(d, bf, tf, tw), Zy: tf * bf * bf / 4 + (d - tf) * tw * tw / 4, J: (bf * tf ** 3 + (d - tf / 2) * tw ** 3) / 3 }
    : family === 'solid' ? { Zx: bf * d * d / 4, Zy: d * bf * bf / 4, J: Math.max(d, bf) * Math.min(d, bf) ** 3 / 3 * (1 - 0.63 * Math.min(d, bf) / Math.max(d, bf)) }
    : family === 'rod' ? { Zx: D ** 3 / 6, Zy: D ** 3 / 6, J: Math.PI * D ** 4 / 32 }
    : family === 'CHS' ? { Zx: (D ** 3 - Di ** 3) / 6, Zy: (D ** 3 - Di ** 3) / 6, J: Ix + Iy }
    : { Zx: (bf * d * d - bi * di * di) / 4, Zy: (d * bf * bf - di * bi * bi) / 4, J: 2 * ((bf - tw) * (d - tf)) ** 2 / ((bf - tw) / tf + (d - tf) / tw) };
  const yt = family === 'T' ? teeCentroid(d, bf, tf, tw) : d / 2;
  const given = (v: number | undefined, k: number, fallback: number) => (v !== undefined && v > 0 && Number.isFinite(v) ? v * k : fallback);
  return {
    family, fy: p.Fy, fu: p.Fu, E: p.E, G: p.G ?? G_STEEL,
    A, Ix, Iy, J: given(p.J, 1e12, plates.J), Cw: given(p.Cw, 1e18, warping(family, d, bf, tf, tw, Iy)),
    Zx: given(p.Zx, 1e9, plates.Zx), Zy: given(p.Zy, 1e9, plates.Zy),
    Wx: given(p.Sx, 1e9, Ix / Math.max(yt, d - yt)), Wy: given(p.Sy, 1e9, Iy / Math.max(cx, bf - cx)),
    d, bf, tw, tf, h, welded: p.builtUp === true,
    offset: p.shearCentreOffset !== undefined ? p.shearCentreOffset * 1e3 : family === 'U' ? channelShearOffset(d, bf, tf, tw) : family === 'T' ? yt - tf / 2 : 0,
  };
}

/** Table 4, note a. */
export const kcOf = (s: Pick<NbrSection, 'h' | 'tw'>): number => Math.min(0.76, Math.max(0.35, 4 / Math.sqrt(s.h / s.tw)));

/** χ of 5.3.3.1. */
export const chiOf = (lambda0: number): number => (lambda0 <= 1.5 ? 0.658 ** (lambda0 * lambda0) : 0.877 / (lambda0 * lambda0));

export type EdgeKind = 'AA' | 'tube' | 'AL';
const C1C2: Readonly<Record<EdgeKind, readonly [number, number]>> = { AA: [0.18, 1.31], tube: [0.2, 1.38], AL: [0.22, 1.49] };

/** bef of 5.3.4.2 for a plate b × t whose limit is `lim`, at the reduction `chi`. */
export function effectiveWidth(b: number, t: number, lim: number, kind: EdgeKind, chi: number): number {
  const bt = b / t;
  if (bt <= lim / Math.sqrt(chi)) return b;
  const [c1, c2] = C1C2[kind];
  const r = c2 * lim / bt / Math.sqrt(chi);
  return Math.min(b, b * (1 - c1 * r) * r);
}
