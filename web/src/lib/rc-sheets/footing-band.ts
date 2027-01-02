import { stripField } from '../engine/foundation/pressure-field';
import { keptByPosition } from './cage-reading';
import type { Placed } from './footing-group';
import { clearOf, sections } from './footing-mechanics';
import type { FootingAdopted } from './footing-types';

type Axis = 'x' | 'y';
const SLICES = 96;

/**
 * A band along `dir` as a rigid strip (GA §13–§14, §13.3.4): its own columns' loads and moments
 * on a linear pressure of their resultant, contact lost where it would pull, so the strip is in
 * equilibrium by itself (GA §7.3); the moment both signs and the shear at d from each column's faces.
 * A band whose own load leaves it is held by its weight `w`, kPa, and past that by the bands beside
 * it, leaning with the base (`stripField`).
 */
export function bandReading(a: Pick<FootingAdopted, 'B' | 'L'>, dir: Axis, lo: number, hi: number, cols: readonly LoadedColumn[], d: number, w = 0, lean: number | null = null): StripReading {
  const { shear, ...moments } = bandStrip(a, dir, lo, hi, cols, w, lean);
  return { ...moments, vu: shear(d) };
}

type LoadedColumn = Placed & { N: number; w: number };
interface StripReading { mBottom: number; mTop: number; vu: number; qMax: number }
type BandStrip = Omit<StripReading, 'vu'> & { shear(d: number): number };

/** A band's strip, whatever bars it holds: only where its shear is read depends on their depth. */
function bandStrip(a: Pick<FootingAdopted, 'B' | 'L'>, dir: Axis, lo: number, hi: number, cols: readonly LoadedColumn[], w: number, lean: number | null): BandStrip {
  const S = dir === 'x' ? a.B : a.L, width = hi - lo, du = S / SLICES;
  const unloaded = (qMax: number): BandStrip => ({ mBottom: 0, mTop: 0, qMax, shear: () => 0 });
  const P = cols.reduce((s, c) => s + c.N, 0);
  if (!(width > 1e-9)) return unloaded(0);
  const M = cols.reduce((s, c) => s + c.N * (dir === 'x' ? c.x : c.y) + c.w, 0);
  if (!(Math.abs(P) + Math.abs(M) > 1e-9)) return unloaded(0);
  const strip = stripField(S, width, P, M, w * S * width, lean);
  if (strip.overturns) return unloaded(Infinity);
  const us = Array.from({ length: SLICES }, (_, i) => -S / 2 + (i + 0.5) * du);
  const soil = us.map((u) => strip.between?.('x', u - du / 2, u + du / 2) ?? strip.at(u, 0) * du * width);
  const spans = cols.map((c) => { const s = dir === 'x' ? c.x : c.y, half = (dir === 'x' ? c.b : c.h) / 2; return [s - half, s + half] as const; });
  const at = keptByPosition((s: number) => {
    let M = 0, V = 0;
    for (const [i, u] of us.entries()) {
      const x0 = u - du / 2, x1 = Math.min(u + du / 2, s);
      if (x1 <= x0) break;
      const F = soil[i]! * (x1 - x0) / du;
      V += F; M += F * (s - (x0 + x1) / 2);
    }
    for (const [j, c] of cols.entries()) {
      const [c0, c1] = spans[j]!, ax = dir === 'x' ? c.x : c.y;
      const share = c1 - c0 > 1e-9 ? Math.min(1, Math.max(0, (s - c0) / (c1 - c0))) : s >= c0 ? 1 : 0;
      if (share > 0) { const hi2 = Math.min(s, c1); M -= c.N * share * (s - (c0 + hi2) / 2); V -= c.N * share; }
      if (s > ax) M += c.w;
    }
    return { M, V };
  });
  const closure = at(S / 2 + 1e-9).M;
  const samples = Array.from({ length: SLICES + 1 }, (_, i) => -S / 2 + (i * S) / SLICES), breaks = cols.flatMap((c, j) => [...spans[j]!, dir === 'x' ? c.x : c.y]);
  const xs = [...sections(samples, breaks, (s) => at(s).V), ...sections(samples, breaks, (s) => at(s).V - closure / S)];
  let mBottom = 0, mTop = 0;
  for (const s of xs) {
    const m = at(s).M;
    for (const v of [m, m - closure * (s + S / 2) / S]) { if (v > mBottom) mBottom = v; if (-v > mTop) mTop = -v; }
  }
  const shear = (d: number) => {
    let vu = 0;
    for (const s of [...spans.flatMap(([c0, c1]) => [c0 - d, c1 + d]), ...(strip.net ? samples.filter(clearOf(spans, d)) : [])]) if (Math.abs(s) < S / 2 - 1e-6) vu = Math.max(vu, Math.abs(at(s).V));
    return vu;
  };
  return { mBottom, mTop, qMax: strip.qMax, shear };
}

export type ReadBand = typeof bandReading;

/** `bandReading` for one size of a base while its bars are tried: each strip is solved once and its shear read at each depth. */
export function bandsKept(): ReadBand {
  const strips = new Map<string, BandStrip>();
  return (a, dir, lo, hi, cols, d, w = 0, lean = null) => {
    const key = [dir, a.B, a.L, lo, hi, w, lean, ...cols.flatMap((c) => [c.x, c.y, c.b, c.h, c.N, c.w])].join();
    let strip = strips.get(key);
    if (!strip) { strip = bandStrip(a, dir, lo, hi, cols, w, lean); strips.set(key, strip); }
    return { mBottom: strip.mBottom, mTop: strip.mTop, vu: strip.shear(d), qMax: strip.qMax };
  };
}
