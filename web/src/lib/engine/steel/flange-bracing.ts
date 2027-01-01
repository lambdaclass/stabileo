/**
 * The lateral-torsional unbraced length of each flange of a steel member, along its run: the
 * straight line of elements it is made of, which goes on past a node where only lighter members
 * arrive (purlins on a rafter, webs on a chord), and past a heavier one where both sides state that
 * they are one member with a flange free there. A flange no element of the run states a hold for is deduced as `memberLengths` does,
 * held wherever something arrives.
 */
import { zPointsDown } from '../local-axes-3d';
import { COLLINEAR_COS, constraintNodes, memberLengths, type LengthModel, type MemberLengths } from './unbraced-length';

export type Flange = 'top' | 'bottom';
export const FLANGES: readonly Flange[] = ['top', 'bottom'];

/**
 * Where a flange is held along one element: points from its start node, m, along its whole length, or
 * by stays taken to stand wherever a member frames in, which nobody has designed.
 */
export type FlangeHold = number[] | 'continuous' | 'stays';

/** Bracing stated on a steel member: each flange's holds, the top one being the upper one as the member stands, whichever way its local z points; lengths for flexural buckling per axis, m. */
export interface SteelBracing { top?: FlangeHold; bottom?: FlangeHold; Lx?: number; Ly?: number }

type Placed = Parameters<typeof zPointsDown>;

/** The holds of a member told in other axes, or moved: each stays on the flange it was on, which changes name where that flange is now the other one of the two. `sz`: the sign its local z took. */
export function carriedBracing(held: SteelBracing, was: Placed, is: Placed, sz: 1 | -1): SteelBracing {
  if ((zPointsDown(...was) !== zPointsDown(...is)) === (sz < 0)) return held;
  const { top, bottom, ...rest } = held;
  return { ...rest, ...(bottom !== undefined ? { top: bottom } : {}), ...(top !== undefined ? { bottom: top } : {}) };
}

/** One stretch of an element between two holds of a flange, in the element's own t (0 at its start node). */
export interface FlangeSegment {
  from: number;
  to: number;
  /** The whole distance between the two holds, which may run past the element, m. */
  Lb: number;
  /** The stretch as a window of the element's moment diagram, when both holds fall on the element. */
  window?: { tStart: number; tEnd: number };
}

export interface FlangeLength {
  /** The longest unbraced stretch the element lies in, m. */
  Lb: number;
  source: 'deduced' | 'declared' | 'continuous' | 'assumed';
  /** Stated flanges only: the stretches along the element. */
  segments?: FlangeSegment[];
}

export interface MemberFlanges { top: FlangeLength; bottom: FlangeLength }

export interface RunModel extends LengthModel {
  elements: ReadonlyMap<number, { id: number; nodeI: number; nodeJ: number; type: string; unbracedLength?: number; sectionId: number; materialId: number; bracing?: SteelBracing }>;
  sections: ReadonlyMap<number, { a?: number; rotation?: number }>;
}

export interface SteelRun {
  ids: number[];
  /** The nodes along the run, one more than its elements. */
  nodes: number[];
  /** Each element entered through its end node rather than its start node. */
  reversed: boolean[];
  offsets: number[];
  lengths: number[];
  total: number;
  /** Where a flange not stated free rests on a heavier member the other one runs past, m along the run. */
  rests?: Array<{ flange: Flange; at: number }>;
}

type P = { x: number; y: number; z?: number };

/**
 * The runs of the given elements. `piece`: as fabricated, so only a member that is not upright goes
 * on past a node where others arrive, and only into one of its own section and grade. `line`: the
 * straight line of one section and grade, whatever arrives at its nodes.
 */
export function steelRuns(model: RunModel, opts: { piece?: boolean; line?: boolean; ids?: Iterable<number> } = {}): Map<number, SteelRun> {
  const want = opts.ids ? new Set(opts.ids) : null;
  const incident = new Map<number, number[]>();
  for (const e of model.elements.values()) {
    for (const n of [e.nodeI, e.nodeJ]) (incident.get(n) ?? incident.set(n, []).get(n)!).push(e.id);
  }
  const held = constraintNodes(model.constraints);
  for (const s of model.supports.values()) held.add(s.nodeId);
  for (const q of model.quads?.values() ?? []) q.nodes.forEach((n) => held.add(n));
  for (const p of model.plates?.values() ?? []) p.nodes.forEach((n) => held.add(n));
  for (const c of model.connectors?.values() ?? []) { held.add(c.nodeI); held.add(c.nodeJ); }

  const geo = new Map<number, { L: number; u: [number, number, number] }>();
  for (const e of model.elements.values()) {
    const a = model.nodes.get(e.nodeI) as P | undefined, b = model.nodes.get(e.nodeJ) as P | undefined;
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z ?? 0) - (a.z ?? 0), L = Math.hypot(dx, dy, dz);
    if (L > 0) geo.set(e.id, { L, u: [dx / L, dy / L, dz / L] });
  }
  const area = (id: number) => model.sections.get(model.elements.get(id)!.sectionId)?.a;
  const collinear = (a: number, b: number) => {
    const p = geo.get(a)?.u, q = geo.get(b)?.u;
    return !!p && !!q && Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) >= COLLINEAR_COS;
  };
  const upright = (id: number) => { const u = geo.get(id)?.u; return !!u && Math.abs(u[2]) > Math.hypot(u[0], u[1]); };
  /**
   * Both elements state a flange with no hold where they meet, and that they are one member there: a
   * length in their own plane past their own, or, for the check alone, nothing that holds the flange
   * anywhere. Points with neither are those of a purlin between its frames, held where it rests. A
   * flange on stays is held by its stay and not by the size of what arrives.
   */
  const statedFree = (node: number, ...pair: Array<{ id: number; nodeI: number; bracing?: SteelBracing }>): Flange[] => {
    const L = (e: { id: number }) => geo.get(e.id)!.L, through = pair.every((e) => (e.bracing?.Lx ?? 0) > L(e) + 1e-3);
    return FLANGES.filter((f) => ((through || !opts.piece) && pair.some((e) => e.bracing?.[f] === 'stays')) || pair.every((e) => {
      const h = e.bracing?.[f], at = e.nodeI === node ? 0 : L(e);
      return Array.isArray(h) && (through || (!opts.piece && h.length === 0)) && !h.some((x) => Math.abs(x - at) < 1e-3);
    }));
  };
  const heavier = (node: number, from: number, other: number) => {
    const own = area(from);
    return incident.get(node)!.filter((r) => r !== from && r !== other && (!(own! > 0) || !((area(r) ?? Infinity) < own!)));
  };
  const across = (node: number, from: number): number | null => {
    if (held.has(node)) return null;
    const list = incident.get(node) ?? [];
    const e = model.elements.get(from)!;
    const on = list.filter((o) => o !== from && collinear(o, from));
    if (on.length !== 1) return null;
    const other = on[0]!;
    const o = model.elements.get(other)!;
    if ((opts.piece || opts.line) && (o.sectionId !== e.sectionId || o.materialId !== e.materialId)) return null;
    if (opts.line) return want && !want.has(other) ? null : other;
    const rest = list.filter((r) => r !== from && r !== other);
    if (rest.length === 0) return want && !want.has(other) ? null : other;
    const u = geo.get(from)!.u;
    if (opts.piece && Math.abs(u[2]) > Math.hypot(u[0], u[1])) return null;
    const past = heavier(node, from, other);
    if (past.length && (!statedFree(node, e, o).length || past.some(upright))) return null;
    return want && !want.has(other) ? null : other;
  };

  const out = new Map<number, SteelRun>();
  for (const e of model.elements.values()) {
    if (out.has(e.id) || !geo.has(e.id) || (want && !want.has(e.id))) continue;
    const walk = (startNode: number): Array<{ id: number; far: number }> => {
      const got: Array<{ id: number; far: number }> = [];
      let node = startNode, cur = e.id;
      for (let guard = 0; guard < model.elements.size; guard++) {
        const next = across(node, cur);
        if (next === null || next === e.id || got.some((g) => g.id === next) || out.has(next)) break;
        const ne = model.elements.get(next)!;
        const far = ne.nodeI === node ? ne.nodeJ : ne.nodeI;
        got.push({ id: next, far });
        node = far;
        cur = next;
      }
      return got;
    };
    const back = walk(e.nodeI), ahead = walk(e.nodeJ);
    const nodes = [...back.map((g) => g.far).reverse(), e.nodeI, e.nodeJ, ...ahead.map((g) => g.far)];
    const ids = [...back.map((g) => g.id).reverse(), e.id, ...ahead.map((g) => g.id)];
    const reversed = ids.map((id, i) => model.elements.get(id)!.nodeJ === nodes[i]);
    const lengths = ids.map((id) => geo.get(id)?.L ?? 0);
    const offsets = lengths.map((_, i) => lengths.slice(0, i).reduce((s, x) => s + x, 0));
    const rests = ids.slice(1).flatMap((id, i) => {
      const [p, q, node] = [ids[i]!, id, nodes[i + 1]!];
      if (opts.line || (!heavier(node, p, q).length && !heavier(node, q, p).length)) return [];
      const free = statedFree(node, model.elements.get(p)!, model.elements.get(q)!);
      return FLANGES.filter((f) => !free.includes(f)).map((flange) => ({ flange, at: offsets[i + 1]! }));
    });
    const run: SteelRun = { ids, nodes, reversed, offsets, lengths, total: lengths.reduce((s, x) => s + x, 0), ...(rests.length ? { rests } : {}) };
    for (const id of ids) out.set(id, run);
  }
  return out;
}

const EPS = 1e-6;

/** Each flange's unbraced length on every element, from the holds stated along its run, else as deduced. */
export function memberFlanges(model: RunModel, lengths: ReadonlyMap<number, MemberLengths>): Map<number, MemberFlanges> {
  const runs = steelRuns(model);
  const incident = new Map<number, number>();
  for (const e of model.elements.values()) for (const n of [e.nodeI, e.nodeJ]) incident.set(n, (incident.get(n) ?? 0) + 1);
  const held = new Set<number>([...constraintNodes(model.constraints), ...[...model.supports.values()].map((s) => s.nodeId)]);
  const framing = (n: number) => (incident.get(n) ?? 0) > 2 || held.has(n);
  const out = new Map<number, MemberFlanges>();
  for (const run of new Set(runs.values())) {
    const per = FLANGES.map((f) => flangeAlong(run, run.ids.map((id) => model.elements.get(id)!.bracing?.[f]), framing,
      (id) => lengths.get(id)?.Lb, run.rests?.filter((r) => r.flange === f).map((r) => r.at)));
    run.ids.forEach((id, i) => out.set(id, { top: per[0]![i]!, bottom: per[1]![i]! }));
  }
  return out;
}

/** One flange along a run: each element's length from the holds, or from `deduced` when no element states any. */
export function flangeAlong(run: SteelRun, holds: ReadonlyArray<FlangeHold | undefined>, framing: (node: number) => boolean, deduced: (id: number) => number | undefined, rests: readonly number[] = []): FlangeLength[] {
  if (holds.every((h) => h === undefined)) return run.ids.map((id, i) => ({ Lb: deduced(id) ?? run.lengths[i]!, source: 'deduced' }));
  const stated = [0, run.total, ...rests], deducedAt: number[] = [], stays: number[] = [];
  const zones: Array<[number, number]> = [];
  holds.forEach((h, i) => {
    const s0 = run.offsets[i]!, L = run.lengths[i]!, s1 = s0 + L;
    if (h === 'continuous') zones.push([s0, s1]);
    else if (Array.isArray(h)) for (const x of h) { if (x >= -EPS && x <= L + EPS) stated.push(run.reversed[i] ? s1 - x : s0 + x); }
    else {
      const at = [...(i > 0 && framing(run.nodes[i]!) ? [s0] : []), ...(i < run.ids.length - 1 && framing(run.nodes[i + 1]!) ? [s1] : [])];
      (h === 'stays' ? stays : deducedAt).push(...at);
    }
  });
  stated.push(...zones.flat());
  const near = (xs: readonly number[], x: number) => xs.some((y) => Math.abs(x - y) <= EPS);
  const byStays = (x: number) => near(stays, x) && !near(stated, x);
  const cuts = [...stated, ...deducedAt, ...stays].sort((a, b) => a - b).filter((x, k, xs) => k === 0 || x - xs[k - 1]! > EPS);
  const stretches = cuts.slice(1).map((b, k) => {
    const a = cuts[k]!, mid = (a + b) / 2;
    const held = zones.some(([z0, z1]) => mid > z0 && mid < z1);
    return { a, b, held, assumed: !held && (byStays(a) || byStays(b)) };
  });
  return run.ids.map((_, i) => {
    const s0 = run.offsets[i]!, L = run.lengths[i]!, s1 = s0 + L;
    const local = (s: number) => Math.min(1, Math.max(0, run.reversed[i] ? (s1 - s) / L : (s - s0) / L));
    const own = stretches.filter((st) => Math.min(st.b, s1) - Math.max(st.a, s0) > EPS);
    const segments: FlangeSegment[] = own.map((st) => {
      const p = local(Math.max(st.a, s0)), q = local(Math.min(st.b, s1));
      const from = Math.min(p, q), to = Math.max(p, q);
      const Lb = st.held ? 0 : st.b - st.a;
      return { from, to, Lb, ...(!st.held && st.a >= s0 - EPS && st.b <= s1 + EPS ? { window: { tStart: from, tEnd: to } } : {}) };
    });
    const Lb = Math.max(0, ...segments.map((s) => s.Lb));
    return { Lb, source: segments.every((s) => s.Lb === 0) ? 'continuous' : own.some((st) => st.assumed) ? 'assumed' : 'declared', segments };
  });
}

/** One element on its own: its run is itself. */
export function elementFlanges(L: number, Lb: number, bracing: SteelBracing | undefined): MemberFlanges {
  const run: SteelRun = { ids: [0], nodes: [0, 1], reversed: [false], offsets: [0], lengths: [L], total: L };
  const [top, bottom] = FLANGES.map((f) => flangeAlong(run, [bracing?.[f]], () => false, () => Lb)[0]!);
  return { top: top!, bottom: bottom! };
}

/** The stretches of a stated flange `t` lies in (its own t): two at a hold, which reads both. */
export function flangeSegmentsAt(f: FlangeLength, t: number): FlangeSegment[] {
  return f.segments?.filter((s) => t >= s.from - 1e-12 && t <= s.to + 1e-12) ?? [];
}

/** The unbraced length a flange has at `t` along the element (its own t), m: at a hold, the longer stretch. */
export function flangeLbAt(f: FlangeLength, t: number): number {
  const at = Number.isFinite(t) ? flangeSegmentsAt(f, t) : [];
  return at.length ? Math.max(...at.map((s) => s.Lb)) : f.Lb;
}

/** The bracing stated counts on stays nobody has designed. */
export const countsOnStays = (b: SteelBracing | undefined): boolean => !!b && FLANGES.some((f) => b[f] === 'stays');

/** Why a member that counts on such stays is not verified (i18n key). */
export const STAYS_REASON = 'steelSheet.reason.assumedStays';

/** A flange counts on stays nobody has designed. */
export const staysAssumed = (m: MemberFlanges | undefined): boolean => !!m && FLANGES.some((f) => m[f].source === 'assumed');

/** Either flange is stated: the member reads a length per flange instead of one. */
export const flangesStated = (m: MemberFlanges | undefined): m is MemberFlanges => !!m && (m.top.source !== 'deduced' || m.bottom.source !== 'deduced');

/** `memberLengths` with each element's flanges. */
export function steelLengths(model: RunModel): Map<number, MemberLengths & { flanges: MemberFlanges }> {
  const lengths = memberLengths(model);
  const flanges = memberFlanges(model, lengths);
  return new Map([...lengths].map(([id, l]) => [id, { ...l, flanges: flanges.get(id)! }]));
}

/** `steelLengths` for a check, which reads the top flange on the side of the member's local z: exchanged where that points to the ground. */
export function steelLengthsOnLocalZ(model: RunModel): ReturnType<typeof steelLengths> {
  const lengths = steelLengths(model);
  for (const [id, l] of lengths) {
    const e = model.elements.get(id), a = e && model.nodes.get(e.nodeI), b = e && model.nodes.get(e.nodeJ);
    if (e && a && b && zPointsDown(e, a, b, model.sections)) lengths.set(id, { ...l, flanges: { top: l.flanges.bottom, bottom: l.flanges.top } });
  }
  return lengths;
}
