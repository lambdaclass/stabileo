import { centimetres, type Fmt } from './format';
import { barArea, roundDown } from './bars';
import type { FootingAnchorage } from './footing-design';
import type { FootingAdopted, FootingMesh, LayerAnchorage, TallHook } from './footing-types';
import type { Materials } from './types';

/** §13.3.3.3: the share of the short direction's steel in the central band, β the long side over the short. */
export const bandShare = (B: number, L: number): number => {
  const beta = Math.max(B, L) / Math.max(1e-9, Math.min(B, L));
  return 2 / (beta + 1);
};

/** Whether the bars along `dir` are the short direction of a rectangular footing, so a central band holds part of them. */
export const isBanded = (dir: 'x' | 'y', B: number, L: number): boolean =>
  Math.abs(B - L) > 1e-6 && (dir === 'x' ? B < L : L < B);

export interface MeshSpan {
  /** Where the bars of the layer lie across it, m from the footing's centroid. */
  positions: number[];
  /** The bars inside the central band, when there is one. */
  inBand: number;
  band?: { lo: number; hi: number };
}

const evenly = (lo: number, hi: number, s: number): number[] => {
  if (hi - lo < 1e-9) return [lo];
  const n = Math.ceil((hi - lo) / s - 1e-9) + 1;
  return Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
};

const pitched = (lo: number, hi: number, s: number, pitch: number): number[] => {
  const gap = hi - lo;
  if (gap < pitch - 1e-9) return [lo];
  const n = Math.ceil(gap / s - 1e-9);
  return evenly(lo, hi, gap / n < pitch - 1e-9 ? gap / Math.max(1, Math.floor(gap / pitch + 1e-9)) : s);
};

/** The bars of a layer laid across its footing: every bar within the cover, at most `spacing` apart, or `outer` apart outside the band. */
export function meshSpan(dir: 'x' | 'y', a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'>, m: FootingMesh, cover: number): MeshSpan {
  if (!(m.dia > 0) || !(m.spacing > 0)) return { positions: [], inBand: 0 };
  const across = dir === 'x' ? a.L : a.B;
  const lo = -across / 2 + cover + m.dia / 2000, hi = -lo;
  if (m.bands && m.bands.count > 0) return pileBandSpan(m, m.bands, lo, hi);
  if (!isBanded(dir, a.B, a.L) || !(m.outer && m.outer > 0)) return { positions: evenly(lo, hi, m.spacing), inBand: 0 };
  const width = Math.min(a.B, a.L), centre = dir === 'x' ? -a.ey : -a.ex;
  const b0 = Math.max(lo, centre - width / 2), b1 = Math.min(hi, centre + width / 2);
  const band = evenly(b0, b1, m.spacing), pitch = barPitch(m.dia);
  const below = b0 - lo > 1e-6 ? pitched(lo, b0, m.outer, pitch).slice(0, -1) : [];
  const above = hi - b1 > 1e-6 ? pitched(b1, hi, m.outer, pitch).slice(1) : [];
  return { positions: [...below, ...band, ...above], inBand: band.length, band: { lo: b0, hi: b1 } };
}

/** Bars at least this far apart, centre to centre, m: the bar and the clear gap §25.2.1 asks. */
export const barPitch = (dia: number): number => dia / 1000 + Math.max(0.025, dia / 1000);

/** A cap's mesh with its bands: `count` bars evenly across each band, the mesh's bars kept a pitch clear of them. */
function pileBandSpan(m: FootingMesh, b: NonNullable<FootingMesh['bands']>, lo: number, hi: number): MeshSpan {
  const db = m.dia / 1000, pitch = barPitch(m.dia);
  const spans = b.at.map((c) => ({ lo: Math.max(lo, c - b.width / 2 + db / 2), hi: Math.min(hi, c + b.width / 2 - db / 2) }));
  const inside = spans.flatMap((s) => (b.count === 1 ? [(s.lo + s.hi) / 2] : Array.from({ length: b.count }, (_, i) => s.lo + ((s.hi - s.lo) * i) / (b.count - 1))));
  const outside = evenly(lo, hi, m.spacing).filter((p) => spans.every((s) => p < s.lo - pitch + 1e-9 || p > s.hi + pitch - 1e-9));
  return { positions: [...outside, ...inside].sort((p, q) => p - q), inBand: inside.length };
}

/** Bars in a layer and their area, cm², with the band's. */
export function meshArea(dir: 'x' | 'y', a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'>, m: FootingMesh, cover: number): { count: number; area: number; band: number } {
  const s = meshSpan(dir, a, m, cover), one = m.dia > 0 ? barArea(m.dia) : 0;
  return { count: s.positions.length, area: s.positions.length * one, band: s.inBand * one };
}


export const meshText = (m: FootingMesh): string => (m.dia > 0
  ? `Ø${m.dia} c/${centimetres(m.spacing)}${m.outer ? ` (${centimetres(m.outer)})` : ''}${m.bands?.count ? ` + ${m.bands.at.length}×${m.bands.count}Ø${m.dia}` : ''}`
  : '—');

/**
 * The bars a direction needs, cm² over the footing's width: the lightest of the diameters
 * offered, the preferred one first, no closer than 10 cm (7,5 cm when none fits) and no farther
 * than `sMax`; a short direction split into its band and the rest (§13.3.3.3).
 */
export function proposeLayer(dir: 'x' | 'y', a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'>, asReq: number, sMax: number, diameters: readonly number[], cover: number, even = false): FootingMesh {
  const across = dir === 'x' ? a.L : a.B;
  const banded = !even && isBanded(dir, a.B, a.L);
  const share = banded ? bandShare(a.B, a.L) : 1, width = Math.min(a.B, a.L);
  const fits = (m: FootingMesh) => {
    const p = meshArea(dir, a, m, cover);
    return p.area >= asReq - 1e-9 && (!banded || p.band >= share * asReq - 1e-9);
  };
  const mm = (v: number) => Math.round(roundDown(v) * 1000) / 1000;
  const shape = (dia: number): FootingMesh => {
    const one = barArea(dia);
    if (!banded) return { dia, spacing: mm(Math.min(sMax, (one * across) / Math.max(asReq, 1e-9))) };
    return {
      dia,
      spacing: mm(Math.min(sMax, (one * width) / Math.max(share * asReq, 1e-9))),
      outer: mm(Math.min(sMax, (one * Math.max(across - width, 1e-9)) / Math.max((1 - share) * asReq, 1e-9))),
    };
  };
  const tighten = (m: FootingMesh): FootingMesh => {
    let x = m;
    for (let k = 0; k < 20 && !fits(x) && x.spacing > 0.05 + 1e-9; k++) x = { ...x, spacing: mm(x.spacing - 0.025), ...(x.outer ? { outer: mm(Math.max(0.05, x.outer - 0.025)) } : {}) };
    return x;
  };
  for (const floor of [0.1, 0.075]) for (const dia of diameters) {
    const m = tighten(shape(dia));
    if (m.spacing >= floor - 1e-9 && fits(m)) return m;
  }
  return tighten(shape(diameters[diameters.length - 1] ?? 16));
}

/**
 * The anchorage of a layer past the face where its moment is largest (§13.2.8.3): straight when
 * the code's ld fits between the face and the bar's end, else with a standard hook when its ldh
 * does and its bend and leg stay under the top cover. Bars under a code with no anchorage rules do not anchor.
 */
export function layerAnchorage(an: FootingAnchorage | undefined, mat: Materials, m: FootingMesh, h: number, cover: number, cantilever: number): LayerAnchorage {
  const available = Math.max(0, cantilever - cover);
  if (!(m.dia > 0)) return { ld: 0, available, hooked: false, ok: true };
  if (!an) return { ld: 0, available, hooked: false, ok: false };
  const ld = an.ld(mat, m.dia, h, { cover, spacing: m.spacing });
  if (ld <= available + 1e-9) return { ld, available, hooked: false, ok: true };
  const ldh = an.ldh(mat, m.dia, { pitch: Math.min(m.spacing, m.outer ?? Infinity), side: cover });
  const tall = hookOver(an, m.dia, h, cover);
  return { ld: ldh, available, hooked: true, ok: ldh <= available + 1e-9 && !tall, ...(tall ? { tall } : {}) };
}

/** A bottom bar's standard hook, its bend and leg, stays under the top cover of a footing `h` deep. */
export const hookFits = (an: FootingAnchorage, dia: number, h: number, cover: number): boolean => cover + dia / 2000 + an.hookRise(dia) <= h - cover + 1e-9;

/** A hook that does not fit: its height, m, and the `room` between the covers. */
export const hookOver = (an: FootingAnchorage, dia: number, h: number, cover: number): TallHook | undefined => (hookFits(an, dia, h, cover) ? undefined : { height: dia / 2000 + an.hookRise(dia), room: Math.max(0, h - 2 * cover) });

/** An anchorage as a check prints it: `name` against the room along the bar and, where the hook does not fit the thickness, its height against the room between the covers. */
export function anchorageText(k: Pick<LayerAnchorage, 'ld' | 'available' | 'tall'>, name: string, fmt: Fmt): { demand: string; capacity: string } {
  const cm = (v: number) => (Number.isFinite(v) ? `${fmt(v * 100, 1)} cm` : '—');
  return k.tall
    ? { demand: `${name} ${cm(k.ld)} · 12db + r ${cm(k.tall.height)}`, capacity: `${cm(k.available)} · h − 2c ${cm(k.tall.room)}` }
    : { demand: `${name} ${cm(k.ld)}`, capacity: cm(k.available) };
}
