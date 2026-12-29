/**
 * The steel order: each profile and grade the structure uses, with how many pieces of each cut
 * length it needs, the commercial bars those cuts are nested into and the weight to ask the mill
 * for, rounded up per profile as the project orders. A line can be read by profile or summed by
 * family, sorted, and narrowed to a role or a level.
 */
import { nest, type CutPiece, type CutSettings } from './cut-list';
import type { SteelRole } from './groups';

export interface OrderLength {
  /** m, to the millimetre. */
  cutLength: number;
  count: number;
  kg: number;
  names: string[];
  /** The pieces' keys, in the order of `names`. */
  keys: string[];
}

export interface OrderLine {
  key: string;
  profile: string;
  grade: string;
  family: string;
  kgPerM: number;
  count: number;
  /** m of cut pieces. */
  length: number;
  /** kg of the pieces as cut. */
  netKg: number;
  /** The lengths it is cut to, longest first. */
  lengths: OrderLength[];
  /** Commercial bars bought: those the cuts nest into, or as many as the waste allowance asks, whichever is more. */
  bars: number;
  /** Pieces longer than a bar: each a special length or a splice. */
  tooLong: number;
  /** kg asked for: whole bars, the special lengths with the waste, rounded up to the project's step. */
  orderKg: number;
}

export interface OrderSettings extends CutSettings {
  /** The step each profile's order is rounded up to, kg; 0 leaves it as the bars come. */
  round: number;
}

export type OrderSort = 'weight' | 'profile' | 'count';
export interface OrderFilter { role?: SteelRole; level?: string }

const mm = (m: number) => Math.round(m * 1000) / 1000;
const roundUp = (kg: number, step: number) => (step > 0 ? Math.ceil(kg / step - 1e-9) * step : kg);

export function orderLines(pieces: readonly CutPiece[], s: OrderSettings, filter: OrderFilter = {}): OrderLine[] {
  const byProfile = new Map<string, CutPiece[]>();
  for (const p of pieces) {
    if ((filter.role && p.role !== filter.role) || (filter.level && p.level !== filter.level)) continue;
    const k = `${p.profile}|${p.grade}`;
    const list = byProfile.get(k);
    if (list) list.push(p); else byProfile.set(k, [p]);
  }
  return [...byProfile].map(([key, list]) => {
    const kgPerM = list[0]!.kgPerM;
    const byLength = new Map<number, OrderLength>();
    for (const p of list) {
      const c = mm(p.cutLength);
      const l = byLength.get(c) ?? { cutLength: c, count: 0, kg: 0, names: [], keys: [] };
      l.count++; l.kg += kgPerM * c; l.names.push(p.name); l.keys.push(p.key);
      byLength.set(c, l);
    }
    const cuts = list.map((p) => mm(p.cutLength));
    const { bars, tooLong } = nest(cuts, s.stock, s.kerf);
    const netKg = cuts.reduce((x, c) => x + c * kgPerM, 0);
    const nested = cuts.filter((c) => c <= s.stock).reduce((x, c) => x + c, 0);
    const barCount = Math.max(bars.length, Math.ceil((nested * (1 + s.waste)) / s.stock - 1e-9));
    const specialKg = tooLong.reduce((x, c) => x + c * kgPerM, 0) * (1 + s.waste);
    return {
      key, profile: list[0]!.profile, grade: list[0]!.grade, family: list[0]!.family ?? list[0]!.profile.split(/\s/)[0]!,
      kgPerM, count: list.length, length: cuts.reduce((x, c) => x + c, 0), netKg,
      lengths: [...byLength.values()].sort((a, b) => b.cutLength - a.cutLength),
      bars: barCount, tooLong: tooLong.length,
      orderKg: roundUp(barCount * s.stock * kgPerM + specialKg, s.round),
    };
  });
}

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortLines(lines: readonly OrderLine[], by: OrderSort): OrderLine[] {
  const out = [...lines];
  if (by === 'weight') out.sort((a, b) => b.orderKg - a.orderKg || natural.compare(a.profile, b.profile));
  else if (by === 'count') out.sort((a, b) => b.count - a.count || natural.compare(a.profile, b.profile));
  else out.sort((a, b) => natural.compare(a.profile, b.profile) || natural.compare(a.grade, b.grade));
  return out;
}

export interface OrderFamily { family: string; lines: OrderLine[]; count: number; netKg: number; orderKg: number; bars: number }

/** The lines summed by family, the heaviest family first. */
export function byFamily(lines: readonly OrderLine[]): OrderFamily[] {
  const out = new Map<string, OrderFamily>();
  for (const l of lines) {
    const f = out.get(l.family) ?? { family: l.family, lines: [], count: 0, netKg: 0, orderKg: 0, bars: 0 };
    f.lines.push(l); f.count += l.count; f.netKg += l.netKg; f.orderKg += l.orderKg; f.bars += l.bars;
    out.set(l.family, f);
  }
  return [...out.values()].sort((a, b) => b.orderKg - a.orderKg);
}

export function orderTotal(lines: readonly OrderLine[]): { count: number; netKg: number; orderKg: number; bars: number } {
  return lines.reduce((t, l) => ({ count: t.count + l.count, netKg: t.netKg + l.netKg, orderKg: t.orderKg + l.orderKg, bars: t.bars + l.bars }), { count: 0, netKg: 0, orderKg: 0, bars: 0 });
}

/** The rounding steps a project can order by, kg. */
export const ORDER_STEPS = [0, 100, 500, 1000] as const;
