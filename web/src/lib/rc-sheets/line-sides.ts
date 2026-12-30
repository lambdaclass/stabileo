/**
 * The bars on the side faces of a line's beams, laid out: torsion's bars that are not on the top and
 * bottom faces and the skin of a deep web, span by span and evenly up each side. Torsion's develop
 * past the faces of both supports; the skin's own run a little into them. They hook inwards, in plan.
 */
import { sideBarsPlaced, sideLevels } from './side-bars';
import { STOCK_BAR, developedLength, hookedStraight, shapeWeight, type BarShape } from './shape';
import { stockCutShapes, stockSpliceCentres } from './stock-cuts';
import type { BarLayer, FlatHook } from './beam-line';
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
  /** Those of its hooks that turn 180°. */
  hook180?: [boolean, boolean];
  /** One bar in plan: x along the line, y inwards from its side. */
  shape: BarShape;
  /** That bar as it is cut from stock: its pieces along the line, lapped. */
  cuts: BarShape[];
  length: number; weight: number;
}

/**
 * What a bar can do past a support's face, m: how far it reaches (without end where the next span
 * takes it), the width a 90° hook turns into and the concrete `behind` its outside; and how far a
 * 180° one does, `turned`, where its loop passes `between` the support's far bars.
 */
export interface SideHold { reach: number; across: number; behind?: number; turned?: number; between?: number; free?: boolean }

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
  development(dia: number, high: boolean, h: number, layer: BarLayer): number;
  /** What a hook with `tail` past its bend and its outside `reach` past the face develops the bar over, m, and how much of it it gives. */
  hook(o: FlatHook & { end: 0 | 1; reach: number; tail: number; layer: BarLayer }): { need: number; gives: number };
  /** The least a hook is shortened to for a bar short of its yield, m; null where it develops the bar whole all the same. */
  least(dia: number): number | null;
  tail(dia: number): number;
  /** The tail of a 180° hook, m; null where the code's sheets have none. */
  turnedTail: ((dia: number) => number) | null;
  /** Whether a tail longer than the standard one counts. */
  longTail: boolean;
  mandrel(dia: number): number;
  lap(dia: number, high: boolean, h: number, layer: BarLayer): number;
}

/** An end whose bars do not develop past the face the stress torsion asks of them. */
export interface SideShort { span: number; mark: string; end: 0 | 1; dia: number; need: number; gives: number }

interface HookTry { past: number; turned: boolean; tail: number; need: number; gives: number }
interface SideEnd { past: number; hook?: HookTry }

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
    const layer: BarLayer = { count: 2, width: s.b, pitch: (s.h - 2 * (s.cover + s.stirrupDia / 1000)) / (perSide + 1) };
    const straight = rules.development(dia, high, s.h, layer), std = rules.tail(dia);
    const end = (i: 0 | 1): SideEnd => {
      const hold = s.ends[i], asked = s.asked?.[i] ?? 1;
      if (hold.free) return { past: hold.reach };
      const into = torsion ? Math.max(SKIN_INTO, straight * asked) : SKIN_INTO;
      if (!torsion || straight * asked <= hold.reach + 1e-9) return { past: Math.max(0, Math.min(into, hold.reach)) };
      const least = rules.least(dia), share = Math.min(1, s.stress) * asked;
      const tried = (turned: boolean, reach: number, tail: number): HookTry => {
        const { need, gives } = rules.hook({ dia, high, h: s.h, turned, behind: hold.behind ?? 0, pitch: layer.pitch!, end: i, reach, tail, layer });
        return { past: reach, turned, tail, need: least === null ? need : Math.min(need, Math.max(least, need * share)), gives };
      };
      const holds = (t: HookTry) => t.gives >= t.need - 1e-6;
      const widest = hold.across - bend, tries: HookTry[] = [];
      if (std <= widest + 1e-6) {
        let own = tried(false, hold.reach, std);
        if (rules.longTail) for (let tail = std + TAIL_STEP; !holds(own) && tail <= widest + 1e-9; tail += TAIL_STEP) own = tried(false, hold.reach, tail);
        tries.push(own);
      }
      if (rules.turnedTail && mandrel + (2 * dia) / 1000 <= (hold.between ?? hold.across) + 1e-6) tries.push(tried(true, hold.turned ?? hold.reach, rules.turnedTail(dia)));
      if (!tries.length) {
        short.push({ span, mark: id, end: i, dia, need: std + bend, gives: Math.max(0, hold.across) });
        return { past: Math.max(0, hold.reach) };
      }
      const best = tries.find(holds) ?? tries.sort((p, q) => q.gives / q.need - p.gives / p.need)[0]!;
      if (!holds(best)) short.push({ span, mark: id, end: i, dia, need: best.need, gives: best.gives });
      return { past: best.past, hook: best };
    };
    const a = end(0), b = end(1), from = s.from - a.past, to = s.to + b.past;
    const whole = hookedStraight(from, to, 0, dia, mandrel, [!!a.hook, !!b.hook], 1, [a.hook?.tail ?? std, b.hook?.tail ?? std]), rise = mandrel + dia / 1000;
    if (a.hook?.turned) whole.pts.splice(0, 1, [from + bend + a.hook.tail, rise], [from, rise]);
    if (b.hook?.turned) whole.pts.splice(whole.pts.length - 1, 1, [to, rise], [to - bend - b.hook.tail, rise]);
    const { shape, cuts } = fromStock(whole, rules.lap(dia, high, s.h, layer)), hook180: [boolean, boolean] = [!!a.hook?.turned, !!b.hook?.turned];
    sides.push({ span, mark: id, perSide, dia, count: 2 * perSide, torsion, levels, from, to, hooks: [!!a.hook, !!b.hook], ...(hook180[0] || hook180[1] ? { hook180 } : {}), shape, cuts, length: developedLength(shape), weight: shapeWeight(shape, 2 * perSide) });
  });
  return { sides, short };
}
