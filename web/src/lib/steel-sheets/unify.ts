/**
 * Profiles unified across the structure: the pieces of one function (top chords, diagonals,
 * columns…), family and grade take at most a few profiles, as few as the steel allows. Each piece's
 * own lightest passing profile is found first; the pieces of a set, sorted by it, are split into k
 * runs (an exact partition), each taking the profile of its heaviest piece, which is then checked
 * on all of its pieces and moved up until it passes them all. k is the fewest whose weight so
 * verified stays within the extra steel admitted over every piece at its own; else the lightest.
 */
import { familyByWeight } from '../engine/steel/profile-optimise';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { checkerFor, fits, joinTrials, targetOf, type PreparedGroup, type ProposalCriteria, type Trial } from './checkers';
import { FUNCTION_ORDER, type SteelFunction } from './functions';
import type { SheetPiece, SteelSheet } from './sheet';
import { unevaluated } from './proposals';
import type { SteelSheetCode } from './codes';

export interface UnifyCriteria {
  /** The most profiles a set may take. */
  maxPerSet: number;
  /** The steel admitted over every piece at its own lightest profile, as a fraction. */
  extra: number;
  /** A set per level, so a building's columns may change floor by floor. */
  byLevel: boolean;
  /** Top and bottom chords in one set. */
  chordsTogether: boolean;
  /** Posts and diagonals in one set. */
  webTogether: boolean;
}

export const DEFAULT_UNIFY: UnifyCriteria = { maxPerSet: 2, extra: 0.1, byLevel: false, chordsTogether: false, webTogether: false };

/** What a set is made of: a function, or two merged by the criteria. */
export type UnifyKind = SteelFunction | 'chords' | 'web';

export interface UnifyBin {
  profile: SteelProfile;
  pieces: string[];
  elementIds: number[];
  /** Cut length, m, and weight, kg, of its pieces. */
  length: number;
  kg: number;
}

export interface UnifySet {
  key: string;
  kind: UnifyKind;
  family: ProfileFamily;
  materialId: number;
  level?: string;
  bins: UnifyBin[];
  /** Every piece at its own lightest passing profile, and as it is now, kg. */
  optimumKg: number;
  currentKg: number;
  /** Pieces no profile of the family makes pass: they keep theirs. */
  stuck: string[];
}

export interface UnifyPlan {
  code: SteelSheetCode;
  sets: UnifySet[];
  /** Pieces left as they are: no catalogue profile, or nothing checked. */
  kept: string[];
  totals: { currentKg: number; unifiedKg: number; optimumKg: number; profilesBefore: number; profilesAfter: number };
}

export interface UnifyProgress { done: number; total: number }

const kindOf = (f: SteelFunction, c: UnifyCriteria): UnifyKind =>
  c.chordsTogether && (f === 'chordTop' || f === 'chordBottom' || f === 'chord') ? 'chords'
    : c.webTogether && (f === 'post' || f === 'diagonal') ? 'web' : f;

export const KIND_ORDER: readonly UnifyKind[] = [...FUNCTION_ORDER.slice(0, 3), 'chords', ...FUNCTION_ORDER.slice(3, 6), 'web', ...FUNCTION_ORDER.slice(6)];

/**
 * The cheapest split of `items` (sorted by rank) into at most `k` runs, each weighing its length
 * at the weight of its heaviest item, and its cost. `w(rank)` is kg/m.
 */
export function partition(items: ReadonlyArray<{ rank: number; length: number }>, k: number, w: (rank: number) => number): { cost: number; cuts: number[] } {
  const n = items.length;
  if (n === 0) return { cost: 0, cuts: [] };
  const pre = [0];
  for (const it of items) pre.push(pre[pre.length - 1]! + it.length);
  const run = (i: number, j: number) => w(items[j]!.rank) * (pre[j + 1]! - pre[i]!);
  const K = Math.max(1, Math.min(k, n));
  const best: number[][] = Array.from({ length: K + 1 }, () => new Array(n + 1).fill(Infinity));
  const from: number[][] = Array.from({ length: K + 1 }, () => new Array(n + 1).fill(-1));
  best[0]![0] = 0;
  for (let b = 1; b <= K; b++) {
    for (let j = 1; j <= n; j++) {
      for (let i = b - 1; i < j; i++) {
        const c = best[b - 1]![i]! + run(i, j - 1);
        if (c < best[b]![j]!) { best[b]![j] = c; from[b]![j] = i; }
      }
    }
  }
  let bb = 1;
  for (let b = 1; b <= K; b++) if (best[b]![n]! < best[bb]![n]! - 1e-9) bb = b;
  const cuts: number[] = [];
  for (let b = bb, j = n; b > 0; j = from[b]![j]!, b--) cuts.unshift(j);
  return { cost: best[bb]![n]!, cuts };
}

const ok = (t: Trial | null, target: number) => !!t && t.verdict !== 'fail' && t.ratio <= target;

/** How a profile does on several stretches of a prepared group. */
function runOn(g: PreparedGroup, p: SteelProfile, ranges: ReadonlyArray<[number, number]>, screen: boolean): Trial | null {
  let acc: Trial | null = null;
  for (const [a, b] of ranges) {
    const t = g.run(p, a, b, screen);
    if (!t) return null;
    acc = acc ? joinTrials(acc, t) : t;
  }
  return acc;
}

/** The plan, a step at a time; each step yields how far it has got. */
export function* unifySteps(code: SteelSheetCode, sheet: SteelSheet, criteria: UnifyCriteria, proposal: ProposalCriteria = {}): Generator<UnifyProgress, UnifyPlan> {
  const target = targetOf(proposal);
  const candidates = sheet.pieces.filter((p) => p.profile && p.verdict !== 'skipped' && p.members.length > 0);
  const kept = sheet.pieces.filter((p) => !candidates.includes(p)).map((p) => p.key);
  const order = candidates.flatMap((p) => p.elementIds);
  const g = order.length ? checkerFor(code).prepare(order) : null;
  const at = new Map((g?.ids ?? []).map((id, i) => [id, i]));
  const rangeOf = (p: SheetPiece): Array<[number, number]> => {
    const idx = p.elementIds.map((id) => at.get(id)).filter((i): i is number => i !== undefined).sort((a, b) => a - b);
    const out: Array<[number, number]> = [];
    for (const i of idx) { const last = out[out.length - 1]; if (last && last[1] === i) last[1] = i + 1; else out.push([i, i + 1]); }
    return out;
  };

  type Item = { piece: SheetPiece; ranges: Array<[number, number]>; rank: number; length: number };
  const sets = new Map<string, { kind: UnifyKind; family: ProfileFamily; materialId: number; level?: string; items: Item[]; stuck: string[]; current: number }>();
  const families = new Map<ProfileFamily, SteelProfile[]>();
  const ladder = (f: ProfileFamily) => { let l = families.get(f); if (!l) { l = familyByWeight(f).filter((p) => fits(p, proposal)); families.set(f, l); } return l; };

  const total = candidates.length;
  let done = 0;
  for (const piece of candidates) {
    const ranges = g ? rangeOf(piece) : [];
    const kind = kindOf(piece.fn, criteria);
    const family = piece.profile!.family as ProfileFamily;
    const key = `${kind}|${family}|${piece.materialId}${criteria.byLevel ? `|${piece.level ?? ''}` : ''}`;
    const set = sets.get(key) ?? { kind, family, materialId: piece.materialId, ...(criteria.byLevel && piece.level ? { level: piece.level } : {}), items: [], stuck: [], current: 0 };
    sets.set(key, set);
    set.current += piece.kgPerM * piece.cutLength;
    const rungs = ladder(family);
    let rank = -1;
    if (g && ranges.length) {
      const passes = (r: number) => ok(runOn(g, rungs[r]!, ranges, true), target);
      const floor = piece.members.some(unevaluated) ? piece.profile!.weight - 1e-9 : -Infinity;
      const first = rungs.findIndex((p) => p.weight >= floor && ranges.every(([a, b]) => g.mayPass(p, a, b)));
      if (first >= 0 && passes(first)) rank = first;
      else if (first >= 0) {
        let fail = first, pass = -1, step = 1;
        for (;;) {
          const next = Math.min(rungs.length - 1, fail + step);
          if (next <= fail) break;
          yield { done, total };
          if (passes(next)) { pass = next; break; }
          fail = next;
          step *= 2;
        }
        if (pass >= 0) {
          while (pass - fail > 1) { const mid = (fail + pass) >> 1; yield { done, total }; if (passes(mid)) pass = mid; else fail = mid; }
          rank = pass;
        }
      }
    }
    if (rank < 0) set.stuck.push(piece.key);
    else set.items.push({ piece, ranges, rank, length: piece.cutLength });
    done++;
    yield { done, total };
  }

  const out: UnifySet[] = [];
  for (const [key, set] of sets) {
    const rungs = ladder(set.family);
    const w = (r: number) => rungs[r]!.weight;
    const items = [...set.items].sort((a, b) => a.rank - b.rank);
    const optimum = items.reduce((s, it) => s + w(it.rank) * it.length, 0);
    function* verified(cuts: readonly number[]): Generator<UnifyProgress, { bins: UnifyBin[]; stuck: string[]; kg: number }> {
      const bins: UnifyBin[] = [];
      const stuck: string[] = [];
      let start = 0;
      for (const cut of cuts) {
        const these = items.slice(start, cut);
        start = cut;
        let rank = these[these.length - 1]!.rank;
        const ranges = these.flatMap((it) => it.ranges);
        while (rank < rungs.length && !(g && ok(runOn(g, rungs[rank]!, ranges, false), target))) { rank++; yield { done, total }; }
        if (rank >= rungs.length) { stuck.push(...these.map((it) => it.piece.key)); continue; }
        const profile = rungs[rank]!;
        const length = these.reduce((s, it) => s + it.length, 0);
        const prev = bins[bins.length - 1];
        if (prev && prev.profile.name === profile.name) {
          prev.pieces.push(...these.map((it) => it.piece.key)); prev.elementIds.push(...these.flatMap((it) => it.piece.elementIds));
          prev.length += length; prev.kg += profile.weight * length;
        } else {
          bins.push({ profile, pieces: these.map((it) => it.piece.key), elementIds: these.flatMap((it) => it.piece.elementIds), length, kg: profile.weight * length });
        }
      }
      return { bins, stuck, kg: bins.reduce((s, b) => s + b.kg, 0) };
    }
    let best: { bins: UnifyBin[]; stuck: string[]; kg: number } | null = null;
    let last = '';
    for (let k = 1; k <= Math.max(1, criteria.maxPerSet) && items.length; k++) {
      const cuts = partition(items, k, w).cuts;
      if (cuts.join() === last) continue;
      last = cuts.join();
      const r = yield* verified(cuts);
      if (!best || r.kg < best.kg - 1e-9) best = r;
      if (r.kg <= optimum * (1 + Math.max(0, criteria.extra)) + 1e-9) { best = r; break; }
    }
    const bins = best?.bins ?? [];
    const stuck = [...set.stuck, ...(best?.stuck ?? [])];
    out.push({
      key, kind: set.kind, family: set.family, materialId: set.materialId, ...(set.level ? { level: set.level } : {}), bins,
      optimumKg: optimum, currentKg: set.current, stuck,
    });
  }
  out.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.family.localeCompare(b.family) || (a.level ?? '').localeCompare(b.level ?? ''));

  const byKey = new Map(sheet.pieces.map((p) => [p.key, p]));
  const stuckKg = (keys: readonly string[]) => keys.reduce((s, k) => { const p = byKey.get(k)!; return s + p.kgPerM * p.cutLength; }, 0);
  const unifiedKg = out.reduce((s, x) => s + x.bins.reduce((t, b) => t + b.kg, 0) + stuckKg(x.stuck), 0);
  const optimumKg = out.reduce((s, x) => s + x.optimumKg + stuckKg(x.stuck), 0);
  const currentKg = out.reduce((s, x) => s + x.currentKg, 0);
  const before = new Set(candidates.map((p) => p.sectionName));
  const after = new Set([...out.flatMap((x) => x.bins.map((b) => b.profile.name)), ...out.flatMap((x) => x.stuck.map((k) => byKey.get(k)!.sectionName))]);
  return { code, sets: out, kept, totals: { currentKg, unifiedKg, optimumKg, profilesBefore: before.size, profilesAfter: after.size } };
}
