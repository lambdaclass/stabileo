import { slabProvisions } from '../engine/codes/argentina/losas';
import { stripField } from '../engine/foundation/pressure-field';
import { barArea } from './bars';
import { critOf } from './criteria';
import { tiedAction } from './footing-balance';
import { ASSUMED_FILL_WEIGHT, LIFTS, atBase, baseWeight, clearOf, factoredField, leanOf, reachesAlong, UNLOADED, worseOf, standingOf, stands, weightFactor, type BandReading, type BaseWeight, worstStanding, type StandingReading, upliftOf, type UpliftReading, bearingReading, bearingStrength, CONCRETE_WEIGHT, bandAcross, centred, sections, serviceBearing, columnRect, transverseMoment, type FootingPlan, type ServiceBearing } from './footing-mechanics';
import type { OtherLoad } from './footing-shared-sections';
import { dropRect, punchingReading, type PunchingCase, type PunchingSite } from './footing-punching';
import { hookOver, meshArea, meshSpan } from './footing-mesh';
import { columnDowels, footingSpacing, layersOf, leverOf, MIN_D, stripReading, type FootingRowCode } from './footing-design';
import { liftedHolds, liftedRatios, liftedTop } from './footing-lifted';
import { tieBars, tieFrictionNormal, tieLimits, tieWidth } from './footing-tie-bars';
import { winklerStrip } from './footing-winkler';
import { ratioOf } from './types';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingGroup, FootingLayers, GroupColumn, GroupExtra, GroupStrap, GroupStrip, GroupTie, LiftedTop, TallHook } from './footing-types';
import { stripStrapPull, stripStraps } from './footing-group-straps';

const EDITION = '2025' as const;
type Axis = 'x' | 'y';
const other = (k: Axis): Axis => (k === 'x' ? 'y' : 'x');

/** A member column placed from the footing's centroid, m, with its demand. */
export interface Placed { demand: FootingDemand; x: number; y: number; b: number; h: number; anchor: [number, number] }

export function placeMembers(g: FootingGroup, a: Pick<FootingAdopted, 'ex' | 'ey'>): Placed[] {
  const ref = g.members[0]!.at;
  return g.members.map((m) => ({
    demand: m, x: m.at.x - ref.x - a.ex, y: m.at.y - ref.y - a.ey,
    b: m.column?.b ?? 0, h: m.column?.h ?? 0, anchor: [m.edge?.anchor[0] ?? 0, m.edge?.anchor[1] ?? 0],
  }));
}

/** Held along a line on its whole length: every column at the same side across the strip's axis. */
export function heldAcross(g: FootingGroup): -1 | 0 | 1 {
  if (g.kind !== 'strip' || !g.axis) return 0;
  const i = g.axis === 'x' ? 1 : 0;
  const sides = new Set(g.members.map((m) => m.edge?.anchor[i] ?? 0));
  return sides.size === 1 ? ([...sides][0] as -1 | 0 | 1) : 0;
}

/**
 * The axis a strip held along a line takes its offset across by strap beams, one from each column
 * to the footing inward, where every column is balanced by a strap and has a footing to run to
 * (as a single footing at a line is).
 */
export function strappedAcross(g: FootingGroup): Axis | undefined {
  if (heldAcross(g) === 0 || !g.axis) return undefined;
  const across = other(g.axis);
  return g.members.every((m) => m.edge?.balance === 'strap' && m.edge.partners.some((p) => p.axis === across)) ? across : undefined;
}

/** Whether a strip held along a line takes its offset across by ties at the first floor rather than by straps or the soil alone. */
export const tiedAcross = (g: FootingGroup): boolean => heldAcross(g) !== 0 && !strappedAcross(g) && g.members.every((m) => m.edge?.balance !== 'eccentric' && m.column?.storey !== undefined);

/**
 * The members' actions summed about the footing's centroid as one at its reference node; across
 * a strip held by ties, the columns' offset and their moments across are the ties' and are left out.
 */
export function summed(cols: readonly Placed[], pick: (d: FootingDemand) => FootingAction | null | undefined, combo: string, tiedAxis?: Axis): FootingAction | null {
  const acts = cols.map((c) => pick(c.demand));
  if (acts.some((x) => !x)) return null;
  const t = { combo, N: 0, Mx: 0, My: 0, Vx: 0, Vy: 0 };
  cols.forEach((c, i) => {
    const a = acts[i]!;
    t.N += a.N;
    if (tiedAxis !== 'x') { t.My += a.My + a.N * c.x; t.Vx += a.Vx; }
    if (tiedAxis !== 'y') { t.Mx += a.Mx - a.N * c.y; t.Vy += a.Vy; }
  });
  return t;
}

const tiedAxisOf = (g: FootingGroup): Axis | undefined => (tiedAcross(g) && g.axis ? other(g.axis) : undefined);
/** The axis across which a tie or a strap takes the columns' offset, which the soil then does not see. */
const balancedAxisOf = (g: FootingGroup): Axis | undefined => tiedAxisOf(g) ?? strappedAcross(g);
/** What the straps bring down on a strip in one combination, kN, each column's and in all. */
const strapPulls = (cols: readonly Placed[], pick: (d: FootingDemand) => FootingAction | null | undefined, axis: Axis | undefined, lever: number): number[] =>
  cols.map((p) => { const q = axis ? pick(p.demand) : null; return q ? stripStrapPull(p, q, axis!, lever)?.V ?? 0 : 0; });

/** The resultant with each vertical load added at its place, its moments taken as `summed` takes the columns' own. */
function withLoads(t: FootingAction, loads: ReadonlyArray<{ x: number; y: number; V: number }>, balanced: Axis | undefined): FootingAction {
  const r = { ...t };
  for (const { x, y, V } of loads) {
    r.N += V;
    if (balanced !== 'x') r.My += V * x;
    if (balanced !== 'y') r.Mx -= V * y;
  }
  return r;
}

const withPulls = (t: FootingAction, cols: readonly Placed[], pulls: readonly number[], balanced: Axis | undefined): FootingAction =>
  withLoads(t, cols.map((c, i) => ({ x: c.x, y: c.y, V: pulls[i]! })), balanced);

/** The column's place on the footing as punching reads it. */
const columnPlan = (a: Pick<FootingAdopted, 'B' | 'L'>, p: Placed): FootingPlan => ({ ...centred(a), xc: p.x, yc: p.y, b: p.b, h: p.h, ...(p.demand.column?.area ? { area: p.demand.column.area } : {}) });

/** Each drop's concrete, m³, at its centre on the footing. */
function drops(g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey' | 'punching'>): Array<{ x: number; y: number; volume: number }> {
  if (!a.punching) return [];
  return placeMembers(g, a).flatMap((p) => {
    const dr = a.punching?.[p.demand.key]?.drop;
    if (!dr) return [];
    const r = dropRect(columnPlan(a, p), dr);
    return [{ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, volume: Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0) * dr.hd }];
  });
}

/** The concrete of the drops under the columns, m³. */
export const dropsVolume = (g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey' | 'punching'>): number =>
  drops(g, a).reduce((t, d) => t + d.volume, 0);

const dropWeights = (g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey' | 'punching'>) =>
  drops(g, a).map((d) => ({ x: d.x, y: d.y, V: CONCRETE_WEIGHT * d.volume }));

export function groupBearing(g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'punching'>): ServiceBearing | null {
  const ref = g.members[0]!;
  const cols = placeMembers(g, a);
  const s = summed(cols, (d) => d.service, 'D + L', balancedAxisOf(g));
  if (!s) return null;
  const pulled = withPulls(s, cols, strapPulls(cols, (d) => d.service, strappedAcross(g), leverOf(ref, a.h)), balancedAxisOf(g));
  return serviceBearing(centred(a), withLoads(pulled, dropWeights(g, a), balancedAxisOf(g)), a.h, leverOf(ref, a.h), ref.soil?.unitWeight ?? ASSUMED_FILL_WEIGHT, ref.soil);
}

/** Column lines along `dir`: the columns' positions across it, clustered within half a metre; a core falls in the band of the line nearest it. */
export function linesAcross(cols: readonly Placed[], dir: Axis): number[] {
  const plain = cols.filter((c) => !c.demand.pier);
  const vals = (plain.length ? plain : cols).map((c) => (dir === 'x' ? c.y : c.x)).sort((p, q) => p - q);
  const out: number[][] = [];
  for (const v of vals) { const last = out[out.length - 1]; if (last && v - last[last.length - 1]! <= 0.5) last.push(v); else out.push([v]); }
  return out.map((g) => g.reduce((s, v) => s + v, 0) / g.length);
}

/** The strips along `dir`: each column line's band, from halfway to its neighbours or to the edge. */
export function bandsAlong(cols: readonly Placed[], dir: Axis, W: number): Array<{ lo: number; hi: number; cols: Placed[] }> {
  const lines = linesAcross(cols, dir);
  const cuts = [-W / 2, ...lines.slice(1).map((v, i) => (v + lines[i]!) / 2), W / 2];
  return lines.map((_, i) => {
    const lo = cuts[i]!, hi = cuts[i + 1]!;
    return { lo, hi, cols: cols.filter((c) => { const w = dir === 'x' ? c.y : c.x; return w >= lo - 1e-9 && (w < hi - 1e-9 || i === lines.length - 1); }) };
  });
}

const SLICES = 96;
/** A drop under a column runs no farther than this past its faces, nor nearer another column than REACH_GAP, m. */
const MAX_REACH = 3, REACH_GAP = 0.1;

/**
 * A band along `dir` as a rigid strip (GA §13–§14, §13.3.4): its own columns' loads and moments
 * on a linear pressure of their resultant, contact lost where it would pull, so the strip is in
 * equilibrium by itself (GA §7.3); the moment both signs and the shear at d from each column's faces.
 * A band whose own load leaves it is held by its weight `w`, kPa, and past that by the bands beside
 * it, leaning with the base (`stripField`).
 */
export function bandReading(a: Pick<FootingAdopted, 'B' | 'L'>, dir: Axis, lo: number, hi: number, cols: ReadonlyArray<Placed & { N: number; w: number }>, d: number, w = 0, lean: number | null = null): { mBottom: number; mTop: number; vu: number; qMax: number } {
  const S = dir === 'x' ? a.B : a.L, width = hi - lo, du = S / SLICES;
  const P = cols.reduce((s, c) => s + c.N, 0);
  if (!(width > 1e-9)) return { mBottom: 0, mTop: 0, vu: 0, qMax: 0 };
  const M = cols.reduce((s, c) => s + c.N * (dir === 'x' ? c.x : c.y) + c.w, 0);
  if (!(Math.abs(P) + Math.abs(M) > 1e-9)) return { mBottom: 0, mTop: 0, vu: 0, qMax: 0 };
  const strip = stripField(S, width, P, M, w * S * width, lean);
  if (strip.overturns) return { mBottom: 0, mTop: 0, vu: 0, qMax: Infinity };
  const us = Array.from({ length: SLICES }, (_, i) => -S / 2 + (i + 0.5) * du);
  const soil = us.map((u) => strip.between?.('x', u - du / 2, u + du / 2) ?? strip.at(u, 0) * du * width);
  const span = (c: Placed) => { const s = dir === 'x' ? c.x : c.y, half = (dir === 'x' ? c.b : c.h) / 2; return [s - half, s + half] as const; };
  const at = (s: number) => {
    let M = 0, V = 0;
    us.forEach((u, i) => {
      const x0 = u - du / 2, x1 = Math.min(u + du / 2, s);
      if (x1 <= x0) return;
      const F = soil[i]! * (x1 - x0) / du;
      V += F; M += F * (s - (x0 + x1) / 2);
    });
    for (const c of cols) {
      const [c0, c1] = span(c), ax = dir === 'x' ? c.x : c.y;
      const share = c1 - c0 > 1e-9 ? Math.min(1, Math.max(0, (s - c0) / (c1 - c0))) : s >= c0 ? 1 : 0;
      if (share > 0) { const hi2 = Math.min(s, c1); M -= c.N * share * (s - (c0 + hi2) / 2); V -= c.N * share; }
      if (s > ax) M += c.w;
    }
    return { M, V };
  };
  const closure = at(S / 2 + 1e-9).M;
  const samples = Array.from({ length: SLICES + 1 }, (_, i) => -S / 2 + (i * S) / SLICES), breaks = cols.flatMap((c) => [...span(c), dir === 'x' ? c.x : c.y]);
  const xs = [...sections(samples, breaks, (s) => at(s).V), ...sections(samples, breaks, (s) => at(s).V - closure / S)];
  let mBottom = 0, mTop = 0;
  for (const s of xs) {
    const m = at(s).M;
    for (const v of [m, m - closure * (s + S / 2) / S]) { if (v > mBottom) mBottom = v; if (-v > mTop) mTop = -v; }
  }
  let vu = 0;
  for (const s of [...cols.flatMap((c) => [span(c)[0] - d, span(c)[1] + d]), ...(strip.net ? samples.filter(clearOf(cols.map(span), d)) : [])]) if (Math.abs(s) < S / 2 - 1e-6) vu = Math.max(vu, Math.abs(at(s).V));
  return { mBottom, mTop, vu, qMax: strip.qMax };
}

/** Where an added band's bars lie across, m from the centroid: within its band, at most its spacing apart, and only those inside the side cover. */
export function extraPositions(e: Pick<GroupExtra, 'dir' | 'lo' | 'hi' | 'mesh'>, a: Pick<FootingAdopted, 'B' | 'L'>, cover: number): number[] {
  if (!(e.mesh.dia > 0) || !(e.mesh.spacing > 0) || e.hi - e.lo < 1e-9) return [];
  const lo = e.lo + e.mesh.spacing / 2, hi = e.hi - e.mesh.spacing / 2;
  const span = (e.dir === 'x' ? a.L : a.B) / 2 - cover - e.mesh.dia / 2000;
  const inside = (ps: number[]) => ps.filter((p) => Math.abs(p) <= span + 1e-9);
  if (hi - lo < 1e-9) return inside([(e.lo + e.hi) / 2]);
  const n = Math.ceil((hi - lo) / e.mesh.spacing - 1e-9) + 1;
  return inside(Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1)));
}

/** The added bars' area along `dir` on `face` lying between `lo` and `hi` across, cm². */
export function extraIn(a: Pick<FootingAdopted, 'extra' | 'B' | 'L'>, cover: number, dir: Axis, face: 'bottom' | 'top', lo: number, hi: number): number {
  let t = 0;
  for (const e of a.extra ?? []) if (e.dir === dir && e.face === face) t += extraPositions(e, a, cover).filter((p) => p >= lo - 1e-9 && p <= hi + 1e-9).length * barArea(e.mesh.dia);
  return t;
}

/** Past the outer columns' inner faces to the edges, the least of all four, m: where the bottom bars, hooked at the ends, develop. A direction with no cantilever on either side develops them from its middle, where its span moment peaks, to the edge. */
export function groupRoom(cols: readonly Placed[], a: Pick<FootingAdopted, 'B' | 'L'>, cover: number): number {
  const room = (dir: Axis) => {
    const S = dir === 'x' ? a.B : a.L;
    const pos = (p: Placed) => (dir === 'x' ? p.x : p.y), half = (p: Placed) => (dir === 'x' ? p.b : p.h) / 2;
    const hiOver = S / 2 - Math.max(...cols.map((p) => pos(p) + half(p))), loOver = S / 2 + Math.min(...cols.map((p) => pos(p) - half(p)));
    const held = Math.min(hiOver > NO_CANTILEVER ? hiOver : Infinity, loOver > NO_CANTILEVER ? loOver : Infinity);
    return Number.isFinite(held) ? held : S / 2;
  };
  return Math.min(room('x'), room('y')) - cover;
}

/** A side whose edge is this close to its outer columns' faces has no cantilever past them, m: no moment to develop there, its bars end hooked at the edge. */
const NO_CANTILEVER = 0.05;

/** The flexural modulus the strips' rigidity and springs are read with, kPa: Ec = 4700·√f'c on a cracked inertia of 0,7 (Cim. §7). */
export const groupModulus = (fc: number): number => 0.7 * 4.7e6 * Math.sqrt(fc);

/** Lo = (4·E·I/(b·ks))^¼ with I = b·h³/12 (GA §6.2), m. */
export const characteristicLength = (E: number, h: number, ks: number): number => Math.pow((4 * E * h ** 3) / (12 * ks), 0.25);

export interface GroupAnalysis {
  layers: FootingLayers; lever: number;
  cols: Placed[];
  bearing: (ServiceBearing & { allowable: number | null; edgeFactor: number; use: number; ok: boolean }) | null;
  strips: GroupStrip[];
  bands: Array<{ column: string; width: number; mu: number; vu: number; asReq: number; asProvided: number; phiMn: number; phiVc: number; lifted: LiftedTop }>;
  columns: GroupColumn[];
  ties: GroupTie[];
  straps: GroupStrap[];
  /** Steel each face asks along X and Y over the whole width, cm². */
  need: { bottom: Record<Axis, number>; top: Record<Axis, number> };
  minSteel: { x: number; y: number; xProvided: number; yProvided: number };
  anchorage: { ld: number; available: number; ok: boolean; tall?: TallHook };
  sMax: number;
  combos: Array<{ combo: string; N: number; mx: number; my: number; qMax: number; ratio: number }>;
  /** Each column's combinations and its site, as punching reads them. */
  punching: Array<{ cases: PunchingCase[]; site: PunchingSite }>;
  /** The combination whose columns together pull the foundation up the most, with the weight that holds it down. */
  uplift: UpliftReading | null;
  /** The combination whose resultant comes nearest to leaving the foundation, or leaves it, with its weight (`standingOf`). */
  standing: StandingReading | null;
}

function stripsOf(g: FootingGroup, cols: readonly Placed[], a: FootingAdopted): Array<{ dir: Axis; lo: number; hi: number; cols: Placed[] }> {
  if (g.kind === 'strip' && g.axis) { const W = g.axis === 'x' ? a.L : a.B; return [{ dir: g.axis, lo: -W / 2, hi: W / 2, cols: [...cols] }]; }
  return (['x', 'y'] as const).flatMap((dir) => bandsAlong(cols, dir, dir === 'x' ? a.L : a.B).filter((b) => b.cols.length).map((b) => ({ dir, ...b })));
}

function spanOf(cols: readonly Placed[], dir: Axis, S: number): { span: number; overhang: number } {
  const xs = cols.map((c) => (dir === 'x' ? c.x : c.y)).sort((p, q) => p - q);
  let span = 0;
  for (let i = 1; i < xs.length; i++) span = Math.max(span, xs[i]! - xs[i - 1]!);
  return { span, overhang: xs.length ? Math.max(xs[0]! + S / 2, S / 2 - xs[xs.length - 1]!) : 0 };
}

/** A group's top bar centre above the base, m: the longer direction outermost under the top cover, the other under it. */
export function topLayerZ(a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'tops'>, cover: number, dir: Axis, dia: number): number {
  const outer: Axis = a.B >= a.L ? 'x' : 'y', outerDia = (a.tops?.[outer]?.dia ?? 0) / 1000, db = dia / 1000;
  return a.h - cover - (outer === dir || !outerDia ? db / 2 : outerDia + db / 2);
}

const NOTHING: FootingAction = { combo: '', N: 0, Mx: 0, My: 0, Vx: 0, Vy: 0 };
/** What the base and its fill weigh, kN, and with the drops, each at its place. */
function groupWeight(g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'punching'>): BaseWeight & { base: number } {
  const base = baseWeight(a.B, a.L, a.h, leverOf(g.members[0]!, a.h), g.members[0]!.soil?.unitWeight ?? ASSUMED_FILL_WEIGHT);
  const d = atBase(withLoads(NOTHING, dropWeights(g, a), balancedAxisOf(g)), centred(a), 0);
  return { base, N: base + d.N, my: d.my, mx: d.mx };
}

interface GroupCombo { name: string; N: number; dead: Pick<FootingAction, 'dead'>; /** The resultant with the straps' pulls; null where a column gives no axial force. */ at: FootingAction | null; pulls: number[]; standing: StandingReading | null }

/** Each factored combination as the whole foundation sees it, and where its resultant falls on it. */
function groupCombos(g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'punching'>, cols: readonly Placed[], weight: BaseWeight): GroupCombo[] {
  const lever = leverOf(g.members[0]!, a.h), strapped = strappedAcross(g), balanced = balancedAxisOf(g), plan = centred(a);
  return g.members[0]!.combos.map(({ combo: name }) => {
    const pick = (d: FootingDemand) => d.combos.find((x) => x.combo === name);
    const sum = summed(cols, pick, name, balanced);
    const deads = cols.map((p) => pick(p.demand)?.dead).filter((f): f is { least: number; most: number } => f !== undefined);
    const dead = deads.length ? { dead: { least: Math.min(...deads.map((f) => f.least)), most: Math.max(...deads.map((f) => f.most)) } } : {};
    if (!sum || !Number.isFinite(sum.N)) return { name, N: sum?.N ?? NaN, dead, at: null, pulls: [], standing: null };
    const pulls = strapPulls(cols, pick, strapped, lever);
    const at = { ...withPulls(sum, cols, pulls, balanced), ...dead };
    return { name, N: sum.N, dead, at, pulls, standing: standingOf(plan, at, lever, weight) };
  });
}

/** The factored combination that comes nearest to leaving a foundation of this size (`standingOf`). */
export const groupStanding = (g: FootingGroup, a: Pick<FootingAdopted, 'B' | 'L' | 'h' | 'ex' | 'ey' | 'punching'>): StandingReading | null =>
  worstStanding(groupCombos(g, a, placeMembers(g, a), groupWeight(g, a)).map((k) => k.standing));

export function analyseGroup(g: FootingGroup, c: FootingContext, a: FootingAdopted, code: FootingRowCode): GroupAnalysis {
  const ref = g.members[0]!, cr = critOf(c);
  const lever = leverOf(ref, a.h), stub = lever - a.h;
  const layers = layersOf(a, c.cover);
  const cols = placeMembers(g, a);
  const plan = centred(a);
  const tied = tiedAxisOf(g), strapped = strappedAcross(g);
  const prov = slabProvisions(EDITION, c.fy, a.h);
  const sb = groupBearing(g, a);
  const bearing = sb ? bearingReading(sb, ref.soil) : null;
  const dOf = (dir: Axis) => (dir === 'x' ? layers.dx : layers.dy);
  const bands = stripsOf(g, cols, a);
  const read = bands.map(() => ({ mBottom: 0, mTop: 0, vu: 0 }));
  const across = g.kind === 'strip' && g.axis ? other(g.axis) : null;
  const W = across === 'x' ? a.B : a.L;
  const reach = across ? reachesAlong(cols.map((p) => (across === 'x' ? p.y : p.x)), across === 'x' ? a.L : a.B) : [];
  const bandWorst = cols.map(() => UNLOADED), pu = cols.map(() => 0);
  const cases: PunchingCase[][] = cols.map(() => []);
  const perCombo: GroupAnalysis['combos'] = [];
  const comboReads: Array<{ strips: Array<{ mBottom: number; mTop: number; vu: number }>; bands: BandReading[] }> = [];
  const tieForce = cols.map(() => ({ max: 0, byCombo: {} as Record<string, number> }));
  const weight = groupWeight(g, a), combined = groupCombos(g, a, cols, weight);
  for (const { name, N, at, pulls, standing: whole } of combined) {
    if (!at || (!(N > 0) && !leanOf(plan, at, lever, weight))) continue;
    const f = factoredField(plan, at, lever, weight), ownWeight = weightFactor(at) * weight.base / (a.B * a.L), lean = stands(whole) ? leanOf(plan, at, lever, weight) : null;
    const acts = cols.map((p) => p.demand.combos.find((x) => x.combo === name)!);
    const loads = cols.map((p, i): OtherLoad => ({ name: p.demand.name, area: columnRect(columnPlan(a, p)), a: tied ? tiedAction(acts[i]!, tied, tied === 'x' ? p.x : p.y) : acts[i]! }));
    const own: (typeof comboReads)[number] = { strips: [], bands: cols.map(() => UNLOADED) };
    bands.forEach((b, i) => {
      const placed = b.cols.map((p) => { const j = cols.indexOf(p), q = acts[j]!; return { ...p, N: q.N + pulls[j]!, w: b.dir === 'x' ? q.My + lever * q.Vx : -(q.Mx - lever * q.Vy) }; });
      const r = bandReading(a, b.dir, b.lo, b.hi, placed, dOf(b.dir), ownWeight, lean && lean[b.dir]);
      const o = read[i]!;
      own.strips.push({ mBottom: r.mBottom, mTop: r.mTop, vu: r.vu });
      o.mBottom = Math.max(o.mBottom, r.mBottom); o.mTop = Math.max(o.mTop, r.mTop); o.vu = Math.max(o.vu, r.vu);
    });
    cols.forEach((p, i) => {
      const q = acts[i]!;
      pu[i] = Math.max(pu[i]!, q.N);
      if (across) {
        const t = across === 'x' ? p.x : p.y;
        own.bands[i] = bandAcross(q.N + pulls[i]!, transverseMoment(q, t, across, lever, pulls[i]!), W, t, (across === 'x' ? p.b : p.h) / 2, dOf(across), ownWeight * W * reach[i]!, lean && lean[across]);
        bandWorst[i] = worseOf(bandWorst[i]!, own.bands[i]!);
      }
      if (p.demand.column) cases[i]!.push({ f, a: loads[i]!.a, combo: name, ...(cols.length > 1 ? { others: loads.filter((_, j) => j !== i) } : {}) });
      if (tied) {
        const H = p.demand.column!.storey! + lever, e = Math.abs(tied === 'x' ? p.x : p.y);
        const w = tied === 'x' ? q.My + lever * q.Vx : q.Mx - lever * q.Vy;
        const T = (q.N * e + Math.abs(w)) / H;
        tieForce[i]!.byCombo[name] = T; tieForce[i]!.max = Math.max(tieForce[i]!.max, T);
      }
    });
    perCombo.push({ combo: name, N: at.N, mx: at.Mx, my: at.My, qMax: f.qMax, ratio: whole?.ratio ?? 0 });
    comboReads.push(own);
  }
  const sites: PunchingSite[] = cols.map((p) => {
    const gaps = cols.filter((o) => o !== p).map((o) => Math.max(Math.abs(o.x - p.x) - (o.b + p.b) / 2, Math.abs(o.y - p.y) - (o.h + p.h) / 2));
    return { plan: columnPlan(a, p), d: layers.d, stub, fc: c.fc, fy: c.fy, h: a.h, cover: c.cover, reach: Math.max(0, Math.min(MAX_REACH, ...gaps.map((x) => x - REACH_GAP))), held: !!strapped };
  });
  const punching: Array<GroupColumn['punching']> = cols.map((p, i) => {
    const pr = punchingReading(cases[i]!, sites[i]!, a.punching?.[p.demand.key]);
    return pr ? { vu: pr.vu, phiVc: pr.phiVc, utilization: pr.utilization, bo: pr.bo, position: pr.position, combo: pr.combo, sectionChecked: pr.sectionChecked, sections: pr.sections, ...(pr.fix ? { fix: pr.fix } : {}), ...(pr.vs !== undefined ? { vs: pr.vs, ceiling: pr.ceiling, peak: pr.peak, legs: pr.legs } : {}) } : null;
  });
  const strip = stripReading(c, a.h, code), { asOf, capOf, vcOf } = strip;
  const flat = { B: a.B, L: a.L, ex: 0, ey: 0 };
  const perM = (m: FootingAdopted['x'] | undefined, dir: Axis) => (m && m.dia > 0 ? meshArea(dir, flat, { dia: m.dia, spacing: m.spacing }, c.cover).area / (dir === 'x' ? a.L : a.B) : 0);
  const bottomPerM = { x: perM(a.x, 'x'), y: perM(a.y, 'y') }, topPerM = { x: perM(a.tops?.x, 'x'), y: perM(a.tops?.y, 'y') };
  const E = groupModulus(c.fc), ks = ref.soil?.subgrade ?? null;
  const strips: GroupStrip[] = bands.map((b, i) => {
    const r = read[i]!, width = b.hi - b.lo, d = dOf(b.dir), S = b.dir === 'x' ? a.B : a.L;
    const dTop = topLayerZ(a, c.cover, b.dir, a.tops?.[b.dir]?.dia ?? 12);
    const asB = bottomPerM[b.dir] * width + extraIn(a, c.cover, b.dir, 'bottom', b.lo, b.hi), asT = topPerM[b.dir] * width + extraIn(a, c.cover, b.dir, 'top', b.lo, b.hi);
    const inStrip = (m: FootingAdopted['x'] | undefined) => (m && m.dia > 0 ? meshSpan(b.dir, flat, { dia: m.dia, spacing: m.spacing }, c.cover).positions.filter((q) => q >= b.lo - 1e-9 && q <= b.hi + 1e-9).length * barArea(m.dia) : 0);
    const pB = inStrip(b.dir === 'x' ? a.x : a.y) + extraIn(a, c.cover, b.dir, 'bottom', b.lo, b.hi), pT = inStrip(a.tops?.[b.dir]) + extraIn(a, c.cover, b.dir, 'top', b.lo, b.hi);
    const { span, overhang } = spanOf(b.cols, b.dir, S);
    const Lo = ks ? characteristicLength(E, a.h, ks) : null;
    const rigid = Lo ? span <= cr.footingRigidLength * Lo + 1e-9 && overhang <= (cr.footingRigidLength / 2) * Lo + 1e-9 : null;
    const out: GroupStrip = {
      dir: b.dir, at: (b.lo + b.hi) / 2, width, columns: b.cols.map((p) => p.demand.name), mBottom: r.mBottom, mTop: r.mTop, vu: r.vu, d,
      asBottom: asOf(r.mBottom, width, d), asTop: asOf(r.mTop, width, dTop), asBottomProvided: asB, asTopProvided: asT,
      phiMnBottom: capOf(asB, width, d), phiMnTop: capOf(asT, width, dTop), phiVc: vcOf(asB, width, d), placed: { phiMnBottom: capOf(pB, width, d), phiMnTop: capOf(pT, width, dTop), phiVc: vcOf(pB, width, d) }, span, overhang, Lo, rigid,
    };
    if (rigid === false && ks) out.winkler = winklerOf(b, a, c, lever, E, ks, strapped);
    if (out.winkler) {
      out.mBottom = Math.max(out.mBottom, out.winkler.mBottom); out.mTop = Math.max(out.mTop, out.winkler.mTop); out.vu = Math.max(out.vu, out.winkler.vu);
      out.asBottom = asOf(out.mBottom, width, d); out.asTop = asOf(out.mTop, width, dTop);
    }
    return out;
  });
  const bandList = across ? cols.map((p, i) => {
    const width = Math.min(g.axis === 'x' ? a.B : a.L, (g.axis === 'x' ? p.b : p.h) + dOf(across)), dens = bottomPerM[across], w = bandWorst[i]!, over = a.tops?.[across];
    const asReq = Math.max(asOf(w.mu, width, dOf(across)), prov.AsMin * width), asProvided = dens * width;
    return { column: p.demand.name, width, mu: w.mu, vu: w.vu, asReq, asProvided, phiMn: capOf(asProvided, width, dOf(across)), phiVc: vcOf(asProvided, width, dOf(across)), lifted: liftedTop(c, code.anchorage, strip, a.h, reach[i]!, topLayerZ(a, c.cover, across, over?.dia || 12), over, topPerM[across] * reach[i]!, w) };
  }) : [];
  perCombo.forEach((k, j) => {
    const own = comboReads[j]!;
    const punch = cols.map((p, i) => { const one = cases[i]!.filter((x) => x.combo === k.combo); return one.length ? punchingReading(one, sites[i]!, a.punching?.[p.demand.key])?.utilization ?? 0 : 0; });
    k.ratio = Math.max(k.ratio, ...punch, ...stripBandRatios(own, { strips, bands: bandList }));
  });
  const need = { bottom: { x: 0, y: 0 }, top: { x: 0, y: 0 } };
  for (const s of strips) {
    const full = s.dir === 'x' ? a.L : a.B;
    need.bottom[s.dir] = Math.max(need.bottom[s.dir], (s.asBottom / s.width) * full);
    need.top[s.dir] = Math.max(need.top[s.dir], (s.asTop / s.width) * full);
  }
  bandList.forEach((b, i) => { if (Math.max(b.lifted.mu, b.lifted.vu) > LIFTS) need.top[across!] = Math.max(need.top[across!], (b.lifted.asReq / reach[i]!) * (across === 'x' ? a.L : a.B)); });
  for (const b of bandList) need.bottom[across!] = Math.max(need.bottom[across!], (b.asReq / b.width) * (across === 'x' ? a.L : a.B));
  const minOf = (dir: Axis) => prov.AsMin * (dir === 'x' ? a.L : a.B);
  const all = (dir: Axis) => extraIn(a, c.cover, dir, 'bottom', -Infinity, Infinity) + extraIn(a, c.cover, dir, 'top', -Infinity, Infinity);
  const minSteel = { x: minOf('x'), y: minOf('y'), xProvided: (bottomPerM.x + topPerM.x) * a.L + all('x'), yProvided: (bottomPerM.y + topPerM.y) * a.B + all('y') };
  const an = code.anchorage;
  const dia = Math.max(a.x.dia, a.y.dia, a.tops?.x?.dia ?? 0, a.tops?.y?.dia ?? 0, ...(a.extra ?? []).map((e) => e.mesh.dia));
  const ld = an && dia > 0 ? an.ldh({ fc: c.fc, fy: c.fy }, dia) : 0;
  const available = groupRoom(cols, a, c.cover);
  const tall = an && dia > 0 ? hookOver(an, dia, a.h, c.cover) : undefined;
  const anchorage = { ld, available, ok: !an || (ld <= available + 1e-9 && !tall), ...(tall ? { tall } : {}) };
  const columns: GroupColumn[] = cols.map((p, i) => {
    const bs = bearingStrength({ ...plan, xc: p.x, yc: p.y, b: p.b, h: p.h, ...(p.demand.column?.area ? { area: p.demand.column.area } : {}) }, c.members?.[p.demand.key]?.columnFc ?? c.fc, c.fc);
    const phiBn = Math.min(bs.column, bs.footing);
    const dw = a.columns?.[p.demand.key];
    const dowels: GroupColumn['dowels'] = p.demand.column
      ? columnDowels({ column: p.demand.column, b: p.b, h: p.h }, dw, c.members?.[p.demand.key]?.columnBars, c.members?.[p.demand.key]?.columnFc ?? c.fc, pu[i]!, phiBn, c, code, a, leverOf(p.demand, a.h), c.cover)
      : null;
    return { key: p.demand.key, name: p.demand.name, x: p.x, y: p.y, b: p.b, h: p.h, N: p.demand.service?.N ?? 0, punching: punching[i]!, bearing: { pu: pu[i]!, phiBn }, dowels, anchor: p.anchor };
  });
  const ties: GroupTie[] = tied ? cols.map((p, i) => {
    const lim = tieLimits(cr), H = p.demand.column!.storey! + lever, e = Math.abs(tied === 'x' ? p.x : p.y);
    const Ns = tieFrictionNormal(p.demand.service), N = Math.abs(p.demand.service?.N ?? 0), sw = p.demand.service ? (tied === 'x' ? p.demand.service.My + lever * p.demand.service.Vx : p.demand.service.Mx - lever * p.demand.service.Vy) : 0;
    const Ts = (N * e + Math.abs(sw)) / H;
    const bars = tieBars(tieForce[i]!.max, c.fy, c.diameters, 0, cr.footingTieMinBars);
    const b = tieWidth(c.cover, bars, cr.footingTieMinWidth);
    return { column: p.demand.name, axis: tied, H, Tu: tieForce[i]!.max, ...bars, e, Ns, Ts, b, h: cr.footingTieMinDepth, mu: lim.mu, byCombo: tieForce[i]!.byCombo, stretch: null };
  }) : [];
  const straps = strapped ? stripStraps(cols, strapped, lever, a, ref.combos.map((x) => x.combo)) : [];
  return { layers, lever, cols, bearing, strips, bands: bandList, columns, ties, straps, need, minSteel, anchorage, sMax: footingSpacing(c, a.h).s, combos: perCombo, punching: cols.map((_, i) => ({ cases: cases[i]!, site: sites[i]! })),
    uplift: upliftOf(combined.map((k) => ({ combo: k.name, N: k.N, ...k.dead })), weight.N), standing: worstStanding(combined.map((k) => k.standing)) };
}

function winklerOf(b: { dir: Axis; lo: number; hi: number; cols: Placed[] }, a: FootingAdopted, c: FootingContext, lever: number, E: number, ks: number, strapped: Axis | undefined): GroupStrip['winkler'] {
  const S = b.dir === 'x' ? a.B : a.L, width = b.hi - b.lo, EI = E * width * a.h ** 3 / 12, cr = critOf(c);
  const weight = CONCRETE_WEIGHT * a.h;
  const run = (pick: (d: FootingDemand) => FootingAction | null | undefined) => {
    const pulls = strapPulls(b.cols, pick, strapped, lever);
    const loads = b.cols.map((p, i) => { const q = pick(p.demand); return q ? { s: (b.dir === 'x' ? p.x : p.y) + S / 2, P: q.N + pulls[i]!, M: b.dir === 'x' ? q.My + lever * q.Vx : -(q.Mx - lever * q.Vy) } : null; });
    return loads.every(Boolean) ? winklerStrip({ S, b: width, EI, ks, ends: cr.footingWinklerEnds, loads: loads as never, preload: weight }) : null;
  };
  const s = run((d) => d.service);
  if (!s) return undefined;
  let mBottom = 0, mTop = 0, vu = 0, settled = s.settled;
  for (const name of new Set(b.cols.flatMap((p) => p.demand.combos.map((x) => x.combo)))) {
    const r = run((d) => d.combos.find((x) => x.combo === name));
    if (!r) return undefined;
    settled &&= r.settled;
    const ends = r.Mends.flat();
    mBottom = Math.max(mBottom, ...ends); mTop = Math.max(mTop, ...ends.map((m) => -m)); vu = Math.max(vu, ...r.V.map(Math.abs));
  }
  const out = { y: Math.max(...s.y), q: Math.max(...s.q) + weight, mBottom, mTop, vu };
  return Object.values(out).every(Number.isFinite) ? { ...out, settled } : undefined;
}

type StripBandDemand = { strips: readonly { mBottom: number; mTop: number; vu: number }[]; bands: readonly Omit<BandReading, 'room'>[] };
type StripBandCapacity = { strips: readonly { phiMnBottom: number; phiMnTop: number; phiVc: number }[]; bands: readonly { phiMn: number; phiVc: number; lifted: LiftedTop }[] };

export const stripBandRatios = (own: StripBandDemand, cap: StripBandCapacity): number[] => [
  ...cap.strips.flatMap((st, i) => { const o = own.strips[i]!; return [ratioOf(o.mBottom, st.phiMnBottom), ratioOf(o.mTop, st.phiMnTop), ratioOf(o.vu, st.phiVc)]; }),
  ...cap.bands.flatMap((b, i) => [ratioOf(own.bands[i]!.mu, b.phiMn), ...liftedRatios(b.lifted, own.bands[i]!), ratioOf(own.bands[i]!.vu, b.phiVc)]),
];

/** Its bars anchored past the end columns, and the top bars of each band past every face that lifts. */
export const groupAnchored = (r: GroupAnalysis): boolean => r.anchorage.ok && r.bands.every((b) => b.lifted.anchorage.ok);

/** What the thickness has to hold: shear in every strip and band, punching at every column (unless `punching` is false), d ≥ 150 mm and the dowels' anchorage. */
export const groupThicknessHolds = (r: GroupAnalysis, punching = true): boolean =>
  r.strips.every((s) => s.vu <= s.phiVc + 1e-9) && r.bands.every((b) => b.vu <= b.phiVc + 1e-9 && liftedHolds(b.lifted))
  && (!punching || r.columns.every((k) => !k.punching || k.punching.utilization <= 1 + 1e-9))
  && Math.min(r.layers.dx, r.layers.dy) >= MIN_D - 1e-9
  && r.columns.every((k) => !k.dowels || Math.max(k.dowels.ldc, k.dowels.ldh) <= k.dowels.available + 1e-9);

