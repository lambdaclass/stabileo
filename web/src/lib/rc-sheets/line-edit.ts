/** Editing a beam line on its drawing: which adopted group a bar belongs to, and the bar ends that can be moved along it. */
import { LEAST_REACH, type LineAdopted, type LineBar, type LineLayout } from './beam-line';
import { lineSupports } from './line-geometry';
import type { BarGroup } from './types';

export const CUT_STEP = 0.05;

export type LineTarget =
  | { kind: 'continuous'; face: 'top' | 'bottom' }
  | { kind: 'support' | 'span' | 'bent'; at: number[] }
  | { kind: 'stirrups'; span: number };

export interface CutHandle { id: string; mark: string; face: 'top' | 'bottom'; kind: 'support' | 'span'; at: number; side: 0 | 1; x: number; lo: number; hi: number }

export function targetOf(bar: Pick<LineBar, 'kind' | 'face' | 'at'>): LineTarget {
  return bar.kind === 'continuous' ? { kind: 'continuous', face: bar.face } : { kind: bar.kind, at: bar.at ?? [] };
}

export function isTargeted(bar: Pick<LineBar, 'kind' | 'face' | 'at'>, target: LineTarget | null): boolean {
  if (!target || target.kind === 'stirrups' || target.kind !== bar.kind) return false;
  return target.kind === 'continuous' ? target.face === bar.face : !!bar.at?.some((k) => target.at.includes(k));
}

const listOf = (a: LineAdopted, kind: 'support' | 'span' | 'bent'): BarGroup[] => (kind === 'support' ? a.supportTop : kind === 'span' ? a.spanBottom : a.bent ?? []);

/** The bars a target stands for: of several supports under one bar, the first's. */
export function groupOfTarget(a: LineAdopted, target: LineTarget): BarGroup | null {
  if (target.kind === 'stirrups') return null;
  return target.kind === 'continuous' ? a[target.face] : listOf(a, target.kind)[target.at[0] ?? -1] ?? null;
}

const copy = (a: LineAdopted): LineAdopted => JSON.parse(JSON.stringify(a)) as LineAdopted;

export function withBars(a: LineAdopted, target: LineTarget, patch: Partial<BarGroup>): LineAdopted {
  const next = copy(a);
  if (target.kind === 'stirrups') return next;
  const groups = target.kind === 'continuous' ? [next[target.face]] : target.at.map((k) => listOf(next, target.kind)[k]);
  for (const g of groups) if (g) Object.assign(g, patch);
  return next;
}

export function withStirrups(a: LineAdopted, span: number, patch: { dia?: number; spacing?: number }): LineAdopted {
  const next = copy(a), st = next.stirrups?.[span];
  if (st) Object.assign(st, patch);
  return next;
}

/** Each end of the extra bars that is not anchored at an end of the line. */
export function cutHandles(line: Pick<LineLayout, 'bars' | 'spans'>): CutHandle[] {
  const supports = lineSupports(line), out = new Map<string, CutHandle>();
  for (const b of line.bars) {
    if (!b.at?.length || (b.kind !== 'support' && b.kind !== 'span')) continue;
    for (const side of [0, 1] as const) {
      const at = side === 0 ? b.at[0]! : b.at.at(-1)!, id = `${b.kind}:${at}:${side}`;
      const span = line.spans[b.kind === 'span' ? at : side === 0 ? at - 1 : at];
      if (!span || out.has(id)) continue;
      const x = side === 0 ? b.from : b.to;
      const [lo, hi] = b.kind === 'support' ? (side === 0 ? [span.x0, Math.max(span.x0, supports[at]! - LEAST_REACH)] : [Math.min(span.x1, supports[at]! + LEAST_REACH), span.x1]) : side === 0 ? [span.x0, Math.min(b.to - CUT_STEP, b.peak ?? Infinity)] : [Math.max(b.from + CUT_STEP, b.peak ?? -Infinity), span.x1];
      out.set(id, { id, mark: b.mark, face: b.face, kind: b.kind, at, side, x, lo, hi });
    }
  }
  return [...out.values()];
}

/** The nearest step within the reach of a bar end, from the axis it is set out from. */
export function snapCut(line: Pick<LineLayout, 'spans'>, h: CutHandle, x: number): number {
  const axis = h.kind === 'support' ? lineSupports(line)[h.at]! : line.spans[h.at]!.x0;
  const snapped = axis + Math.round((x - axis) / CUT_STEP) * CUT_STEP;
  return Math.min(h.hi, Math.max(h.lo, snapped));
}

export function withCut(line: Pick<LineLayout, 'adopted' | 'spans'>, h: CutHandle, x: number): LineAdopted {
  const next = copy(line.adopted), cuts = (next.cuts ??= {});
  const round = (v: number) => Math.round(Math.max(0, v) * 1e4) / 1e4;
  if (h.kind === 'support') {
    const d = round(Math.abs(x - lineSupports(line)[h.at]!));
    const list = Array.from({ length: line.spans.length + 1 }, (_, j) => cuts.top?.[j] ?? null);
    list[h.at] = { ...list[h.at], ...(h.side === 0 ? { before: d } : { after: d }) };
    cuts.top = list;
  } else {
    const d = round(x - line.spans[h.at]!.x0);
    const list = Array.from({ length: line.spans.length }, (_, k) => cuts.bottom?.[k] ?? null);
    list[h.at] = { ...list[h.at], ...(h.side === 0 ? { from: d } : { to: d }) };
    cuts.bottom = list;
  }
  return next;
}

const cutList = (kind: LineTarget['kind']): 'top' | 'bottom' | null => (kind === 'support' ? 'top' : kind === 'span' ? 'bottom' : null);

export function hasOwnCuts(a: LineAdopted, target: LineTarget): boolean {
  const list = cutList(target.kind);
  return !!list && 'at' in target && target.at.some((k) => !!a.cuts?.[list]?.[k]);
}

/** The target's ends back where the code puts them. */
export function withoutCuts(a: LineAdopted, target: LineTarget): LineAdopted {
  const next = copy(a), list = cutList(target.kind);
  if (!list || !('at' in target) || !next.cuts?.[list]) return next;
  const left: Array<object | null> = next.cuts[list]!.map((c, k) => (target.at.includes(k) ? null : c));
  if (left.some(Boolean)) next.cuts[list] = left as never; else delete next.cuts[list];
  if (!Object.keys(next.cuts).length) delete next.cuts;
  return next;
}

/** The largest Mu/φMn on a face along a stretch of the line. */
export function faceUse(line: Pick<LineLayout, 'envelope'>, face: 'top' | 'bottom', from: number, to: number): { ratio: number; x: number } | null {
  let worst: { ratio: number; x: number } | null = null;
  for (const e of line.envelope) {
    if (e.x < from - 1e-9 || e.x > to + 1e-9) continue;
    const m = face === 'top' ? e.neg : e.pos, cap = face === 'top' ? e.phiNeg : e.phiPos;
    const ratio = m <= 1e-9 ? 0 : cap > 1e-9 ? m / cap : Infinity;
    if (!worst || ratio > worst.ratio) worst = { ratio, x: e.x };
  }
  return worst;
}

/** The stretch of the line a target's bars answer for: to the middle of the spans either side of a support, or the span. */
export function stretchOf(line: Pick<LineLayout, 'spans'>, target: LineTarget): [number, number] {
  const n = line.spans.length - 1, clamp = (k: number) => Math.min(n, Math.max(0, k));
  if (target.kind === 'continuous') return [0, line.spans[n]!.x1];
  if (target.kind === 'stirrups') return [line.spans[clamp(target.span)]!.x0, line.spans[clamp(target.span)]!.x1];
  const lo = Math.min(...target.at), hi = Math.max(...target.at);
  if (target.kind === 'span') return [line.spans[clamp(lo)]!.x0, line.spans[clamp(hi)]!.x1];
  const mid = (k: number) => (line.spans[k]!.x0 + line.spans[k]!.x1) / 2;
  return [lo > 0 ? mid(clamp(lo - 1)) : 0, hi <= n ? mid(hi) : line.spans[n]!.x1];
}
