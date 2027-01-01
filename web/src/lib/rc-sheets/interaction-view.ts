import {
  axialCurve, columnCapacity, columnShape, momentContour, pierCapacity, pierShape, wallCapacity, wallShape, wallStripCapacity, worstState,
  type Capacity, type MomentPoint, type PmPoint, type SectionShape,
} from './interaction';
import { finished, surfaceSteps, type Surface } from './interaction-surface';
import type { SectionState } from './section-state';
import type { ColumnRow } from './column-row';
import type { ForceState, SheetCode } from './types';
import type { WallRow } from './wall-row';

export interface Pt { x: number; y: number }
export interface PlotPoint extends Pt { /** Its row in the combination table. */ at: number; ok: boolean }
export interface Plot { key: 'mx' | 'my' | 'm' | 'ring' | 'out'; x: string; y: string; line: Pt[]; points: PlotPoint[] }

export interface CombinationState { combo: string; state?: ForceState }

/** What a row's diagram is drawn from: its combinations and a way to its section, prepared anew on each reading and freed after it. */
export interface InteractionSource {
  kind: 'column' | 'wall' | 'pier';
  combos: CombinationState[];
  open: () => Capacity | null;
  shape?: () => SectionShape;
  /** Of a wall, a metre of it bent out of its plane. */
  strip?: { combos: CombinationState[]; open: () => Capacity | null };
}

function stripOf(row: WallRow, code: SheetCode): Pick<InteractionSource, 'strip'> {
  const combos = row.combos.rows.map((r) => ({ combo: r.combo, ...(r.strip ? { state: r.strip } : {}) }));
  return combos.some((c) => c.state) ? { strip: { combos, open: () => wallStripCapacity(row, code) } } : {};
}

export function interactionOf(row: ColumnRow | WallRow, code: SheetCode): InteractionSource | null {
  const combos = row.combos.rows.map((r) => ({ combo: r.combo, ...(r.state ? { state: r.state } : {}) }));
  if (row.pier || !row.mat || worstState(combos.map((c) => c.state)) < 0) return null;
  return row.family === 'column'
    ? { kind: 'column', combos, open: () => columnCapacity(row, code), shape: () => columnShape(row) }
    : { kind: 'wall', combos, open: () => wallCapacity(row, code), shape: () => wallShape(row), ...stripOf(row, code) };
}

export function pierInteraction(walls: readonly WallRow[]): InteractionSource | null {
  const f = walls.find((w) => w.pier?.flexure)?.pier?.flexure;
  if (!f || !f.states.length) return null;
  return { kind: 'pier', combos: f.states.map(({ combo, ...state }) => ({ combo, state })), open: () => pierCapacity(f.section), shape: () => pierShape(f.section) };
}

export interface Picked { at: number; combo: string }
/** The combination to show: the one picked, wherever a new design left it, or the one that uses the section most. */
export function chosenAt(s: Pick<InteractionSource, 'combos'>, picked: Picked | null): number {
  const is = (c?: CombinationState) => !!picked && c?.combo === picked.combo && !!c.state;
  const at = picked && is(s.combos[picked.at]) ? picked.at : s.combos.findIndex(is);
  return at >= 0 ? at : worstState(s.combos.map((c) => c.state));
}

function reading<T>(s: Pick<InteractionSource, 'open'>, f: (c: Capacity) => T): T | null {
  const c = s.open();
  if (!c) return null;
  try { return f(c); } finally { c.free?.(); }
}

const toPt = (p: PmPoint): Pt => ({ x: p.m, y: p.n });
const ringPt = (p: MomentPoint): Pt => ({ x: p.mx, y: p.my });
const holds = (s: ForceState) => s.ratio <= 1 + 1e-6;
const pointsOf = (s: Pick<InteractionSource, 'combos'>, f: (x: ForceState) => Pt): PlotPoint[] => s.combos.flatMap((c, at) => (c.state ? [{ ...f(c.state), at, ok: holds(c.state) }] : []));

/** The axial–moment curves that do not change with the combination chosen. */
export function axialPlots(s: InteractionSource): Plot[] {
  if (s.kind === 'pier') return [];
  return reading(s, (c): Plot[] => (s.kind === 'wall'
    ? [{ key: 'm', x: 'M', y: 'N', line: axialCurve(c, 0, 1).map(toPt), points: pointsOf(s, (q) => ({ x: Math.abs(q.my), y: q.n })) }]
    : [
      { key: 'mx', x: 'Mx', y: 'N', line: axialCurve(c, 1, 0).map(toPt), points: pointsOf(s, (q) => ({ x: Math.abs(q.mx), y: q.n })) },
      { key: 'my', x: 'My', y: 'N', line: axialCurve(c, 0, 1).map(toPt), points: pointsOf(s, (q) => ({ x: Math.abs(q.my), y: q.n })) },
    ])) ?? [];
}

/** The curve of a metre of wall bent out of its plane, per metre. */
export function stripPlot(s: InteractionSource): Plot | null {
  const strip = s.strip;
  return strip ? reading(strip, (c): Plot => ({ key: 'out', x: 'M', y: 'N', line: axialCurve(c, 1, 0).map(toPt), points: pointsOf(strip, (q) => ({ x: Math.abs(q.mx), y: q.n })) })) : null;
}

/** The surface every combination is read against; a wall alone bends in one plane and has none. */
export function* surfaceStepsOf(s: InteractionSource): Generator<undefined, Surface | null, void> {
  const c = s.kind === 'wall' ? null : s.open();
  if (!c) return null;
  try { return yield* surfaceSteps(c); } finally { c.free?.(); }
}
export const surfaceOf = (s: InteractionSource): Surface | null => finished(surfaceStepsOf(s));

/** The section at its strength under the axial force and in the direction of a combination. */
export function stateAt(s: InteractionSource, at: number): SectionState | null {
  const q = s.combos[at]?.state;
  return q && Math.hypot(q.mx, q.my) > 1e-6 ? reading(s, (c) => c.state?.(q.n, q.mx, q.my) ?? null) : null;
}

export interface CompressedSide { side: 'left' | 'right' | 'bottom' | 'top'; at: number; state: SectionState }

/** Each side of a section compressed in turn, under the combination that puts the neutral axis deepest on it. */
export function compressedSides(s: InteractionSource): CompressedSide[] {
  const turns = s.kind === 'wall'
    ? [{ side: 'left', mx: 0, my: 1 }] as const
    : [{ side: 'left', mx: 0, my: 1 }, { side: 'right', mx: 0, my: -1 }, { side: 'top', mx: 1, my: 0 }, { side: 'bottom', mx: -1, my: 0 }] as const;
  return reading(s, (c) => turns.flatMap(({ side, mx, my }): CompressedSide[] => {
    let worst: CompressedSide | null = null;
    s.combos.forEach(({ state: q }, at) => {
      if (!q || (s.kind !== 'wall' && q.mx * mx + q.my * my <= 1e-6)) return;
      const state = c.state?.(q.n, mx, my);
      if (state && (!worst || state.c > worst.state.c)) worst = { side, at, state };
    });
    return worst ? [worst] : [];
  })) ?? [];
}

/** What is drawn at the chosen combination: the moments the section carries at its axial force and, of a pier, the curve in its own direction. */
export function chosenPlots(s: InteractionSource, at: number): Plot[] {
  const q = s.combos[at]?.state;
  if (!q || s.kind === 'wall') return [];
  return reading(s, (c): Plot[] => {
    const fold = (m: number) => (c.signed ? m : Math.abs(m));
    const ring: Plot = { key: 'ring', x: 'Mx', y: 'My', line: momentContour(c, q.n).map(ringPt), points: pointsOf(s, (p) => ({ x: fold(p.mx), y: fold(p.my) })) };
    const m = Math.hypot(q.mx, q.my);
    if (s.kind !== 'pier' || m < 1e-6) return [ring];
    return [{ key: 'm', x: 'M', y: 'N', line: axialCurve(c, q.mx, q.my).map(toPt), points: [{ x: m, y: q.n, at, ok: holds(q) }] }, ring];
  }) ?? [];
}

/** Round values between two ends, at most about `count` steps apart, zero always among them. */
export function roundTicks(min: number, max: number, count = 5): number[] {
  const lo = Math.min(0, min), hi = Math.max(0, max);
  if (!(hi - lo > 0) || !Number.isFinite(hi - lo)) return [0];
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw - 1e-12 * mag)!;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++) out.push(k === 0 ? 0 : k * step);
  return out;
}

/** The decimals that tell the ticks apart. */
export function tickDecimals(ticks: readonly number[]): number {
  for (let d = 0; d < 6; d++) if (ticks.every((v) => Math.abs(v - Number(v.toFixed(d))) <= 1e-9 * Math.max(1, Math.abs(v)))) return d;
  return 6;
}

export function extent(p: Plot): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const q of [p.line, p.points].flat()) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const px = (x1 - x0 || 1) * 0.06, py = (y1 - y0 || 1) * 0.06;
  return { x0: x0 < 0 ? x0 - px : 0, x1: x1 + px, y0: y0 < 0 ? y0 - py : 0, y1: y1 + py };
}
