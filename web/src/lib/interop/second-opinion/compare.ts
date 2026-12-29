import type { Six, XDrift, XMode, XResults, XStation } from './results';

/** Stabileo's side, named the way the other program names things (`run.ts` builds it through the document's link). */
export interface OurCase {
  displacements: ReadonlyMap<string, Six>;
  reactions: ReadonlyMap<string, Six>;
  /**
   * P, V2, V3, T, M2, M3 at `x` m from the member's I end, in the CSI sense. Undefined when the
   * member is not ours; null when the station is in a rigid end zone, where there is no flexible member to read.
   */
  forcesAt(member: string, x: number, right: boolean): Six | null | undefined;
  base: Six;
  /** Moments of the base reaction about a point, for a program that gives them about one. */
  baseAbout(at: [number, number, number]): [number, number, number];
}

export interface Ours {
  cases: ReadonlyMap<string, OurCase>;
  /** The model's size, m: what turns a force into the moment it stands for when sizing a difference. */
  extent: number;
  modes: XMode[];
  drifts: XDrift[];
}

export type Family = 'base' | 'reactions' | 'displacements' | 'forces' | 'periods' | 'drifts';
export type Verdict = 'agree' | 'close' | 'differ';

/** At most this relative difference, the programs agree; past `CLOSE`, they differ. */
export const AGREE = 0.02;
export const CLOSE = 0.05;

export function verdictOf(rel: number): Verdict {
  return rel <= AGREE ? 'agree' : rel <= CLOSE ? 'close' : 'differ';
}

/**
 * One value both programs give. `rel` is the difference over the size of that quantity in the
 * case (the largest reaction, displacement or force of its kind), so a value near zero next to
 * large ones does not read as a large difference.
 */
export interface Difference {
  family: Family;
  case: string;
  item: string;
  component: string;
  theirs: number;
  ours: number;
  rel: number;
}

export interface FamilySummary {
  family: Family;
  compared: number;
  worst: Difference | null;
  verdict: Verdict | null;
}

export interface SecondOpinion {
  program: string;
  families: FamilySummary[];
  /** The largest differences first, at most `LIST` of each family. */
  differences: Difference[];
  modes: Array<{ mode: number; theirs: number; ours: number | null; rel: number | null; theirsDir?: string; oursDir?: string }>;
  drifts: Array<{ story: string; case: string; dir: 'X' | 'Y'; theirs: number; ours: number | null; rel: number | null }>;
  /** What the other program gives that Stabileo has nothing to set beside. */
  unmatched: { cases: string[]; nodes: number; members: number };
}

export const LIST = 300;

const FORCE_NAMES = ['P', 'V2', 'V3', 'T', 'M2', 'M3'] as const;
const DISP_NAMES = ['UX', 'UY', 'UZ', 'RX', 'RY', 'RZ'] as const;
const REACT_NAMES = ['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'] as const;
/** The size a difference is measured against: P alone, V2 with V3, T alone, M2 with M3. */
const FORCE_GROUP = [0, 1, 1, 2, 3, 3];
const TINY = 1e-9;
/**
 * No quantity is sized smaller than this share of the case's largest force (or moment, over the
 * model's size): a moment of 0.002 kN·m in a truss is noise next to its 20 kN bars, not a 100 % difference.
 */
const FLOOR = 0.01;

/** The sizes of force-like and moment-like groups, each raised to the floor the other sets. */
function floored(size: number[], moment: readonly boolean[], extent: number): number[] {
  const L = Math.max(extent, 1e-3);
  const F = Math.max(0, ...size.filter((_, k) => !moment[k]));
  const M = Math.max(0, ...size.filter((_, k) => moment[k]));
  return size.map((v, k) => Math.max(v, FLOOR * (moment[k] ? Math.max(M, F * L) : Math.max(F, M / L))));
}

/** The largest `LIST` differences of each family, its count and its worst, without holding every value a large model gives. */
class Collector {
  private kept = new Map<Family, Difference[]>();
  private counts = new Map<Family, number>();
  private worst = new Map<Family, Difference>();

  add(d: Difference): void {
    this.counts.set(d.family, (this.counts.get(d.family) ?? 0) + 1);
    const w = this.worst.get(d.family);
    if (!w || d.rel > w.rel) this.worst.set(d.family, d);
    const list = this.kept.get(d.family) ?? [];
    list.push(d);
    if (list.length > 4 * LIST) { list.sort((a, b) => b.rel - a.rel); list.length = LIST; }
    this.kept.set(d.family, list);
  }

  summary(family: Family): FamilySummary {
    const worst = this.worst.get(family) ?? null;
    return { family, compared: this.counts.get(family) ?? 0, worst, verdict: worst ? verdictOf(worst.rel) : null };
  }

  largest(family: Family): Difference[] {
    return (this.kept.get(family) ?? []).sort((a, b) => b.rel - a.rel).slice(0, LIST);
  }
}

const FAMILIES: readonly Family[] = ['base', 'reactions', 'displacements', 'forces', 'periods', 'drifts'];

export function compareResults(theirs: XResults, ours: Ours): SecondOpinion {
  const c = new Collector();
  const diffs = { push: (d: Difference) => c.add(d) };
  const unmatched = { cases: [] as string[], nodes: new Set<string>(), members: new Set<string>() };

  for (const [name, t] of theirs.cases) {
    const o = ours.cases.get(name);
    if (!o) { unmatched.cases.push(name); continue; }

    if (t.base) {
      const raw = [Math.max(Math.abs(t.base[0]), Math.abs(t.base[1]), Math.abs(t.base[2])), Math.max(Math.abs(t.base[3]), Math.abs(t.base[4]), Math.abs(t.base[5]))];
      const size = floored(raw, [false, true], ours.extent);
      const moments = t.baseAt ? o.baseAbout(t.baseAt) : [o.base[3], o.base[4], o.base[5]];
      const mine = [o.base[0], o.base[1], o.base[2], ...moments];
      for (let d = 0; d < 6; d++) {
        const s = size[d < 3 ? 0 : 1]!;
        if (raw[d < 3 ? 0 : 1]! <= TINY) continue;
        diffs.push({ family: 'base', case: name, item: '', component: REACT_NAMES[d]!, theirs: t.base[d]!, ours: mine[d]!, rel: Math.abs(t.base[d]! - mine[d]!) / s });
      }
    }

    pairwise('reactions', name, t.reactions, o.reactions, REACT_NAMES, ours.extent, false, diffs, unmatched.nodes);
    pairwise('displacements', name, t.displacements, o.displacements, DISP_NAMES, ours.extent, true, diffs, unmatched.nodes);

    const raw = [0, 0, 0, 0];
    for (const s of t.stations) for (let d = 0; d < 6; d++) raw[FORCE_GROUP[d]!] = Math.max(raw[FORCE_GROUP[d]!]!, Math.abs(s.f[d]!));
    const size = floored(raw, [false, false, true, true], ours.extent);
    for (const s of t.stations) {
      const mine = o.forcesAt(s.member, s.x, !!s.right);
      if (mine === undefined) { unmatched.members.add(s.member); continue; }
      if (mine === null) continue;
      for (let d = 0; d < 6; d++) {
        const z = size[FORCE_GROUP[d]!]!;
        if (raw[FORCE_GROUP[d]!]! <= TINY) continue;
        diffs.push({ family: 'forces', case: name, item: stationName(s), component: FORCE_NAMES[d]!, theirs: s.f[d]!, ours: mine[d]!, rel: Math.abs(s.f[d]! - mine[d]!) / z });
      }
    }
  }

  const modes = theirs.modes.map((m, k) => {
    const mine = ours.modes[k];
    const rel = mine ? Math.abs(mine.period - m.period) / m.period : null;
    if (rel !== null) { diffs.push({ family: 'periods', case: '', item: String(m.mode), component: 'T', theirs: m.period, ours: mine!.period, rel }); }
    return { mode: m.mode, theirs: m.period, ours: mine?.period ?? null, rel, ...dominant('theirsDir', m), ...(mine ? dominant('oursDir', mine) : {}) };
  });

  const driftSize = new Map<string, number>();
  for (const d of theirs.drifts) driftSize.set(`${d.case}|${d.dir}`, Math.max(driftSize.get(`${d.case}|${d.dir}`) ?? 0, d.drift));
  const ourDrift = new Map(ours.drifts.map((d) => [`${d.case}|${d.dir}|${d.story}`, d.drift]));
  const drifts = theirs.drifts.map((d) => {
    const mine = ourDrift.get(`${d.case}|${d.dir}|${d.story}`);
    const size = driftSize.get(`${d.case}|${d.dir}`)!;
    const rel = mine === undefined || size <= TINY ? null : Math.abs(mine - d.drift) / size;
    if (rel !== null) { diffs.push({ family: 'drifts', case: d.case, item: d.story, component: d.dir, theirs: d.drift, ours: mine!, rel }); }
    return { story: d.story, case: d.case, dir: d.dir, theirs: d.drift, ours: mine ?? null, rel };
  });

  const families = FAMILIES.map((f) => c.summary(f));
  const differences = FAMILIES.flatMap((f) => c.largest(f));
  return { program: theirs.program, families, differences, modes, drifts, unmatched: { cases: unmatched.cases, nodes: unmatched.nodes.size, members: unmatched.members.size } };
}

function stationName(s: XStation): string {
  return `${s.member} @ ${s.x.toFixed(3)}${s.right ? '+' : ''}`;
}

function dominant<K extends string>(key: K, m: XMode): Partial<Record<K, string>> {
  const shares: Array<[string, number | undefined]> = [['X', m.ux], ['Y', m.uy], ['Z', m.uz], ['RZ', m.rz]];
  const best = shares.filter((s): s is [string, number] => typeof s[1] === 'number').sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? { [key]: best[0] } as Partial<Record<K, string>> : {};
}

function pairwise(
  family: Family, name: string, theirs: ReadonlyMap<string, Six>, ours: ReadonlyMap<string, Six>,
  names: readonly string[], extent: number, rotations: boolean, diffs: { push(d: Difference): void }, missing: Set<string>,
): void {
  const group = [0, 0, 0, 1, 1, 1];
  const raw = [0, 0];
  for (const v of theirs.values()) for (let d = 0; d < 6; d++) raw[group[d]!] = Math.max(raw[group[d]!]!, Math.abs(v[d]!));
  const size = rotations ? [Math.max(raw[0]!, FLOOR * raw[1]! * extent), Math.max(raw[1]!, FLOOR * raw[0]! / Math.max(extent, 1e-3))] : floored(raw, [false, true], extent);
  for (const [node, t] of theirs) {
    const o = ours.get(node);
    if (!o) { missing.add(node); continue; }
    for (let d = 0; d < 6; d++) {
      const s = size[group[d]!]!;
      if (raw[group[d]!]! <= TINY) continue;
      diffs.push({ family, case: name, item: node, component: names[d]!, theirs: t[d]!, ours: o[d]!, rel: Math.abs(t[d]! - o[d]!) / s });
    }
  }
}
