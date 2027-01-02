import { slabProvisions } from '../engine/codes/argentina/losas';
import { minClearSpacingColumn } from '../codes/cirsoc201/spacing';
import { pileCapacity, pileCentres } from '../model/foundation/piles';
import { barArea, roundDown } from './bars';
import { DEFAULT_AGGREGATE_MM } from './types';
import { critOf } from './criteria';
import { shiftAt } from './footing-balance';
import { columnDowels, footingSpacing, foundingOf, layersOf, leverOf, stripReading, type ColumnDowelReading, type FootingRowCode } from './footing-design';
import { capShear, widestGap } from './pile-cap-shear';
import { bearingStrength, ceilTo, CONCRETE_WEIGHT, punched, r3, type Rect } from './footing-mechanics';
import { barPitch, hookOver, meshArea, meshSpan, proposeLayer } from './footing-mesh';
import { criticalSections, plainVc, positionOfSides, sectionsTold, sectionStress, worstSection, type CriticalSection } from './footing-critical';
import type { CapPiles, CapResult, FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingDirection, FootingLayers, FootingMesh, PileSpec } from './footing-types';
import { columnDowelSet } from './footing-types';

/** The pile heads stand this far into the cap, m, over the part cut off them. */
export const PILE_EMBED = 0.1;
/** The cap's bottom bars sit on the pile heads: their cover over the cap's underside, m. */
export const capCover = (cover: number): number => Math.max(cover, PILE_EMBED + 0.025);
/** A pile's own clear cover to its hoops, m. */
export const PILE_COVER = 0.075;
/** The factor on the cap's own weight in the factored pile loads. */
const CAP_WEIGHT_FACTOR = 1.2;
const CAP_WEIGHT_UPLIFT = 0.9;
const STEP_H = 0.05, MAX_H = 3;
const PILE_BARS = [12, 16, 20, 25];
/** A hooked bottom bar rises about this many of its diameters over its axis: its bend and the hook's leg, which must stay under the cap's top cover. */
const HOOK_RISE = 17;
type Axis = 'x' | 'y';
type P2 = [number, number];

/** A column on the cap, m from the first column's axis, with its demand. */
export interface CapColumn { demand: FootingDemand; x: number; y: number; b: number; h: number }

export const capColumns = (d: FootingDemand): CapColumn[] => [
  { demand: d, x: 0, y: 0, b: d.column?.b ?? 0, h: d.column?.h ?? 0 },
  ...(d.carried ? [{ demand: d.carried, x: d.carried.at.x - d.at.x, y: d.carried.at.y - d.at.y, b: d.carried.column?.b ?? 0, h: d.carried.column?.h ?? 0 }] : []),
];

/** The first of `pilePatterns` for exactly `n` piles under a square footprint; throws for a count none lays. */
export function pilePattern(n: number, s: number, along: Axis): P2[] {
  const p = pilePatterns(n, s, along)[0];
  if (!p) throw new Error(`no pattern lays ${n} piles`);
  return p;
}

const classic = (n: number, s: number, along: Axis): P2[] => {
  const c = pileCentres({ count: n, spacing: s });
  return along === 'x' ? c : c.map(([x, y]) => [y, x]);
};

const grid = (rows: number, cols: number, s: number, along: Axis): P2[] => {
  const out: P2[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) out.push([(j - (cols - 1) / 2) * s, (i - (rows - 1) / 2) * s]);
  return along === 'x' ? out : out.map(([x, y]) => [y, x]);
};

/**
 * Every pattern of `n` piles worth trying under a footprint `aspect` times longer along `along`
 * than across: the classic two, three and four, five in a quincunx, full grids whose rows keep
 * near the footprint's proportion, and one line under a long wall. None for a count no such grid makes.
 */
export function pilePatterns(n: number, s: number, along: Axis, aspect = 1): P2[][] {
  const out: P2[][] = [];
  if (n <= 4) out.push(classic(n, s, along));
  if (n === 5) { const k = s / Math.SQRT2; out.push([[-k, -k], [k, -k], [0, 0], [-k, k], [k, k]]); }
  const want = Math.min(4, Math.max(1, aspect));
  for (let rows = 2; rows * rows <= n; rows++) {
    const cols = n / rows;
    if (!Number.isInteger(cols) || (n <= 4 && rows * cols === 4)) continue;
    if (cols / rows <= 2 * want + 1e-9 && cols / rows >= want / 2 - 1e-9) out.push(grid(rows, cols, s, along));
  }
  if (n >= 3 && want >= 2.5 && n <= 2 * want + 1) out.push(grid(1, n, s, along));
  return out;
}
const COUNTS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24, 25, 30, 36];

/** How the cap's offset at a property line is taken: by a strap to the cap inward, by a tie at the first floor, or by the piles themselves. */
export interface CapBalance { axis: Axis; sign: number; kind: 'strap' | 'tie' | 'piles'; L?: number }

export function capBalance(d: FootingDemand): CapBalance[] {
  if (d.carried || !d.edge) return [];
  return (['x', 'y'] as const).flatMap((axis): CapBalance[] => {
    const sign = d.edge!.anchor[axis === 'x' ? 0 : 1];
    if (!sign) return [];
    const partner = d.edge!.partners.find((p) => p.axis === axis);
    if (d.edge!.balance === 'strap' && partner) return [{ axis, sign, kind: 'strap', L: partner.L }];
    return [{ axis, sign, kind: 'piles' }];
  });
}

/** The property lines a cap is held at along axis `k`, m in the columns' frame: each anchored column's outer face. */
export function heldLines(cols: readonly CapColumn[], k: 0 | 1): { lo: number | null; hi: number | null } {
  const half = (c: CapColumn) => (k === 0 ? c.b : c.h) / 2, pos = (c: CapColumn) => (k === 0 ? c.x : c.y);
  const lo = cols.filter((c) => (c.demand.edge?.anchor[k] ?? 0) < 0).map((c) => pos(c) - half(c));
  const hi = cols.filter((c) => (c.demand.edge?.anchor[k] ?? 0) > 0).map((c) => pos(c) + half(c));
  return { lo: lo.length ? Math.min(...lo) : null, hi: hi.length ? Math.max(...hi) : null };
}

/** How far a pile's axis stays off a property line, m: the criterion's clearance, and never less than its radius and 10 cm. */
export const pileLineKeep = (D: number, clear: number): number => Math.max(clear, D / 2 + 0.1);

/** The least distance from a pile's axis to a line the cap is held at, m, inward positive; null with no held line. */
export function pileLineClearance(cols: readonly CapColumn[], piles: readonly P2[]): number | null {
  let least: number | null = null;
  for (const k of [0, 1] as const) {
    const l = heldLines(cols, k);
    for (const p of piles) {
      if (l.lo !== null) least = Math.min(least ?? Infinity, p[k] - l.lo);
      if (l.hi !== null) least = Math.min(least ?? Infinity, l.hi - p[k]);
    }
  }
  return least;
}

/** The cap's plan and its piles, m: the piles at the columns' resultant, kept `clear` off a line the cap is held at, the cap an edge distance past them and past the columns, its side at the line flush with the column. `least` is the size it never goes under: it grows evenly, or away from the line. */
export function capPlan(cols: readonly CapColumn[], pattern: readonly P2[], spec: Pick<PileSpec, 'diameter'>, clear: number, past = 0, least?: Pick<FootingAdopted, 'B' | 'L'>): Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'> & { piles: P2[]; fits: boolean } {
  const N = cols.reduce((t, c) => t + Math.max(0, c.demand.service?.N ?? 0), 0) || 1;
  const g: P2 = [cols.reduce((t, c) => t + Math.max(0, c.demand.service?.N ?? 0) * c.x, 0) / N, cols.reduce((t, c) => t + Math.max(0, c.demand.service?.N ?? 0) * c.y, 0) / N];
  const D = spec.diameter, edge = Math.max(D, D / 2 + 0.15, D / 2 + past), keep = pileLineKeep(D, clear);
  const piles = pattern.map(([x, y]) => [x + g[0], y + g[1]] as P2);
  const ext = { x: { lo: 0, hi: 0 }, y: { lo: 0, hi: 0 } };
  let fits = true;
  for (const k of [0, 1] as const) {
    const l = heldLines(cols, k), ps = piles.map((p) => p[k]);
    const from = l.lo !== null ? l.lo + keep - Math.min(...ps) : -Infinity, most = l.hi !== null ? l.hi - keep - Math.max(...ps) : Infinity;
    if (from > most + 1e-9) fits = false;
    const shift = from > most ? (from + most) / 2 : Math.min(Math.max(0, from), most);
    piles.forEach((p) => { p[k] += shift; });
    const half = (c: CapColumn) => (k === 0 ? c.b : c.h) / 2, pos = (c: CapColumn) => (k === 0 ? c.x : c.y);
    let lo = Math.min(...piles.map((p) => p[k] - edge), ...cols.map((c) => pos(c) - half(c) - 0.1));
    let hi = Math.max(...piles.map((p) => p[k] + edge), ...cols.map((c) => pos(c) + half(c) + 0.1));
    if (l.lo !== null) lo = l.lo;
    if (l.hi !== null) hi = l.hi;
    const len = l.lo !== null && l.hi !== null ? hi - lo : ceilTo(hi - lo);
    if (l.hi !== null && l.lo === null) lo = hi - len; else hi = lo + len;
    const more = Math.max(0, (least ? (k === 0 ? least.B : least.L) : 0) - (hi - lo));
    if (l.lo === null) lo -= l.hi === null ? more / 2 : more;
    if (l.hi === null) hi += l.lo === null ? more / 2 : more;
    ext[k === 0 ? 'x' : 'y'] = { lo, hi };
  }
  const cx = (ext.x.lo + ext.x.hi) / 2, cy = (ext.y.lo + ext.y.hi) / 2;
  return { B: r3(ext.x.hi - ext.x.lo), L: r3(ext.y.hi - ext.y.lo), ex: r3(cx), ey: r3(cy), piles: piles.map(([x, y]) => [r3(x - cx), r3(y - cy)] as P2), fits };
}

/** Where each column stands from the cap's centroid. */
const placed = (cols: readonly CapColumn[], a: Pick<FootingAdopted, 'ex' | 'ey'>) => cols.map((c) => ({ ...c, x: c.x - a.ex, y: c.y - a.ey }));

/**
 * Each pile's load from one combination on a rigid cap (GA §8.3): the columns' loads and the
 * cap's weight over the piles' centroid, and their moments about it over Σx² and Σy². Along an
 * axis a strap balances, the offset and the column's moment are the structure's, and the strap
 * adds its end force V = (P·e + |w|)/(L − e). `unheld` is the moment about an axis the piles
 * stand in one line along, which they cannot take.
 */
export function pileLoads(cols: ReadonlyArray<CapColumn>, acts: ReadonlyArray<FootingAction | undefined>, piles: readonly P2[], weight: number, balance: readonly CapBalance[], lever: number): { R: number[]; V: number; unheld: number; straps: Partial<Record<Axis, number>> } {
  const n = piles.length, gx = piles.reduce((t, p) => t + p[0], 0) / n, gy = piles.reduce((t, p) => t + p[1], 0) / n;
  let N = weight, Sx = -weight * gx, Sy = -weight * gy, V = 0;
  cols.forEach((c, i) => {
    const q = acts[i];
    if (!q) return;
    const w = shiftAt(q, lever);
    N += q.N; Sx += q.N * (c.x - gx) + w.x; Sy += q.N * (c.y - gy) + w.y;
  });
  const straps: Partial<Record<Axis, number>> = {};
  for (const b of balance) {
    const q = acts[0];
    if (!q || b.kind === 'piles') continue;
    if (b.axis === 'x') Sx = -weight * gx; else Sy = -weight * gy;
    if (b.kind === 'strap') { const v = strapForce(q, cols[0]!, [gx, gy], b, lever); straps[b.axis] = v; V += v; N += v; }
  }
  const { a, b, unheld } = groupMoments(piles.map((p) => [p[0] - gx, p[1] - gy] as P2), Sx, Sy);
  return { R: piles.map((p) => N / n + a * (p[0] - gx) + b * (p[1] - gy)), V, unheld, straps };
}

/** The column's offset from the piles' centroid `g` toward the line, m, and the force the strap takes from one action, kN: signed, positive where it pulls its partner up and loads the cap's piles, from the column's load and moment about the piles together. */
export function strapForce(q: FootingAction, col: Pick<CapColumn, 'x' | 'y'>, g: P2, b: CapBalance, lever: number): number {
  const k = b.axis === 'x' ? 0 : 1, w = shiftAt(q, lever), off = (k === 0 ? col.x : col.y) - g[k];
  return (b.sign * (q.N * off + (k === 0 ? w.x : w.y))) / Math.max(0.1, (b.L ?? 0) - Math.abs(off));
}

/** The linear pile-load field a + b that a group about its centroid takes for the moments Sx = ΣR·x and Sy = ΣR·y, Σxy included; `unheld` is the moment about the axis the piles stand in one line along, or all of it on a single pile. */
export function groupMoments(at: readonly P2[], Sx: number, Sy: number): { a: number; b: number; unheld: number } {
  const sxx = at.reduce((t, p) => t + p[0] ** 2, 0), syy = at.reduce((t, p) => t + p[1] ** 2, 0), sxy = at.reduce((t, p) => t + p[0] * p[1], 0);
  const trace = sxx + syy, det = sxx * syy - sxy * sxy;
  if (trace <= 1e-9) return { a: 0, b: 0, unheld: Math.hypot(Sx, Sy) };
  if (det > 1e-9 * trace * trace) return { a: (Sx * syy - Sy * sxy) / det, b: (Sy * sxx - Sx * sxy) / det, unheld: 0 };
  const len = sxx >= syy ? Math.hypot(sxx, sxy) : Math.hypot(sxy, syy), ux = (sxx >= syy ? sxx : sxy) / len, uy = (sxx >= syy ? sxy : syy) / len;
  const held = (Sx * ux + Sy * uy) / trace;
  return { a: held * ux, b: held * uy, unheld: Math.abs(Sx * uy - Sy * ux) };
}

/** The mesh of a deep cap, spread over it, carries at least this share of its ties' steel; the rest is in bands over the piles. */
export const CAP_SECONDARY = 0.25;

/** The lines of piles the bars along `dir` cross over, m across from the cap's centroid: each holding two piles or more. */
export function bandLines(piles: readonly P2[], dir: Axis): number[] {
  const across = (p: P2) => Math.round(p[dir === 'x' ? 1 : 0] * 1000);
  const by = new Map<number, number>();
  for (const p of piles) by.set(across(p), (by.get(across(p)) ?? 0) + 1);
  return [...by].filter(([, n]) => n >= 2).map(([k]) => k / 1000).sort((p, q) => p - q);
}

/** A band's width over a line of piles, m: the pile's diameter and twice the height of the bars' axis over the pile heads. */
export const bandWidth = (D: number, cover: number, dia: number): number => D + 2 * Math.max(0, capCover(cover) + dia / 2000 - PILE_EMBED);

/** The share of a pile's reaction on the far side of a section at signed distance `t` past it (§13.4.6.7): all of it a half diameter past, none a half diameter short, linear between. */
/**
 * What acts on a cap beyond the cut at `s` along `dir` (`side` the way beyond), as the free body there
 * takes it: the piles' share, the columns' loads and couples, and the cap's factored weight, `S`
 * its length along `dir` about its centre; v upward, kN, and m sagging about the cut, kN·m.
 */
export function capCut(dir: Axis, s: number, side: 1 | -1, k: { R: readonly number[]; acts: readonly FootingAction[]; w: number }, piles: readonly P2[], cols: readonly CapColumn[], D: number, S: number, lever: number): { v: number; m: number } {
  const at = (p: P2 | { x: number; y: number }) => (Array.isArray(p) ? p[dir === 'x' ? 0 : 1] : dir === 'x' ? p.x : p.y);
  const arm = (x: number) => side * (x - s), len = Math.max(0, Math.min(S, S / 2 - side * s)), w = (k.w * len) / S;
  let v = -w, m = -w * len / 2;
  piles.forEach((p, i) => { v += k.R[i]! * beyondShare(arm(at(p)), D); if (arm(at(p)) > 0) m += k.R[i]! * arm(at(p)); });
  cols.forEach((c, j) => {
    if (!(arm(at(c)) > 0)) return;
    const q = k.acts[j]!, shift = shiftAt(q, lever);
    v -= q.N; m -= q.N * arm(at(c)) + side * (dir === 'x' ? shift.x : shift.y);
  });
  return { v, m };
}

export const beyondShare = (t: number, D: number): number => Math.max(0, Math.min(1, (t + D / 2) / D));

/** A cap's top face along one axis: the moment that bends it upward, kN·m, the steel it asks and has, cm², and the bars' φMn. */
export interface CapTop { m: number; as: number; provided: number; phiMn: number }

/** The rounding floor of a cap's moments, kN·m: a billionth of the largest moment its columns' actions can put on it, so no moment of the structure's own scale is read as zero. */
export function capMomentNoise(cols: readonly CapColumn[], span: number): number {
  const acts = cols.flatMap((c) => [c.demand.service, ...c.demand.combos]).filter((q): q is FootingAction => !!q);
  return 1e-9 * Math.max(1, ...acts.map((q) => Math.abs(q.N) * span + Math.abs(q.Mx) + Math.abs(q.My)));
}

/**
 * The struts of a deep cap, from the column down to each pile, read at both ends (CIRSOC 201 / ACI 318
 * §13.4.6.6, §23.4): the pile's section and the column's share of it that the pile's load takes, both
 * square to the strut and without the nodes' own depth, which only adds area. βs is 0,75 where the cap
 * meets eq. (23.4.4) without distributed reinforcement and 0,40 where it does not; βc comes from the
 * concrete around each bearing (Table 23.4.3(b)).
 */
export function capStrut(q: { fc: number; d: number; z: number; B: number; L: number; D: number; piles: readonly P2[]; col: Pick<CapColumn, 'x' | 'y' | 'b' | 'h'>; area: number; phi: number; combos: ReadonlyArray<{ N: number; R: readonly number[] }> }): NonNullable<CapResult['stm']>['strut'] {
  const Ap = (Math.PI * q.D * q.D) / 4;
  const angles = q.piles.map((p) => Math.atan2(q.z, Math.max(1e-6, Math.hypot(p[0] - q.col.x, p[1] - q.col.y))));
  const flattest = Math.min(...angles), size = Math.min(1, Math.sqrt(2 / (1 + 0.004 * q.d * 1000)));
  const holdsDiagonal = ([[0, q.col.x, q.L], [1, q.col.y, q.B]] as const).every(([k, at, width]) => ([1, -1] as const).every((sd) => {
    const vu = Math.max(0, ...q.combos.map((c) => q.piles.reduce((t, p, i) => t + (sd * (p[k] - at) > 1e-9 ? Math.max(0, c.R[i]!) : 0), 0)));
    return vu <= q.phi * 0.42 * Math.tan(flattest) * size * Math.sqrt(q.fc) * width * q.d * 1000 + 1e-6;
  }));
  const betaS = holdsDiagonal ? 0.75 : 0.4;
  const confined = (ratio: number) => Math.min(2, Math.max(1, ratio));
  const toEdge = (x: number, y: number) => [q.B / 2 - Math.abs(x), q.L / 2 - Math.abs(y)] as const;
  const [cx, cy] = toEdge(q.col.x, q.col.y), atColumn = confined(Math.min(cx / (q.col.b / 2), cy / (q.col.h / 2)));
  let worst: NonNullable<CapResult['stm']>['strut'] | null = null;
  const read = (at: 'column' | 'pile', stress: number, betaC: number, angle: number) => {
    const capacity = q.phi * 0.85 * betaC * betaS * q.fc;
    if (!worst || stress / capacity > worst.stress / worst.capacity) worst = { stress, capacity, betaS, betaC, theta: (angle * 180) / Math.PI, at };
  };
  q.piles.forEach((p, i) => {
    const sin2 = Math.sin(angles[i]!) ** 2, near = Math.min(...q.piles.filter((o) => o !== p).map((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) / 2), ...toEdge(p[0], p[1]));
    for (const c of q.combos) {
      const load = Math.max(0, c.R[i]!);
      read('pile', load / (Ap * sin2) / 1000, confined(near / (q.D / 2)), angles[i]!);
      if (load > 0) read('column', Math.max(0, c.N) / (q.area * sin2) / 1000, atColumn, angles[i]!);
    }
  });
  return worst ?? { stress: 0, capacity: q.phi * 0.85 * betaS * q.fc, betaS, betaC: 1, theta: (flattest * 180) / Math.PI, at: 'pile' };
}

/** φ of a pile's bars in tension (§21.2.2, tension-controlled). */
export const PILE_TENSION_PHI = 0.9;

export interface CapAnalysis {
  layers: FootingLayers; lever: number; weight: number;
  cols: CapColumn[];
  service: number[]; factored: number[]; byCombo: Array<{ combo: string; R: number[] }>;
  /** A tie was asked at the line: a cap takes its offset on its piles instead. */
  tieAsked: boolean;
  /** The least pile load under the factored combinations, kN: below zero a pile is pulled. */
  leastFactored: number;
  /** The piles pulled in some factored combination, by index: their punching upward through the cap is not checked. */
  pulled: number[];
  /** The largest moment, kN·m, about an axis the piles stand in one line along: what no pile load can take. */
  unheld: number;
  /** The moment, kN·m, under which a reading is rounding (`capMomentNoise`). */
  noise: number;
  x: FootingDirection & { top: CapTop }; y: FootingDirection & { top: CapTop };
  result: CapResult;
  columnPunching: { vu: number; phiVc: number; utilization: number; bo: number; position: 'interior' | 'edge' | 'corner' } | null;
  dowels: ColumnDowelReading | null;
  /** Bearing and dowels under each column that has one, in the order of `cols`. */
  bearing: Array<{ at: string; pu: number; phiBn: number; dowels: ColumnDowelReading | null }>;
  /** The service strap force along each strapped axis, kN, signed as `strapForce`. */
  straps: Partial<Record<Axis, number>>;
  /** The least distance from a pile's axis to a held property line and the clearance it needs, m; null with no held line. */
  lineClear: { least: number; keep: number } | null;
}

/** Every reading of a pile cap with these dimensions, piles and bars (CIRSOC 201 / ACI 318 §13.4, ch. 23). */
export function analyseCap(d: FootingDemand, c: FootingContext, a: FootingAdopted & { piles: CapPiles }, code: FootingRowCode): CapAnalysis {
  const spec = d.piles!, cr = critOf(c), cover = capCover(c.cover);
  const cols = placed(capColumns(d), a), lever = leverOf(d, a.h), stub = lever - a.h;
  const layers = layersOf(a, cover), dd = layers.d, D = spec.diameter, piles = a.piles.at;
  const weight = CONCRETE_WEIGHT * a.B * a.L * a.h;
  const head = Math.max(0, d.at.z - foundingOf(d, a.h));
  const read = spec.strata ? pileCapacity(spec.strata, D, a.piles.length, head) : null, capacity = read ? read.total : spec.capacity;
  const bottom = spec.strata?.reduce((t, s) => t + s.thickness, 0) ?? 0;
  const balance = capBalance(d);
  const sv = pileLoads(cols, cols.map((k) => k.demand.service ?? undefined), piles, weight, balance, lever);
  const weightAt = (q: FootingAction, side: 'least' | 'most') => (q.dead?.[side] ?? (side === 'most' ? CAP_WEIGHT_FACTOR : CAP_WEIGHT_UPLIFT)) * weight;
  const names = d.combos.map((k) => k.combo);
  const byCombo = names.map((n) => ({ combo: n, acts: cols.map((k) => k.demand.combos.find((q) => q.combo === n)) })).filter((k) => k.acts.every(Boolean))
    .map((k) => { const w = weightAt(k.acts[0]!, 'most'); const l = pileLoads(cols, k.acts, piles, w, balance, lever); return { combo: k.combo, acts: k.acts as FootingAction[], R: l.R, unheld: l.unheld, w }; });
  const factored = piles.map((_, i) => Math.max(0, ...byCombo.map((k) => k.R[i]!)));
  const leastLoads = byCombo.map((k) => pileLoads(cols, k.acts, piles, weightAt(k.acts[0]!, 'least'), balance, lever).R);
  const leastFactored = Math.min(...leastLoads.flat());
  const pulled = piles.map((_, i) => i).filter((i) => leastLoads.some((R) => R[i]! < 0));
  const unheld = Math.max(sv.unheld, ...byCombo.map((k) => k.unheld));
  const noise = capMomentNoise(cols, Math.max(a.B, a.L));
  const pull = { service: Math.max(0, -Math.min(...sv.R)), factored: Math.max(0, -leastFactored), shaft: read ? read.shaft : null };
  const phi = 0.75, strength = capShear(code, piles, D), strip = stripReading(c, a.h, strength);
  const around = (at: { x: number; y: number }, b: number, h: number): Rect => ({ x0: at.x - b / 2, x1: at.x + b / 2, y0: at.y - h / 2, y1: at.y + h / 2 });
  /** The sections d/2 past an area of the cap under what punches each, the worst against its strength. */
  type Punches = (s: CriticalSection) => ReturnType<typeof punched>;
  const readAt = (area: Rect, on: Punches) => (s: CriticalSection) => {
    const st = sectionStress(s.sides, dd, on(s));
    return { vu: st.vu, phiVc: phi * strength.size(dd) * plainVc(c.fc, area, s.sides, dd, st.bo), bo: st.bo, sides: s.sides };
  };
  const punchedAt = (area: Rect, on: Punches) => worstSection(criticalSections(area, dd / 2, a.B, a.L).map(readAt(area, on)));
  const punching: CapResult['punching'] = [];
  let columnPunching: CapAnalysis['columnPunching'] = null;
  cols.forEach((col) => {
    const area = around(col, col.b, col.h);
    let worst: (NonNullable<ReturnType<typeof punchedAt>> & { combo: string; on: Punches }) | null = null;
    for (const k of byCombo) {
      const q = k.acts[cols.indexOf(col)]!;
      const on: Punches = ({ rect: r }) => punched(q, stub, col, piles.reduce((t, p, i) => {
        const R = k.R[i]! * (1 - beyondShare(Math.max(r.x0 - p[0], p[0] - r.x1, r.y0 - p[1], p[1] - r.y1), D));
        return { N: t.N + R, x: t.x + R * p[0], y: t.y + R * p[1] };
      }, { N: 0, x: 0, y: 0 }), balance.some((b) => b.kind === 'strap'));
      const s = punchedAt(area, on);
      if (s && (!worst || s.vu / s.phiVc > worst.vu / worst.phiVc)) worst = { ...s, combo: k.combo, on };
    }
    if (!worst) return;
    const { sides, on, ...read } = worst, sections = sectionsTold(area, dd / 2, { B: a.B, L: a.L, xc: col.x, yc: col.y }, readAt(area, on));
    punching.push({ at: col.demand.name, ...read, ...(sections.length > 1 ? { sections } : {}) });
    if (!columnPunching || read.vu / read.phiVc > columnPunching.utilization) columnPunching = { vu: read.vu, phiVc: read.phiVc, utilization: read.vu / read.phiVc, bo: read.bo, position: positionOfSides(sides).position };
  });
  const side = 0.886 * D;
  piles.forEach((p, i) => {
    const at = { x: p[0], y: p[1] }, s = punchedAt(around(at, side, side), () => punched({ N: factored[i]!, Mx: 0, My: 0, Vx: 0, Vy: 0 }, 0, at, { N: 0, x: 0, y: 0 }, false));
    if (s) punching.push({ at: `P${i + 1}`, vu: s.vu, phiVc: s.phiVc, bo: s.bo, combo: '' });
  });
  const farthest = Math.max(...cols.flatMap((col) => piles.map((p) => Math.hypot(p[0] - col.x, p[1] - col.y))));
  const deep = cols.length === 1 && farthest <= 2 * (a.h - PILE_EMBED) + 1e-9;
  const along = (dir: Axis, p: P2 | { x: number; y: number }) => (Array.isArray(p) ? p[dir === 'x' ? 0 : 1] : dir === 'x' ? p.x : p.y);
  const planeShear = (dir: Axis, s: number, side: 1 | -1, k: (typeof byCombo)[number]) => Math.abs(capCut(dir, s, side, k, piles, cols, D, dir === 'x' ? a.B : a.L, lever).v);
  const planeMoment = (dir: Axis, s: number, side: 1 | -1, k: (typeof byCombo)[number]) => capCut(dir, s, side, k, piles, cols, D, dir === 'x' ? a.B : a.L, lever).m;
  const shear: CapResult['shear'] = [];
  const prov = slabProvisions('2025', c.fy, a.h);
  const directions = (['x', 'y'] as const).map((dir) => {
    const W = dir === 'x' ? a.L : a.B, S = dir === 'x' ? a.B : a.L, dD = dir === 'x' ? layers.dx : layers.dy, m = dir === 'x' ? a.x : a.y;
    const faces = cols.flatMap((col) => { const half = (dir === 'x' ? col.b : col.h) / 2, s0 = along(dir, col); return [[s0 + half, 1], [s0 - half, -1]] as Array<[number, 1 | -1]>; });
    const lines = [...new Set(piles.map((p) => along(dir, p)))].flatMap((s) => [[s, 1], [s, -1]] as Array<[number, 1 | -1]>);
    let mu = 0, mTop = 0, vu = 0, at = 0;
    for (const k of byCombo) for (const [s, sd] of lines) mTop = Math.max(mTop, -planeMoment(dir, s, sd, k));
    for (const k of byCombo) for (const [s, sd] of faces) {
      const mm = planeMoment(dir, s, sd, k);
      mu = Math.max(mu, mm); mTop = Math.max(mTop, -mm);
      const sv2 = s + sd * dD;
      if (Math.abs(sv2) < S / 2 - 1e-6) { const v = planeShear(dir, sv2, sd, k); if (v > vu) { vu = v; at = sv2; } }
    }
    const pArea = meshArea(dir, { B: a.B, L: a.L, ex: 0, ey: 0 }, m, cover).area;
    const asFlex = strip.asOf(mu, W, dD);
    const asMin = prov.AsMin * W, phiMn = strip.capOf(pArea, W, dD);
    const phiVc = strip.vcOf(pArea, W, dD);
    if (!deep) shear.push({ dir, at, vu, phiVc });
    const top = a.tops?.[dir], dTop = a.h - c.cover - (dir === 'y' && a.tops?.x ? a.tops.x.dia / 1000 : 0) - (top?.dia ?? 16) / 2000;
    const topArea = top ? meshArea(dir, { B: a.B, L: a.L, ex: 0, ey: 0 }, top, c.cover).area : 0;
    const topSide = { m: mTop, as: mTop > noise ? strip.asOf(mTop, W, dTop) : 0, provided: topArea, phiMn: topArea > 0 ? strip.capOf(topArea, W, dTop) : 0 };
    const reach = (sd: 1 | -1) => {
      const far = piles.filter((p) => cols.some((col) => sd * (along(dir, p) - along(dir, col)) > 1e-9));
      if (!far.length) return Infinity;
      return deep ? Math.min(...far.map((p) => S / 2 - sd * along(dir, p) - D / 2)) : Math.min(...cols.map((col) => S / 2 - sd * along(dir, col) - (dir === 'x' ? col.b : col.h) / 2));
    };
    const available = Math.max(0, Math.min(reach(1), reach(-1)) - cover), an = code.anchorage;
    const ldh = an && m.dia > 0 ? an.ldh({ fc: c.fc, fy: c.fy }, m.dia) : 0;
    const tall = an && m.dia > 0 ? hookOver(an, m.dia, a.h, cover) : undefined;
    const anchorage = { ld: ldh, available, hooked: true, ok: !(m.dia > 0) || (!!an && ldh <= available + 1e-9 && !tall), ...(tall ? { tall } : {}) };
    return { dir, mu, vu, width: W, d: dD, asReq: Math.max(asFlex, asMin), asMin, asProvided: pArea, phiMn, phiVc, anchorage, mTop, top: topSide } as FootingDirection & { mTop: number; top: CapTop };
  });
  let stm: CapResult['stm'] = null;
  if (deep) {
    const z = 0.9 * dd, col = cols[0]!;
    const theta = Math.min(...piles.map((p) => Math.atan2(z, Math.max(1e-6, Math.hypot(p[0] - col.x, p[1] - col.y))))) * 180 / Math.PI;
    const side = (dir: Axis, sd: 1 | -1, k: (typeof byCombo)[number]) => piles.reduce((t, p, i) => { const a = sd * (along(dir, p) - along(dir, col)); return t + (a > 0 ? k.R[i]! * a / z : 0); }, 0);
    const tie = (dir: Axis) => Math.max(0, ...byCombo.flatMap((k) => [side(dir, 1, k), side(dir, -1, k)]));
    const tx = tie('x'), ty = tie('y'), Ap = (Math.PI * D * D) / 4;
    const banded = (dir: Axis) => bandLines(piles, dir).length > 0;
    const laid = (dir: Axis) => {
      const m = dir === 'x' ? a.x : a.y, size = { B: a.B, L: a.L, ex: 0, ey: 0 };
      if (m.bands || !banded(dir)) return meshArea(dir, size, m, cover);
      const w = bandWidth(D, c.cover, m.dia), lines = bandLines(piles, dir), at = meshSpan(dir, size, m, cover).positions, one = m.dia > 0 ? barArea(m.dia) : 0;
      return { area: at.length * one, band: at.filter((p) => lines.some((k) => Math.abs(p - k) <= w / 2 + 1e-9)).length * one };
    };
    const between = (dir: Axis) => { if (bandLines(piles, dir).length < 2) return null; const l = laid(dir); return l.area - l.band; };
    const pitch = (dir: Axis) => { const b = (dir === 'x' ? a.x : a.y).bands; return b && b.count > 1 ? { at: (b.width - (dir === 'x' ? a.x : a.y).dia / 1000) / (b.count - 1), least: barPitch((dir === 'x' ? a.x : a.y).dia) } : null; };
    const inBand = (dir: Axis) => (banded(dir) ? laid(dir).band : directions[dir === 'x' ? 0 : 1]!.asProvided);
    const strut = capStrut({ fc: c.fc, d: dd, z, B: a.B, L: a.L, D, piles, col, area: col.demand.column?.area ?? col.b * col.h, phi, combos: byCombo.map((k) => ({ N: k.acts[0]!.N, R: k.R })) });
    stm = { z, theta, tx, ty, strut, asx: (tx * 10) / (phi * c.fy), asy: (ty * 10) / (phi * c.fy), banded: { x: banded('x'), y: banded('y') }, tie: { x: inBand('x'), y: inBand('y') }, mesh: { x: between('x'), y: between('y') }, pitch: { x: pitch('x'), y: pitch('y') }, node: {
      column: Math.max(0, ...byCombo.map((k) => k.acts[0]!.N)), columnCap: phi * 0.85 * 1.0 * c.fc * (col.demand.column?.area ?? col.b * col.h) * 1000,
      pile: Math.max(0, ...factored), pileCap: phi * 0.85 * 0.6 * c.fc * Ap * 1000,
    } };
    const share = (dir: Axis) => (!stm!.banded[dir] ? 1 : stm!.mesh[dir] === null ? 0 : CAP_SECONDARY);
    directions[0]!.asReq = Math.max(directions[0]!.asReq, share('x') * stm.asx);
    directions[1]!.asReq = Math.max(directions[1]!.asReq, share('y') * stm.asy);
  }
  const Ap = (Math.PI * D * D) / 4, pu = Math.max(0, ...factored);
  const asPile = a.piles.bars.count * barArea(a.piles.bars.dia), asMin = cr.footingPileMinSteel * Ap * 1e4;
  const tension = { ...pull, capacity: pull.shaft === null ? 0 : cr.footingPileTensionShare * pull.shaft, share: cr.footingPileTensionShare, phiTn: (PILE_TENSION_PHI * c.fy * asPile) / 10 };
  const Po = 0.85 * c.fc * (Ap - asPile * 1e-4) * 1000 + c.fy * asPile * 1e-4 * 1000;
  const service = sv.R, n = piles.length;
  const bearing = cols.flatMap((col, i) => {
    const column = col.demand.column;
    if (!column) return [];
    const colFc = (i === 0 ? c.columnFc : c.second?.columnFc) ?? c.fc, bars = i === 0 ? c.columnBars : c.second?.columnBars;
    const bs = bearingStrength({ B: a.B, L: a.L, xc: col.x, yc: col.y, b: col.b, h: col.h, ...(column.area ? { area: column.area } : {}) }, colFc, c.fc);
    const pu = Math.max(0, ...col.demand.combos.map((k) => k.N)), phiBn = Math.min(bs.column, bs.footing);
    return [{ at: col.demand.name, pu, phiBn, dowels: columnDowels({ column, b: col.b, h: col.h }, columnDowelSet(a, i), bars, colFc, pu, phiBn, c, code, a, lever, cover) }];
  });
  const dowels = bearing[0]?.dowels ?? null;
  const tieOn = !d.lone && !balance.some((b) => b.kind === 'strap');
  const tieForce = cr.footingPileTieShare * Math.max(0, ...d.combos.map((k) => k.N), ...(d.carried?.combos.map((k) => k.N) ?? []));
  const result: CapResult = {
    piles: piles.map((p, i) => ({ x: p[0], y: p[1], service: service[i]!, factored: factored[i]! })),
    diameter: D, length: a.piles.length, capacity, head, ...(read?.beyondStrata ? { beyond: bottom } : {}), source: spec.source, efficiency: spec.efficiency, spacing: critOf(c).footingPileSpacing * D, topCover: c.cover,
    group: { service: service.reduce((t, v) => t + v, 0), capacity: spec.efficiency * n * capacity },
    deep, stm, shear, punching, size: { gap: n > 1 ? widestGap(piles) : null, factor: strength.size(dd), clause: strength.sizeClause, oneWay: strength.oneWayClause }, section: { pu, phiPn: PILE_PHI * 0.8 * Po, as: asPile, asMin, cage: pileCageClear(D, a.piles.bars, a.piles.hoop.dia, c.aggregate) }, tension,
    tie: tieOn ? { force: tieForce, as: (tieForce * 10) / (0.9 * c.fy) } : null,
  };
  return {
    layers, lever, weight, cols, service, factored, leastFactored: Number.isFinite(leastFactored) ? leastFactored : 0, pulled, unheld, noise, tieAsked: d.edge?.balance === 'tie', byCombo: byCombo.map((k) => ({ combo: k.combo, R: k.R })),
    x: directions[0]! as FootingDirection & { top: CapTop }, y: directions[1]! as FootingDirection & { top: CapTop }, result, columnPunching, dowels, bearing, straps: sv.straps,
    lineClear: ((least) => (least === null ? null : { least, keep: pileLineKeep(D, cr.footingPileLineClear) }))(pileLineClearance(cols, piles)),
  };
}

/** Whether the cap holds: every pile under its allowable load and none pulled, service or factored, no moment across a line of piles, the group under its efficiency, each section's shear and punching, the struts and nodes of a deep cap, d ≥ 300 mm (§13.4.6.2), and with its steel its bottom bars anchored. */
export const capHolds = (r: CapAnalysis, withSteel = true): boolean => {
  const k = r.result;
  return k.beyond === undefined && (!r.lineClear || r.lineClear.least >= r.lineClear.keep - 1e-9) && Math.max(...k.piles.map((p) => p.service)) <= k.capacity + 1e-6 && pullHolds(k.tension) && r.unheld <= r.noise
    && [r.x, r.y].every((x) => x.top.m <= r.noise || x.top.phiMn >= x.top.m - 1e-6) && k.group.service <= k.group.capacity + 1e-6
    && k.shear.every((s) => s.vu <= s.phiVc + 1e-6) && k.punching.every((p) => p.vu <= p.phiVc + 1e-6)
    && (!k.stm || (k.stm.theta >= 25 - 1e-9 && k.stm.strut.stress <= k.stm.strut.capacity + 1e-6 && k.stm.node.column <= k.stm.node.columnCap + 1e-6 && k.stm.node.pile <= k.stm.node.pileCap + 1e-6))
    && Math.min(r.layers.dx, r.layers.dy) >= 0.3 - 1e-9
    && (!withSteel || (k.section.pu <= k.section.phiPn + 1e-6 && pileCageFits(k.section.cage) && r.x.anchorage.ok && r.y.anchorage.ok));
};

/** Whether a pile pulled holds: its pull, service or factored, within the shaft friction the criterion lets it count (none by default, so no pile is pulled in any combination), and its factored pull within its bars. */
export const pullHolds = (t: CapResult['tension']): boolean => Math.max(t.service, t.factored) <= t.capacity + 1e-6 && t.factored <= t.phiTn + 1e-6;

/** The strength reduction of a cast-in-place pile without a casing (Table 13.4.3.2(a)), the pile the sheets presume. */
export const PILE_PHI = 0.55;


/** A pile's bars as columns are, the soil confining it (GA §8.5): at least the criterion's share of its section and six bars, enough that φ·0,80·Po carries the largest factored load (§22.4.2.1, φ of Table 13.4.3.2), and hoops at the code's spacing (§25.7.2.1). */
export function pileBars(D: number, pu: number, c: Pick<FootingContext, 'fc' | 'fy' | 'criteria' | 'aggregate'>, tu = 0): CapPiles['bars'] & { hoop: CapPiles['hoop'] } {
  const Ap = (Math.PI * D * D) / 4, min = critOf(c).footingPileMinSteel * Ap * 1e4;
  const cage = (count: number, dia: number) => { const hd = dia > 25 ? 10 : 8; return { count, dia, hoop: { dia: hd, spacing: roundDown(Math.min(16 * dia / 1000, 48 * hd / 1000, D, 0.3)) } }; };
  let strongest: ReturnType<typeof cage> | null = null;
  for (const dia of PILE_BARS) for (let count = 6; count <= 24; count += 2) {
    const k = cage(count, dia), fits = pileCageFits(pileCageClear(D, k, k.hoop.dia, c.aggregate));
    if (!fits) continue;
    const as = count * barArea(dia), Po = 0.85 * c.fc * (Ap - as * 1e-4) * 1000 + c.fy * as * 1e-4 * 1000;
    const pitch = (Math.PI * (D - 2 * PILE_COVER - 0.016 - dia / 1000)) / count;
    if (as >= min - 1e-9 && PILE_PHI * 0.8 * Po >= pu - 1e-6 && (PILE_TENSION_PHI * c.fy * as) / 10 >= tu - 1e-6 && pitch >= 0.1) return k;
    if (!strongest || as > strongest.count * barArea(strongest.dia)) strongest = k;
  }
  return strongest ?? cage(6, PILE_BARS[0]!);
}

/** The clear spacing between neighbouring bars of a pile's ring inside its hoop, and the least §25.2.3 asks of them. */
export function pileCageClear(D: number, bars: { count: number; dia: number }, hoop: number, aggregate = DEFAULT_AGGREGATE_MM): { clear: number; least: number } {
  const r = D / 2 - PILE_COVER - hoop / 1000 - bars.dia / 2000;
  return { clear: r > 0 ? 2 * r * Math.sin(Math.PI / bars.count) - bars.dia / 1000 : -Infinity, least: minClearSpacingColumn('2025', { barDiameterMm: bars.dia, maxAggregateSizeMm: aggregate }).minClear };
}

export const pileCageFits = (k: { clear: number; least: number }): boolean => k.clear >= k.least - 1e-9;

/**
 * The cap's bottom meshes for its moments, struts' ties and the least steel, the depths read again
 * from the bars chosen, of diameters whose end hooks stay inside the cap. A deep cap's ties lie in
 * bands over its lines of piles, each band with its share of the tie, its bars 10 cm apart or
 * 7,5 cm when no diameter fits, a bar's pitch at the least; the mesh between two bands or more carries a quarter of them.
 */
export function capMeshes(d: FootingDemand, c: FootingContext, a: FootingAdopted & { piles: CapPiles }, code: FootingRowCode): { x: FootingMesh; y: FootingMesh } {
  const all = c.diameters.length ? [...c.diameters] : [12, 16, 20, 25], room = a.h - capCover(c.cover) - c.cover;
  const fit = all.filter((dia) => (HOOK_RISE * dia) / 1000 <= room + 1e-9), list = fit.length ? fit : [Math.min(...all)];
  let x: FootingMesh = { dia: list[0]!, spacing: 0.2 }, y: FootingMesh = { dia: list[0]!, spacing: 0.2 };
  for (let k = 0; k < 3; k++) {
    const r = analyseCap(d, c, { ...a, x, y }, code), s = footingSpacing(c, a.h).s;
    const nx = proposeLayer('x', { B: a.B, L: a.L, ex: 0, ey: 0 }, r.x.asReq, s, list, capCover(c.cover), true);
    const ny = proposeLayer('y', { B: a.B, L: a.L, ex: 0, ey: 0 }, r.y.asReq, s, list, capCover(c.cover), true);
    if (JSON.stringify([nx, ny]) === JSON.stringify([x, y])) break;
    x = { dia: nx.dia, spacing: nx.spacing }; y = { dia: ny.dia, spacing: ny.spacing };
  }
  const r = analyseCap(d, c, { ...a, x, y }, code);
  if (!r.result.stm) return { x, y };
  const size = { B: a.B, L: a.L, ex: 0, ey: 0 }, s = footingSpacing(c, a.h).s;
  const banded = (dir: Axis, m: FootingMesh, q: CapAnalysis): FootingMesh => {
    const t = q.result.stm!, lines = bandLines(a.piles.at, dir), tie = dir === 'x' ? t.asx : t.asy;
    if (!lines.length || tie <= 1e-9) return m;
    const tries = list.filter((dia) => dia >= m.dia), top = tries[tries.length - 1] ?? m.dia;
    const band = (dia: number) => { const width = bandWidth(a.piles.diameter, c.cover, dia), count = Math.max(2, Math.ceil(tie / lines.length / barArea(dia) - 1e-9)); return { width, count, pitch: (width - dia / 1000) / (count - 1) }; };
    const dia = [0.1, 0.075, 0].flatMap((floor) => tries.filter((k) => { const b = band(k); return b.pitch >= Math.max(floor, barPitch(k)) - 1e-9; }))[0] ?? top;
    const { width, count } = band(dia);
    const mesh = dia === m.dia ? m : proposeLayer(dir, size, (dir === 'x' ? q.x : q.y).asReq, s, [dia], capCover(c.cover), true);
    return { dia, spacing: mesh.spacing, bands: { at: lines, width, count } };
  };
  const between = (dir: Axis, k: FootingMesh) => { const l = meshArea(dir, size, k, capCover(c.cover)); return l.area - l.band; };
  let out = { x: banded('x', x, r), y: banded('y', y, r) };
  for (let i = 0; i < 40; i++) {
    const q = analyseCap(d, c, { ...a, ...out }, code), t = q.result.stm;
    if (!t) break;
    let moved = false;
    for (const dir of ['x', 'y'] as const) {
      const m = out[dir], row = dir === 'x' ? q.x : q.y, tie = dir === 'x' ? t.asx : t.asy;
      if (m.bands && t.tie[dir] < tie - 1e-6) { out = { ...out, [dir]: banded(dir, { dia: m.dia, spacing: m.spacing }, q) }; moved = true; continue; }
      const short = row.asProvided < row.asReq - 1e-6 || (bandLines(a.piles.at, dir).length >= 2 && !!m.bands && between(dir, m) < CAP_SECONDARY * tie - 1e-9);
      if (short && m.spacing > 0.075 + 1e-9) { out = { ...out, [dir]: { ...m, spacing: Math.round((m.spacing - 0.025) * 1000) / 1000 } }; moved = true; }
    }
    if (!moved) break;
  }
  return out;
}

/** The cap's top bars, along each axis a load off its piles bends it upward on: the lightest mesh of the diameters offered whose φMn takes that moment, the depth read again from the bars chosen. */
export function capTops(d: FootingDemand, c: FootingContext, a: FootingAdopted & { piles: CapPiles }, code: FootingRowCode): FootingAdopted['tops'] {
  const all = c.diameters.length ? [...c.diameters] : [12, 16, 20, 25], size = { B: a.B, L: a.L, ex: 0, ey: 0 }, s = footingSpacing(c, a.h).s;
  let tops: FootingAdopted['tops'] = undefined;
  for (let k = 0; k < 3; k++) {
    const r = analyseCap(d, c, { ...a, ...(tops ? { tops } : {}) }, code);
    const next: NonNullable<FootingAdopted['tops']> = {};
    for (const x of [r.x, r.y]) if (x.top.m > r.noise) next[x.dir] = proposeLayer(x.dir, size, x.top.as, s, all, c.cover, true);
    const done = Object.keys(next).length ? next : undefined;
    if (JSON.stringify(done) === JSON.stringify(tops)) break;
    tops = done;
  }
  return tops;
}

export { STEP_H as CAP_STEP_H, MAX_H as CAP_MAX_H, COUNTS as PILE_COUNTS, ceilTo as upCap, r3 as r3Cap };
