/**
 * Flange bracing as it is stated on a piece: along the piece from its start, m, and written on each
 * of its elements from that element's own start node (`Element.bracing`).
 */
import { steelRuns, type Flange, type FlangeHold, type RunModel, type SteelBracing, type SteelRun } from '../engine/steel/flange-bracing';

/** How a flange of a piece is held: at the joints as deduced, along its whole length, at points (its two ends always), or by stays taken to stand at the joints. */
export type FlangeSpec = { kind: 'joints' } | { kind: 'continuous' } | { kind: 'stays' } | { kind: 'points'; at: number[]; /** An end of the piece holds nothing: the flange is read on past it. */ open?: true };

export type BracingPreset = 'ends' | 2 | 3 | 4;

const MM = (x: number) => Math.round(x * 1000) / 1000;

/** The pieces the given elements make up, each read from its start (`pieceStart`). */
export function pieceRuns(model: RunModel, ids: readonly number[]): SteelRun[] {
  return [...new Set(steelRuns(model, { piece: true, ids }).values())].map((r) => fromStart(r, model.nodes));
}

/** A piece starts at its lower end; level, at its end with the lesser x, then y. */
export function pieceStart(run: SteelRun, nodes: RunModel['nodes']): number {
  const a = run.nodes[0]!, b = run.nodes[run.nodes.length - 1]!;
  const p = nodes.get(a)!, q = nodes.get(b)!;
  const key = (n: { x: number; y: number; z?: number }) => [Math.round((n.z ?? 0) * 1e6), Math.round(n.x * 1e6), Math.round(n.y * 1e6)];
  const [kp, kq] = [key(p), key(q)];
  for (let i = 0; i < 3; i++) if (kp[i] !== kq[i]) return kp[i]! < kq[i]! ? a : b;
  return a;
}

/** `run` read from its start. */
export function fromStart(run: SteelRun, nodes: RunModel['nodes']): SteelRun {
  if (pieceStart(run, nodes) === run.nodes[0]) return run;
  const lengths = [...run.lengths].reverse();
  return {
    ids: [...run.ids].reverse(), nodes: [...run.nodes].reverse(), reversed: [...run.reversed].reverse().map((r) => !r),
    lengths, offsets: lengths.map((_, i) => lengths.slice(0, i).reduce((s, x) => s + x, 0)), total: run.total,
  };
}

/** The points of a preset along a piece of length `total`: its ends, or its ends and the points dividing it into `n`. */
export function presetPoints(total: number, preset: BracingPreset): number[] {
  return preset === 'ends' ? [] : Array.from({ length: preset - 1 }, (_, k) => MM((total * (k + 1)) / preset));
}

/** The points every `spacing` m from the piece's start. */
export function everyPoints(total: number, spacing: number): number[] {
  if (!(spacing > 0)) return [];
  const out: number[] = [];
  for (let x = spacing; x < total - 1e-6; x += spacing) out.push(MM(x));
  return out;
}

/** What each element of `run` holds for `spec`. */
export function flangeHolds(run: SteelRun, spec: FlangeSpec): Array<FlangeHold | undefined> {
  if (spec.kind === 'joints') return run.ids.map(() => undefined);
  if (spec.kind === 'continuous' || spec.kind === 'stays') { const { kind } = spec; return run.ids.map(() => kind); }
  const along = [...new Set([0, run.total, ...spec.at.filter((x) => x > 0 && x < run.total)].map(MM))].sort((a, b) => a - b);
  return run.ids.map((_, i) => {
    const s0 = run.offsets[i]!, L = run.lengths[i]!;
    return along.filter((s) => s >= s0 - 1e-6 && s <= s0 + L + 1e-6).map((s) => MM(run.reversed[i] ? s0 + L - s : s - s0)).sort((a, b) => a - b);
  });
}

/** The flanges of a piece the check reads on past one of its ends, where nothing stated holds them. */
export function openFlanges(model: RunModel, run: SteelRun): Set<Flange> {
  const whole = steelRuns(model).get(run.ids[0]!), out = new Set<Flange>();
  if (!whole || whole.ids.length === run.ids.length) return out;
  const holds = (f: Flange, k: number, end: 'from' | 'to') => {
    const h = model.elements.get(whole.ids[k]!)?.bracing?.[f], x = (end === 'from') === whole.reversed[k] ? whole.lengths[k]! : 0;
    return h === 'continuous' || h === 'stays' || (Array.isArray(h) && h.some((p) => Math.abs(p - x) < 1e-3));
  };
  for (const n of [run.nodes[0]!, run.nodes[run.nodes.length - 1]!]) {
    const k = whole.nodes.indexOf(n);
    if (k > 0 && k < whole.ids.length) for (const f of ['top', 'bottom'] as const) if (!holds(f, k - 1, 'to') && !holds(f, k, 'from')) out.add(f);
  }
  return out;
}

/** How a flange of `run` is held now, as the piece reads it; `open`, from `openFlanges`. */
export function readFlange(run: SteelRun, bracingOf: (id: number) => SteelBracing | undefined, f: Flange, open?: ReadonlySet<Flange>): FlangeSpec {
  const holds = run.ids.map((id) => bracingOf(id)?.[f]);
  if (holds.every((h) => h === undefined)) return { kind: 'joints' };
  if (holds.every((h) => h === 'continuous')) return { kind: 'continuous' };
  if (holds.includes('stays')) return { kind: 'stays' };
  const at = new Set<number>();
  holds.forEach((h, i) => {
    if (!Array.isArray(h)) return;
    const s0 = run.offsets[i]!, L = run.lengths[i]!;
    for (const x of h) {
      const s = MM(run.reversed[i] ? s0 + L - x : s0 + x);
      if (s > 1e-6 && s < run.total - 1e-6) at.add(s);
    }
  });
  return { kind: 'points', at: [...at].sort((a, b) => a - b), ...(open?.has(f) ? { open: true as const } : {}) };
}

/** The preset `spec` matches on a piece of length `total`, if any. */
export function presetOf(total: number, spec: FlangeSpec): BracingPreset | null {
  if (spec.kind !== 'points' || spec.open) return null;
  for (const p of ['ends', 2, 3, 4] as const) {
    const want = presetPoints(total, p);
    if (want.length === spec.at.length && want.every((x, k) => Math.abs(x - spec.at[k]!) < 2e-3)) return p;
  }
  return null;
}

/** A flange's spec, or one per piece from its length (L/3 on each of several pieces). */
export type FlangeSpecFor = FlangeSpec | ((total: number) => FlangeSpec);

export interface BracingPatch { top?: FlangeSpecFor; bottom?: FlangeSpecFor; Lx?: number | null; Ly?: number | null }

/** Each element's `bracing` once `patch` is applied to the pieces `runs`; undefined clears it. */
export function bracingWrites(runs: readonly SteelRun[], bracingOf: (id: number) => SteelBracing | undefined, patch: BracingPatch): Map<number, SteelBracing | undefined> {
  const out = new Map<number, SteelBracing | undefined>();
  for (const run of runs) {
    const specFor = (p: FlangeSpecFor | undefined) => (p === undefined ? null : flangeHolds(run, typeof p === 'function' ? p(run.total) : p));
    const holds = { top: specFor(patch.top), bottom: specFor(patch.bottom) };
    run.ids.forEach((id, i) => {
      const next: SteelBracing = { ...bracingOf(id) };
      for (const f of ['top', 'bottom'] as const) {
        const h = holds[f];
        if (!h) continue;
        if (h[i] === undefined) delete next[f]; else next[f] = h[i];
      }
      for (const k of ['Lx', 'Ly'] as const) {
        const v = patch[k];
        if (v === undefined) continue;
        if (v === null || !(v > 0)) delete next[k]; else next[k] = v;
      }
      out.set(id, Object.keys(next).length ? next : undefined);
    });
  }
  return out;
}
