/**
 * EN 1993-1-1 6.3.4, the general method, for a tee or an angle bent over an unbraced length: the
 * code gives no Mcr for them, and 6.3.4 takes αcr,op from a numerical analysis of the member. Here
 * it is the member buckling eigenproblem (`postprocess::member_buckling`) under the combination's
 * own N(x), My(x) and Mz(x), with the member's flange holds, the loads at the fibre where they
 * destabilise it, in-plane buckling held out (6.3.4(2)) and the least favourable orientation of a
 * section whose drawing does not say which way it faces.
 *
 * αult,k is the elastic cross-section resistance (6.2.1(7), the class 3 reading these sections
 * take), with the in-plane flexural buckling of a compressed member in it; χop is the lower of χ
 * and χLT at λ̄op (6.3.4(4)a), curve d for χLT of "other cross-sections" (Table 6.4), which is the
 * lower; γM1 = 1,0.
 */
import { openMemberBuckling } from '../../wasm-solver';
import { MOMENT_NOISE_FLOOR } from '../design-axes';
import type { OpenProps } from './ec3-open-shapes';
import type { MemberContext, StationTuple } from './types';

const KPA = 1e3;
const ALPHA_D = 0.76;
const EPS = 1e-6;

export interface GeneralMethod {
  /** αcr,op; null when the member does not buckle under these forces. */
  alphaCr: number | null;
  /** χop at λ̄op of the combination's governing section, 1 when nothing buckles. */
  chi: number;
  alphaUlt: number;
  lambda: number;
  /** χ of in-plane flexural buckling the compressed sections were read with. */
  chiIn: number;
  /** Whether any section of the combination is compressed, so that χ in plane enters αult,k. */
  compressed: boolean;
  elements: number;
  /** The holds the analysis read on each flange: positions, or held stretches as [from, to], m. */
  holds: { top: Array<number | [number, number]>; bottom: Array<number | [number, number]> };
  /** Where each element analysed lies along the member, m. */
  place: ReadonlyMap<number, { from: number; to: number }>;
  orientation: 'drawn' | 'mirrored';
  /** The buckled shape along the member analysed: lateral displacement along local y and twist, each scaled to 1. */
  mode: { length: number; points: Array<{ x: number; u: number; phi: number }> };
}

type Hold = { x: number; to?: number; at: 'top' | 'bottom' | 'shearCentre'; dir: 'y' | 'z' | 'both' | 'none'; twist?: boolean };

function chiD(lambda: number): number {
  if (lambda <= 0.2) return 1;
  const phi = 0.5 * (1 + ALPHA_D * (lambda - 0.2) + lambda * lambda);
  return Math.min(1, 1 / (phi + Math.sqrt(phi * phi - lambda * lambda)));
}

/** One element of the member read: where it lies along the run, and its context. */
type Piece = { offset: number; length: number; reversed: boolean; ctx: MemberContext; chain: number };

type Frame = { localYx?: number; localYy?: number; localYz?: number; rollAngle?: number };
const frameOf = (c: MemberContext) => { const e = c.element as Frame; return `${e.localYx ?? ''}|${e.localYy ?? ''}|${e.localYz ?? ''}|${e.rollAngle ?? 0}`; };
const defaultFrame = (c: MemberContext) => frameOf(c) === '|||0';

/**
 * The elements 6.3.4 reads as one member: the run, when every element of it has this one's section,
 * grade and local frame (a reversed element only with the default frame, whose y alone flips); else
 * the element alone.
 */
function piecesOf(ctx: MemberContext): Piece[] | null {
  const own = (c: MemberContext) => Math.max(0, ...(c.tuples ?? c.demands).filter((d) => d.stationT > 0).map((d) => d.stationX / d.stationT));
  const run = ctx.run;
  if (run) {
    const pieces = run.ids.map((id, i) => {
      const c = id === ctx.elementId ? ctx : run.member(id);
      return c && c.element.sectionId === ctx.element.sectionId && c.element.materialId === ctx.element.materialId && frameOf(c) === frameOf(ctx)
        ? { offset: run.offsets[i]!, length: run.lengths[i]!, reversed: run.reversed[i]!, ctx: c, chain: run.chains[i]![0]! } : null;
    });
    const usable = pieces.every((x) => x !== null) && (pieces.every((x) => !x!.reversed) || defaultFrame(ctx));
    if (usable) return pieces as Piece[];
  }
  const L = own(ctx);
  return L > 0 ? [{ offset: 0, length: L, reversed: false, ctx, chain: ctx.elementId }] : null;
}

/** The holds of one flange along the pieces, in their own x, or null when one cannot be placed. */
function flangeHolds(pieces: Piece[], at: 'top' | 'bottom'): Hold[] | null {
  const total = pieces.reduce((t, q) => t + q.length, 0);
  const f = pieces.map((q) => q.ctx.flanges?.[at]);
  if (f.every((x) => !x || x.source === 'deduced')) {
    const xs = [0, total];
    pieces.forEach((q, i) => { if (i > 0 && q.chain !== pieces[i - 1]!.chain) xs.push(q.offset); });
    for (let i = 0; i < pieces.length; i++) {
      let j = i;
      while (j + 1 < pieces.length && pieces[j + 1]!.chain === pieces[i]!.chain) j++;
      const span = pieces[j]!.offset + pieces[j]!.length - pieces[i]!.offset;
      if ((f[i]?.Lb ?? span) > span * (1 + EPS)) return null;
      i = j;
    }
    return xs.map((x) => ({ x, at, dir: 'y' }));
  }
  const segs = pieces.flatMap((q, i) => (f[i]?.segments ?? []).map((sg) => {
    const [a, b] = q.reversed ? [1 - sg.to, 1 - sg.from] : [sg.from, sg.to];
    return { a: q.offset + a * q.length, b: q.offset + b * q.length, Lb: sg.Lb, window: !!sg.window };
  })).sort((u, v) => u.a - v.a);
  if (!segs.length) return null;
  const out: Hold[] = [];
  for (const sg of segs) if (sg.Lb === 0) out.push({ x: sg.a, to: sg.b, at, dir: 'y' });
  // A stretch spanning several elements comes as one clipped segment per element, each with the whole stretch's Lb.
  const stretches: Array<{ a: number; b: number; Lb: number }> = [];
  for (const sg of segs.filter((x) => x.Lb > 0)) {
    const cur = stretches.at(-1);
    if (cur && Math.abs(sg.a - cur.b) < 1e-6 && Math.abs(sg.Lb - cur.Lb) < 1e-6 && cur.b - cur.a < cur.Lb - 1e-6) cur.b = sg.b;
    else stretches.push({ a: sg.a, b: sg.b, Lb: sg.Lb });
  }
  for (const x of [...new Set(stretches.flatMap((st) => [st.a, st.b]).map((x) => Math.round(x * 1e6) / 1e6))]) out.push({ x, at, dir: 'y' });
  return out;
}

/** The section's elastic utilization at one station: 6.2.1(7) with in-plane buckling of a compressed member. */
export function utilization(ctx: MemberContext, p: OpenProps, chiIn: number, f: Pick<StationTuple['forces'], 'n' | 'my' | 'mz'>): number {
  const fy = ctx.material.fy! * 1e3;
  const n = Math.abs(f.n) / ((f.n < 0 ? chiIn : 1) * p.A * fy);
  return n + Math.abs(f.my) / (p.Wely * fy) + Math.abs(f.mz) / (p.Welz * fy);
}

/** Whether 6.3.4 is the stability check of this demand: a tee or an angle bent over an unbraced length. */
export function bentUnbraced(lb: number, f: StationTuple['forces']): boolean {
  return lb > 0 && (Math.abs(f.my) > MOMENT_NOISE_FLOOR || Math.abs(f.mz) > MOMENT_NOISE_FLOOR);
}

const cache = new WeakMap<object, Map<string, GeneralMethod | null>>();

/**
 * 6.3.4 for one combination of a tee or an angle, read over its run of elements; null when the
 * analysis refuses it or a flange's holds cannot be placed (a stated unbraced length that is no
 * stretch of the run, or a run of other sections the analysis does not model).
 */
export function generalMethod(ctx: MemberContext, p: OpenProps, chiIn: { y: number; z: number }, comboId: number): GeneralMethod | null {
  const pieces = piecesOf(ctx);
  if (!pieces) return null;
  const owner: object = ctx.run?.member ?? ctx;
  let per = cache.get(owner);
  if (!per) { per = new Map(); cache.set(owner, per); }
  const sec = ctx.section as { name?: string; a?: number; iz?: number };
  const key = [pieces.map((q) => q.ctx.elementId).join(','), sec.name ?? '', sec.a, sec.iz, p.J, ctx.material.fy, ctx.material.e, chiIn.y, chiIn.z, comboId].join('|');
  if (per.has(key)) return per.get(key)!;
  const got = compute(ctx, p, chiIn, comboId, pieces);
  per.set(key, got);
  return got;
}

function compute(ctx: MemberContext, p: OpenProps, chiIns: { y: number; z: number }, comboId: number, pieces: Piece[]): GeneralMethod | null {
  const L = pieces.reduce((t, q) => t + q.length, 0);
  const at = pieces.flatMap((q) => (q.ctx.tuples ?? q.ctx.demands).filter((d) => d.comboId === comboId).map((d) => ({
    x: q.offset + (q.reversed ? 1 - d.stationT : d.stationT) * q.length,
    forces: { n: d.forces.n, my: d.forces.my, mz: q.reversed ? -d.forces.mz : d.forces.mz },
  })));
  if (!at.length || !(L > 0)) return null;
  const sec = ctx.section as { h?: number; b?: number; tw?: number; tf?: number; t?: number; iy?: number; iz: number };
  const outline = p.shape === 'T'
    ? { kind: 'T', h: sec.h, b: sec.b, tw: sec.tw, tf: sec.tf }
    : p.shape === 'L' ? { kind: 'L', h: sec.h, b: sec.b, t: sec.t ?? sec.tw ?? sec.tf } : null;
  if (!outline) return null;
  const top = flangeHolds(pieces, 'top'), bottom = flangeHolds(pieces, 'bottom');
  if (!top || !bottom) return null;
  const strong = Math.max(...at.map((d) => Math.abs(d.forces.my) / p.Wely)) >= Math.max(...at.map((d) => Math.abs(d.forces.mz) / p.Welz));
  const chiIn = strong ? chiIns.y : chiIns.z;
  const restraints: Hold[] = [
    { x: 0, at: 'shearCentre', dir: 'both' }, { x: L, at: 'shearCentre', dir: 'both' },
    { x: 0, to: L, at: 'shearCentre', dir: strong ? 'z' : 'y' },
    ...top, ...bottom,
  ];
  const E = ctx.material.e * KPA;
  let r;
  try {
    r = openMemberBuckling({
      length: L, e: E, g: E / 2.6, outline, a: p.A, iy: sec.iy ?? p.Iy, iz: sec.iz, it: p.J,
      stations: at.map((d) => ({ x: d.x, ...d.forces })),
      restraints: restraints.map((h) => ({ ...h, twist: h.twist ?? false })),
    });
  } catch {
    return null;
  }
  const alphaUlt = 1 / Math.max(...at.map((d) => utilization(ctx, p, chiIn, d.forces)));
  const lambda = r.factor === null ? 0 : Math.sqrt(alphaUlt / r.factor);
  const list = (hs: Hold[]): Array<number | [number, number]> => {
    const seen = new Set<string>();
    return hs.map((h): number | [number, number] => (h.to !== undefined ? [h.x, h.to] : h.x)).filter((h) => { const k = String(h); if (seen.has(k)) return false; seen.add(k); return true; });
  };
  const holds = { top: list(top), bottom: list(bottom) };
  const place = new Map(pieces.map((q) => [q.ctx.elementId, { from: q.offset, to: q.offset + q.length }]));
  const top1 = (k: 'uy' | 'phi') => Math.max(...r.mode.map((q) => Math.abs(q[k]))) || 1;
  const [su, sp] = [top1('uy'), top1('phi')];
  return {
    alphaCr: r.factor, chi: chiD(lambda), alphaUlt, lambda, chiIn, compressed: at.some((d) => d.forces.n < 0), elements: r.elements, holds, place,
    orientation: r.mirrorY || r.mirrorZ ? 'mirrored' : 'drawn',
    mode: { length: L, points: r.mode.map((q) => ({ x: q.x, u: q.uy / su, phi: q.phi / sp })) },
  };
}
