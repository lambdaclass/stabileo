/**
 * The bars on the side faces of a line's beams, laid out: torsion's bars that are not on the top and
 * bottom faces and the skin of a deep web, span by span and evenly up each side. Torsion's develop
 * past the faces of both supports; the skin's own run a little into them. They hook inwards, in plan.
 */
import { sideBarsPlaced, sideLevels } from './side-bars';
import { STOCK_BAR, developedLength, hookedStraight, shapeWeight, type BarShape } from './shape';
import { stockCutShapes, stockSpliceCentres } from './stock-cuts';
import type { PerimeterBars } from './types';

export interface LineSide {
  span: number;
  mark: string;
  perSide: number;
  dia: number;
  /** Bars on both sides. */
  count: number;
  /** Whether torsion counts on them. */
  torsion: boolean;
  /** Their heights over the span's soffit, m. */
  levels: number[];
  /** Along the line, m. */
  from: number; to: number;
  hooks: [boolean, boolean];
  /** One bar in plan: x along the line, y inwards from its side. */
  shape: BarShape;
  /** That bar as it is cut from stock: its pieces along the line, lapped. */
  cuts: BarShape[];
  length: number; weight: number;
}

/** What a bar can do past a support's face: how far it reaches, m (without end where the next span takes it), and the width its hook turns into. */
export interface SideHold { reach: number; across: number; free?: boolean }

export interface SideSpan {
  b: number; h: number;
  /** The faces of its supports along the line, m. */
  from: number; to: number;
  cover: number; stirrupDia: number;
  bars: PerimeterBars | undefined;
  /** How much of the bars' yield force torsion asks; 0 for a skin torsion does not count on. */
  stress: number;
  ends: [SideHold, SideHold];
  /** How much of `stress` torsion asks at each support's face; all of it where absent. */
  asked?: [number, number];
}

export interface SideRules {
  /** Whether a bar `y` over the soffit is cast in poor bond. */
  poor(h: number, y: number): boolean;
  /** The straight development length, m; `high`, in poor bond. */
  development(dia: number, high: boolean, h: number): number;
  /** What a hook develops the bar over, m, and how much of it one with `tail` past its bend and its outside `reach` past the face gives. */
  hook(dia: number, high: boolean, end: 0 | 1, reach: number, tail: number): { need: number; gives: number };
  tail(dia: number): number;
  /** Whether a tail longer than the standard one counts. */
  longTail: boolean;
  mandrel(dia: number): number;
  lap(dia: number, high: boolean, h: number): number;
}

/** An end whose bars do not develop past the face the stress torsion asks of them. */
export interface SideShort { span: number; mark: string; end: 0 | 1; dia: number; need: number; gives: number }

const SKIN_INTO = 0.15;
const TAIL_STEP = 0.01;

function fromStock(whole: BarShape, lap: number): { shape: BarShape; cuts: BarShape[] } {
  const centres = stockSpliceCentres(whole, lap, [], STOCK_BAR, 0);
  if (!centres.length) return { shape: whole, cuts: [whole] };
  return { shape: { ...whole, laps: { count: centres.length, length: lap } }, cuts: stockCutShapes(whole, centres.map((x) => ({ x, length: lap }))) };
}

export function lineSides(spans: readonly SideSpan[], rules: SideRules, mark: () => string): { sides: LineSide[]; short: SideShort[] } {
  const sides: LineSide[] = [], short: SideShort[] = [];
  spans.forEach((s, span) => {
    const placed = sideBarsPlaced({ torsionLong: s.bars });
    if (!placed.perSide) return;
    const { perSide, dia } = placed, torsion = s.stress > 0, id = mark(), levels = sideLevels(s.h, s.cover, s.stirrupDia, perSide);
    const high = levels.some((y) => rules.poor(s.h, y - dia / 2000)), mandrel = rules.mandrel(dia), bend = (mandrel + dia / 1000) / 2;
    const straight = rules.development(dia, high, s.h);
    const end = (i: 0 | 1): { past: number; hook: boolean; tail: number } => {
      const hold = s.ends[i], std = rules.tail(dia), asked = s.asked?.[i] ?? 1;
      if (hold.free) return { past: hold.reach, hook: false, tail: std };
      const into = torsion ? Math.max(SKIN_INTO, straight * asked) : SKIN_INTO;
      if (!torsion || straight * asked <= hold.reach + 1e-9) return { past: Math.max(0, Math.min(into, hold.reach)), hook: false, tail: std };
      const widest = hold.across - bend;
      let tail = std, own = rules.hook(dia, high, i, hold.reach, tail);
      if (rules.longTail) for (; own.gives < own.need - 1e-9 && tail + TAIL_STEP <= widest + 1e-9; own = rules.hook(dia, high, i, hold.reach, tail)) tail += TAIL_STEP;
      const gives = tail > widest + 1e-6 ? Math.max(0, widest) : own.gives, need = own.need * Math.min(1, s.stress) * asked;
      if (gives < need - 1e-6) short.push({ span, mark: id, end: i, dia, need, gives });
      return { past: hold.reach, hook: true, tail };
    };
    const a = end(0), b = end(1), from = s.from - a.past, to = s.to + b.past;
    const { shape, cuts } = fromStock(hookedStraight(from, to, 0, dia, mandrel, [a.hook, b.hook], 1, [a.tail, b.tail]), rules.lap(dia, high, s.h));
    sides.push({ span, mark: id, perSide, dia, count: 2 * perSide, torsion, levels, from, to, hooks: [a.hook, b.hook], shape, cuts, length: developedLength(shape), weight: shapeWeight(shape, 2 * perSide) });
  });
  return { sides, short };
}
