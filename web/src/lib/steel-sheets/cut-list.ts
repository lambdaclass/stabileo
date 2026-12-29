/**
 * The cut list of a steel structure, the steel counterpart of a bar bending schedule: identical
 * pieces under one mark (same role, profile, grade and cut length to the millimetre), their weight
 * and paint area, the sums by profile, level and role, and the bars of stock length each profile
 * is bought in, the cuts nested into them longest first.
 */
import { VERDICT_RANK, type MemberVerdict } from './verdict';
import type { SteelRole } from './groups';

export interface CutPiece {
  key: string;
  role: SteelRole;
  /** The piece's own label in the sheet (C1, V4…), given by the caller. */
  name: string;
  level?: string;
  profile: string;
  /** The catalogue family, when the profile is a catalogue one. */
  family?: string;
  grade: string;
  /** m */
  length: number;
  /** m */
  cutLength: number;
  kgPerM: number;
  /** m²/m; null when the shape's surface is not known. */
  paintPerM: number | null;
  verdict?: MemberVerdict;
}

export interface CutMark {
  /** Within its role, in the order the marks first appear. */
  index: number;
  role: SteelRole;
  profile: string;
  grade: string;
  /** m, to the millimetre. */
  cutLength: number;
  count: number;
  pieces: CutPiece[];
  kgPerM: number;
  unitKg: number;
  kg: number;
  /** m²; null when some piece's surface is not known. */
  paint: number | null;
  /** The worst verdict of its pieces. */
  verdict: MemberVerdict;
}

export interface StockBar {
  /** The cut lengths nested in it, m. */
  cuts: number[];
  /** What is left of it, m. */
  offcut: number;
}

export interface ProfileTotal {
  profile: string;
  grade: string;
  count: number;
  /** m of cut pieces. */
  length: number;
  kg: number;
  kgWithWaste: number;
  paint: number | null;
  bars: StockBar[];
  /** Pieces longer than a stock bar: each needs a splice or a special length. */
  tooLong: CutPiece[];
}

export interface CutSettings {
  /** Share added to the net weight for cutting and handling, 0–0.5. */
  waste: number;
  /** Commercial bar length, m. */
  stock: number;
  /** Saw cut, m. */
  kerf: number;
}

export const DEFAULT_CUT_SETTINGS: CutSettings = { waste: 0.05, stock: 12, kerf: 0.003 };
export const STOCK_LENGTHS = [6, 12] as const;

export interface CutList {
  marks: CutMark[];
  profiles: ProfileTotal[];
  levels: Array<{ level: string; count: number; kg: number }>;
  roles: Array<{ role: SteelRole; count: number; kg: number }>;
  total: { count: number; kg: number; kgWithWaste: number; paint: number | null; bars: number };
}

const mm = (m: number) => Math.round(m * 1000) / 1000;
const sumOrNull = (xs: Array<number | null>) => (xs.some((x) => x === null) ? null : xs.reduce<number>((s, x) => s + x!, 0));

/** First fit, longest cut first: the bars of `stock` m the cuts take, with what each leaves over. */
export function nest(cuts: readonly number[], stock: number, kerf: number): { bars: StockBar[]; tooLong: number[] } {
  const bars: StockBar[] = [];
  const tooLong: number[] = [];
  for (const c of [...cuts].sort((a, b) => b - a)) {
    if (c > stock) { tooLong.push(c); continue; }
    const bar = bars.find((b) => b.offcut >= c);
    if (bar) { bar.cuts.push(c); bar.offcut = Math.max(0, bar.offcut - c - kerf); }
    else bars.push({ cuts: [c], offcut: Math.max(0, stock - c - kerf) });
  }
  return { bars, tooLong };
}

export function cutList(pieces: readonly CutPiece[], settings: CutSettings = DEFAULT_CUT_SETTINGS): CutList {
  const byMark = new Map<string, CutMark>();
  const counter = new Map<SteelRole, number>();
  for (const p of pieces) {
    const cut = mm(p.cutLength);
    const k = `${p.role}|${p.profile}|${p.grade}|${cut}`;
    let m = byMark.get(k);
    if (!m) {
      const index = (counter.get(p.role) ?? 0) + 1;
      counter.set(p.role, index);
      m = { index, role: p.role, profile: p.profile, grade: p.grade, cutLength: cut, count: 0, pieces: [], kgPerM: p.kgPerM, unitKg: p.kgPerM * cut, kg: 0, paint: 0, verdict: 'ok' };
      byMark.set(k, m);
    }
    m.count++;
    m.pieces.push(p);
    m.kg += m.unitKg;
    m.paint = m.paint === null || p.paintPerM === null ? null : m.paint + p.paintPerM * cut;
    const v = p.verdict ?? 'incomplete';
    if (VERDICT_RANK[v] > VERDICT_RANK[m.verdict]) m.verdict = v;
  }
  const marks = [...byMark.values()];
  const byProfile = new Map<string, CutPiece[]>();
  for (const p of pieces) { const k = `${p.profile}|${p.grade}`; byProfile.set(k, [...(byProfile.get(k) ?? []), p]); }
  const profiles: ProfileTotal[] = [...byProfile.values()].map((list) => {
    const kg = list.reduce((s, p) => s + p.kgPerM * mm(p.cutLength), 0);
    const { bars, tooLong } = nest(list.map((p) => mm(p.cutLength)), settings.stock, settings.kerf);
    return {
      profile: list[0]!.profile, grade: list[0]!.grade, count: list.length,
      length: list.reduce((s, p) => s + mm(p.cutLength), 0), kg, kgWithWaste: kg * (1 + settings.waste),
      paint: sumOrNull(list.map((p) => (p.paintPerM === null ? null : p.paintPerM * mm(p.cutLength)))),
      bars, tooLong: list.filter((p) => tooLong.includes(mm(p.cutLength))),
    };
  }).sort((a, b) => b.kg - a.kg);
  const tally = <K extends string>(key: (p: CutPiece) => K) => {
    const out = new Map<K, { count: number; kg: number }>();
    for (const p of pieces) { const k = key(p); const t = out.get(k) ?? { count: 0, kg: 0 }; t.count++; t.kg += p.kgPerM * mm(p.cutLength); out.set(k, t); }
    return out;
  };
  const kg = profiles.reduce((s, p) => s + p.kg, 0);
  return {
    marks,
    profiles,
    levels: [...tally((p) => p.level ?? '')].map(([level, t]) => ({ level, ...t })),
    roles: [...tally((p) => p.role)].map(([role, t]) => ({ role, ...t })),
    total: { count: pieces.length, kg, kgWithWaste: kg * (1 + settings.waste), paint: sumOrNull(profiles.map((p) => p.paint)), bars: profiles.reduce((s, p) => s + p.bars.length, 0) },
  };
}
