/**
 * Every bar the sheets place, element by element, as the piece a bender makes: its shape and how
 * many an element takes. Beams give their line bars as laid out, the stirrups of each zone and the
 * closed stirrups that hang an end bearing on another beam (placed in that beam);
 * columns their bars per storey as `column-run.ts` runs them (cranked into the storey above to lap
 * beside its bars, hooked into the slab at the top or where the faces step in 75 mm or more, and
 * dowels then),
 * their hoops and cross ties (the inner row's too); slabs each layer's bars; walls their verticals, horizontals, edge
 * U-bars, boundary hoops and cross ties; punching joints their single-leg stirrups (`punching-bars.ts`).
 * Mandrels and hooks are the code's (`BendRules`).
 */
import type { LineBar, LineLayout } from '../beam-line';
import { columnHoopShape, columnCrossTieShape } from '../column-tie-path';
import { placedColumnTies, type ColumnRow } from '../column-row';
import { CRANK_LIMIT, CRANK_SLOPE, lapOffset } from '../column-stack';
import { wallJoint, type WallJointBar } from '../wall-joint';
import { sideBarsPlaced } from '../side-bars';
import { STOCK, above, columnBarPieces, columnDowel, columnStorey, runPieces, stockPieces, storeyBars, storeyRun, straightBar, type ColumnStorey } from '../column-run';
import { columnTieLayout, confinedTieCount } from '../column-ties';
import { roundHoop, spiralShape } from '../round/ties';
import { SLAB_FACES, type SlabFace, type SlabRow } from '../slab-row';
import { layerPositions, slabBarRun } from '../view-helpers';
import type { LevelPlan, SlabPackage } from '../slab-plan';
import { firstLevel, wallDetail, wallLevels, type WallDetail } from '../wall-detail';
import type { WallRow } from '../wall-row';
import type { FootingRow, StrapResult } from '../footing-types';
import { footingDetail } from '../footing-detail';
import { groupDetail, groupDowelRows, groupLayers } from '../footing-group-detail';
import { pileDetail } from '../pile-cap-detail';
import { dowelGroups, dowelPlaces, dowelsCovered } from '../footing-dowels';
import type { PunchingFigure, PunchingRow } from '../punching-row';
import { punchingLegs } from '../punching-bars';
import { rulesFor } from '../codes';
import { lineBarCuts } from '../line-cuts';
import { closedHoop, crankedBar, crossTie, developedLength, hookLeg, hookedStraight, uBar, type BarShape, type BendRules } from '../shape';
import type { SheetCode, SheetFamily, Stirrups } from '../types';
import type { StairBarRole, StairRow } from '../stair-row';

export type PieceKind = LineBar['kind'] | 'side' | 'stirrup' | 'stirrupTie' | 'hanger' | 'column' | 'cranked' | 'dowel' | 'hoop' | 'spiral' | 'crossTie'
  | 'slabBottom' | 'slabTop' | 'vertical' | 'boundary' | 'horizontal' | 'ubar' | 'wallTie' | 'footingX' | 'footingY' | 'footingTop' | 'footingPunch' | 'pileBar' | 'pileHoop' | 'punchingLeg'
  | 'stairMain' | 'stairLanding' | 'stairTop' | 'stairDist' | 'openingBar' | 'ribBottom' | 'ribTop' | 'couplingDiagonal';

export interface Piece {
  axis?: 'x' | 'y';
  kind: PieceKind;
  count: number;
  shape: BarShape;
  /** The mark the bar carries on its line's elevation. */
  elevation?: string;
}

export interface ScheduleElement { key: string; name: string; level?: string; family: SheetFamily; pieces: Piece[]; fabricationBlock?: string }

export interface PieceRows { line: LineLayout[]; column: ColumnRow[]; slab: SlabRow[]; wall: WallRow[]; slabPlan?: readonly LevelPlan[]; footing?: readonly FootingRow[]; punching?: readonly PunchingRow[]; stair?: readonly StairRow[] }

export interface PieceOptions {
  code: SheetCode;
  /** Clear cover of the slabs' bars, m. */
  slabCover: number;
  /** The project's denser column ends, as the elevations draw them. */
  endZones?: boolean;
}

/** The largest offset of a column's faces its bars are cranked through (§10.7.4.1; the same practice elsewhere), m. */
export const MAX_CRANK = CRANK_LIMIT;

/** Bars at a spacing over a length, both ends included, never farther apart than the spacing. */
export const spread = (length: number, spacing: number): number => (spacing > 0 ? Math.max(2, Math.ceil(length / spacing - 1e-9) + 1) : 0);

/** Stirrups over a zone as the elevation places them: the first at `first` (min(5 cm; s/2) when not given), then one each spacing. */
export const stirrupsOver = (from: number, to: number, spacing: number, first = Math.min(0.05, spacing / 2)): number =>
  zoneStirrups({ from, to, stirrups: { spacing }, first }).length;

/** A zone of stirrups: `first` from the end it is set out from, the start or, with `fromEnd`, the end. */
export interface StirrupZone { from: number; to: number; stirrups: { spacing: number }; first?: number; fromEnd?: boolean }

/** Where each stirrup of a zone stands, m, as the elevation, the schedule and the model all place them; a zone shorter than `first` has one, at its middle. */
export function zoneStirrups(z: StirrupZone): number[] {
  const s = z.stirrups.spacing, length = z.to - z.from;
  if (s <= 0 || length < 1e-6) return [];
  const set = z.first ?? Math.min(0.05, s / 2), first = set > length ? length / 2 : set;
  const n = Math.floor((length - first) / s + 1e-9) + 1;
  return Array.from({ length: n }, (_, i) => (z.fromEnd ? z.to - first - i * s : z.from + first + i * s));
}

export const hoop = (w: number, h: number, dia: number, R: BendRules): Piece['shape'] =>
  closedHoop(w, h, dia, R.mandrel(dia, 'transverse'), R.extension(dia, 135, 'transverse'));

export const tieAcross = (len: number, dia: number, R: BendRules): BarShape =>
  crossTie(len, dia, R.mandrel(dia, 'transverse'), R.crossTieHooks, [R.extension(dia, R.crossTieHooks[0], 'transverse'), R.extension(dia, R.crossTieHooks[1], 'transverse')]);

const straight = straightBar;

export { stockPieces, columnStorey, columnDowel };

/** A bar longer than a stock bar, lapped `lap` m where it is cut: into as few pieces as fit a stock bar, laps and all. */
export function lapped(shape: BarShape, lap: number): BarShape {
  const L = developedLength(shape);
  if (L <= STOCK + 1e-9 || !(lap > 0) || lap >= STOCK / 2) return shape;
  const n = Math.max(2, Math.ceil((L - lap) / (STOCK - lap) - 1e-9));
  return { ...shape, laps: { count: n - 1, length: lap } };
}

function stirrupPieces(line: LineLayout, R: BendRules): Piece[] {
  const out: Piece[] = [];
  for (const z of line.zones) {
    const sp = line.spans[z.span];
    if (!sp) continue;
    const n = zoneStirrups(z).length;
    if (!n) continue;
    const st: Stirrups = z.stirrups, d = st.dia / 1000;
    const w = sp.b - 2 * line.cover - d, h = sp.h - 2 * line.cover - d;
    out.push({ kind: 'stirrup', count: n, shape: hoop(w, h, st.dia, R) });
    if (st.legs > 2) out.push({ kind: 'stirrupTie', count: n * (st.legs - 2), shape: tieAcross(h, st.dia, R) });
  }
  for (const hg of line.hangers ?? []) {
    const sp = line.spans[hg.end === 'start' ? 0 : line.spans.length - 1];
    if (!sp) continue;
    const d = hg.stirrups.dia / 1000;
    out.push({ kind: 'hanger', count: hg.count, shape: hoop(sp.b - 2 * line.cover - d, sp.h - 2 * line.cover - d, hg.stirrups.dia, R) });
  }
  return out;
}

function linePieces(line: LineLayout, R: BendRules): ScheduleElement {
  const bars = line.bars.flatMap((b): Piece[] => {
    if (!b.shape.laps) return [{ kind: b.kind, count: b.bars.count, shape: b.shape, elevation: b.mark }];
    const cuts = lineBarCuts(line, b);
    if (!cuts) throw new Error('rcSheets.bbs.unresolvedCuts');
    return cuts.flatMap((c, index) => c.shapes.map((shape, part) => ({
      kind: b.kind, count: c.bars, shape, elevation: b.mark + '.' + (index + 1) + '.' + (part + 1),
    })));
  });
  for (const s of line.sides ?? []) s.cuts.forEach((shape, part) => bars.push({ kind: 'side', count: s.count, shape, elevation: s.cuts.length > 1 ? `${s.mark}.1.${part + 1}` : s.mark }));
  return { key: line.key, name: line.name, level: line.level, family: 'beam', fabricationBlock: line.verifications?.find(v => !v.ok && (v.label === 'rcSheets.v.lineFit' || v.label === 'rcSheets.v.lineSplices' || v.label === 'rcSheets.s.lineCutoff'))?.label, pieces: [...bars, ...stirrupPieces(line, R)] };
}

const columnDias = (r: ColumnRow): Array<{ dia: number; count: number }> => {
  if (r.adopted.ring) return [{ dia: r.adopted.corner, count: r.adopted.ring }];
  const a = r.adopted, m = new Map<number, number>();
  const add = (dia: number, n: number) => { if (n > 0 && dia > 0) m.set(dia, (m.get(dia) ?? 0) + n); };
  add(a.corner, 4); add(a.dx, 2 * a.nx); add(a.dy, 2 * a.ny);
  if (a.inner) add(a.inner.dia, 2 * Math.max(1, a.inner.rows ?? 1) * (a.inner.nx + a.inner.ny));
  return [...m].map(([dia, count]) => ({ dia, count }));
};

/**
 * How far each bar of a storey is cranked into the storey above (the step of the faces and one
 * bar's diameter in, `storeyBars`), by diameter and distance to the millimetre.
 */
export function crankOffsets(r: ColumnRow, s: ColumnStorey): Array<{ dia: number; e: number; count: number }> {
  const out = new Map<string, { dia: number; e: number; count: number }>();
  for (const { bar: p, e } of storeyBars(r, s)) {
    const k = `${p.dia}|${e}`;
    const g = out.get(k) ?? { dia: p.dia, e, count: 0 };
    g.count++;
    out.set(k, g);
  }
  return [...out.values()];
}

export const columnFamily = (r: Pick<ColumnRow, 'pier'>): 'wall' | 'column' => (r.pier ? 'wall' : 'column');

function columnPieces(rows: readonly ColumnRow[], r: ColumnRow, o: PieceOptions, R: BendRules): ScheduleElement {
  const pieces: Piece[] = [];
  const s = columnStorey(rows, r), run = storeyRun(r, s, o.code);
  const groups = s.cranked ? crankOffsets(r, s) : columnDias(r).map((g) => ({ ...g, e: 0 }));
  for (const { dia, count, e: eBar } of groups) {
    for (const pc of columnBarPieces(run, dia, eBar, R)) pieces.push({ kind: pc.kind, count: count * pc.count, shape: pc.shape });
  }
  if (s.dowels) for (const { dia, count } of columnDias(r)) pieces.push({ kind: 'dowel', count, shape: columnDowel(r, s.down, dia, R, o.code).shape });
  const t = r.adopted.tieDia;
  const layout = columnTieLayout(r, o.code, { endZones: o.endZones });
  const n = layout.ties.length, nc = confinedTieCount(layout), element = { key: r.key, name: r.pier ? `${r.pier.name} (${r.name})` : r.name, level: r.level, family: columnFamily(r), pieces };
  if (r.adopted.ring) {
    const a = { ...r.adopted, eurocodeBends: R.eurocodeBends };
    if (layout.spiral) pieces.push({ kind: 'spiral', count: 1, shape: spiralShape(r.b, a, r.cover, layout.spiral.to - layout.spiral.from, r.winding?.anchor) });
    if (n) pieces.push({ kind: 'hoop', count: n, shape: roundHoop(r.b, a, r.cover, R).shape });
    return element;
  }
  const plain = placedColumnTies(r, false, R);
  pieces.push({ kind: 'hoop', count: n, shape: columnHoopShape(plain.hoop, t, R) });
  const append = (ties: typeof plain.crossties, count: number) => {
    if (count) for (const tie of ties) pieces.push({ kind: 'crossTie', count, shape: columnCrossTieShape(tie, t, R) });
  };
  append(plain.crossties, n - nc);
  if (nc) append(placedColumnTies(r, true, R).crossties, nc);
  return element;
}

export function slabLayerHeight(h: number, f: SlabFace, a: Record<SlabFace, { dia: number }>, cover: number): number {
  const top = f.startsWith('top'), outer = f.endsWith('X');
  const od = a[top ? 'topX' : 'bottomX'].dia / 1000, own = a[f].dia / 1000;
  const fromFace = cover + (outer ? own / 2 : od + own / 2);
  return top ? h - fromFace : fromFace;
}

export function slabLayer(r: SlabRow, f: SlabFace, cover: number, R: BendRules): { across: number[]; shape: BarShape } | null {
  const m = r.adopted[f];
  if (!m.dia || m.spacing <= 0) return null;
  const alongX = f.endsWith('X');
  const run = slabBarRun(alongX ? r.lx : r.ly, cover);
  if (!run) return null;
  const len = run.length, rad = m.dia / 2000;
  const legs = slabLayerHeight(r.h, f, r.adopted, cover) - cover - rad;
  const shape = f.startsWith('top') && legs > hookLeg(90, m.dia, R.mandrel(m.dia, 'longitudinal'), 0)
    ? { pts: [[rad, -legs], [rad, 0], [len - rad, 0], [len - rad, -legs]] as Array<[number, number]>, mandrel: R.mandrel(m.dia, 'longitudinal'), dia: m.dia }
    : straight(len, m.dia, R);
  return { across: layerPositions(alongX ? r.ly : r.lx, m.spacing, cover + m.dia / 2000).at, shape };
}

function slabPieces(r: SlabRow, o: PieceOptions, R: BendRules): ScheduleElement {
  const pieces: Piece[] = [];
  for (const f of SLAB_FACES) {
    const l = slabLayer(r, f, o.slabCover, R);
    if (l) pieces.push({ kind: f.startsWith('top') ? 'slabTop' : 'slabBottom', count: l.across.length, shape: l.shape });
  }
  return { key: r.key, name: r.name, level: r.level, family: 'slab', pieces };
}

/** The bars round a slab's openings, both sides of each, as their own element beside the panel's layers or its level's packages. */
/**
 * A ribbed slab's ribs as their bars: in every rib its bottom bars from edge to edge, its top bars over
 * each stretch it hogs, run on by their development each side within the rib, and its stirrups where
 * it takes them.
 */
export function ribPieces(r: SlabRow, R: BendRules): ScheduleElement {
  const pieces: Piece[] = (r.ribs ?? []).flatMap((rib) => {
    const a = rib.adopted, st = a.stirrups, cover = rib.cover;
    return rib.demand.lines.flatMap((line) => [
      { kind: 'ribBottom' as const, count: a.bottom.count, shape: straightBar(Math.max(0.1, line.length - 2 * cover), a.bottom.dia, R) },
      ...line.hog.map(([x0, x1]) => ({ kind: 'ribTop' as const, count: a.top.count, shape: straightBar(Math.max(0.1, Math.min(line.length, x1 + rib.ld.top) - Math.max(0, x0 - rib.ld.top)), a.top.dia, R) })),
      ...(st ? [{ kind: 'stirrup' as const, count: Math.floor(line.length / st.spacing) + 1, shape: hoop(rib.demand.bw - 2 * cover - st.dia / 1000, rib.demand.h - 2 * cover - st.dia / 1000, st.dia, R) }] : []),
    ]);
  });
  return { key: `${r.key}:ribs`, name: r.name, level: r.level, family: 'slab', pieces };
}

export function slabOpeningPieces(r: SlabRow, R: BendRules): ScheduleElement {
  const pieces = (r.openingBars ?? []).map((b) => ({ kind: 'openingBar' as const, count: 2 * b.perSide, shape: straightBar(b.length, b.dia, R) }));
  return { key: `${r.key}:openings`, name: r.name, level: r.level, family: 'slab', pieces };
}

export const wallAbove = (rows: readonly WallRow[], r: WallRow): WallRow | undefined => (r.stack?.above ? rows.find((x) => x.key === r.stack!.above) : undefined) ?? above(rows, r);

const wallUpDia = (up: WallRow, boundary: boolean) => (boundary ? up.adopted.boundary?.diameter ?? up.adopted.vertical.diameter : up.adopted.vertical.diameter);

/** The lap of a wall's vertical into the storey above: the longer of its own and the bar above's (`upDia`, else the storey's own size for the kind), each by its own storey's lap rules. */
export function wallVerticalLap(r: WallRow, up: WallRow | undefined, dia: number, boundary: boolean, horizontalDia: number, upDia?: number): number {
  if (up?.laps?.coupled) return 0;
  const own = r.vLaps?.find((x) => x.dia === dia)?.lap ?? r.hLap * dia / Math.max(1, horizontalDia);
  return up ? Math.max(own, up.vLaps?.find((x) => x.dia === (upDia ?? wallUpDia(up, boundary)))?.lap ?? 0) : own;
}

/** How far a bar runs up into the storey above, m: the lap, or the whole of a storey with nothing over it that is shorter than the lap. */
const reachAbove = (up: WallRow, lap: number): number => (up.stack && !up.stack.above ? Math.min(lap, up.height - up.cover) : lap);

/**
 * A wall's vertical bar as its pieces, bottom first: hooked into the slab at the top storey; under a
 * storey, as `at` places it at the joint (`wallJoint`): cranked at 1:6 by `crank` (m) to lap beside its
 * mate over the larger lap of the two, or stopped straight when no bar above laps it. Without `at`,
 * the bar above stands right over it and the crank is one bar's diameter.
 */
export function wallVerticalPieces(r: WallRow, up: WallRow | undefined, dia: number, boundary: boolean, horizontalDia: number, R: BendRules, at?: WallJointBar, rise = 0): { lap: number; reach: number; crank: number; pieces: Array<{ shape: BarShape; count: number }> } {
  if (up && at?.mate === null) {
    const own = wallVerticalLap(r, undefined, dia, boundary, horizontalDia);
    return { lap: own, reach: 0, crank: 0, pieces: stockPieces(r.height - r.cover - rise, own, dia, R, false) };
  }
  const upDia = up ? at?.mateDia ?? wallUpDia(up, boundary) : 0;
  const lap = wallVerticalLap(r, up, dia, boundary, horizontalDia, up ? upDia : undefined);
  if (!up) return { lap, reach: 0, crank: 0, pieces: stockPieces(r.height - r.cover - rise, lap, dia, R, true) };
  const crank = at ? at.crank : lapOffset(dia, upDia), mandrel = R.mandrel(dia, 'longitudinal');
  const reach = reachAbove(up, lap);
  const top = (l: number) => (crank > 1e-6 ? crankedBar(l - reach, crank, reach, dia, mandrel, 1 / CRANK_SLOPE) : straightBar(l, dia, R));
  return { lap, reach, crank, pieces: runPieces(r.height - rise + (at?.rise ?? 0) + reach, lap, dia, R, top) };
}

/** A dowel lapping an upper vertical of `dia` that no lower bar laps: straight, the governing lap below the floor and above it (`reachAbove`). */
export function wallDowel(r: WallRow, up: WallRow, dia: number, horizontalDia: number, R: BendRules, rise = 0): { lap: number; reach: number; shape: BarShape } {
  const lap = wallVerticalLap(r, { ...up, laps: undefined }, dia, false, horizontalDia, dia);
  const reach = rise + (up.laps?.coupled ? 0 : reachAbove(up, lap));
  return { lap, reach, shape: straightBar(lap + reach, dia, R) };
}

export function wallHorizontalShapes(r: WallRow, det: WallDetail, R: BendRules): { horizontal: BarShape; ubar: BarShape | null } {
  const hd = det.horizontals.dia, len = r.length - 2 * r.cover;
  if (det.ends.kind === 'ubar') return { horizontal: lapped(straight(len, hd, R), r.hLap), ubar: uBar(r.thickness - 2 * r.cover - hd / 1000, det.ends.lap, hd, R.mandrel(hd, 'longitudinal')) };
  return { horizontal: lapped(hookedStraight(0, len, 0, hd, R.mandrel(hd, 'longitudinal'), [true, true], 1, R.extension(hd, 90, 'longitudinal')), r.hLap), ubar: null };
}

/**
 * Which way a horizontal's end hooks turn at height `z`: up into the storey above, or down into what
 * the last storey stands on, all of one wall the same way so they do not meet; in a wall with
 * nothing over or under it, down only where its top leaves them no room.
 */
export const wallHookTurn = (r: WallRow, up: WallRow | undefined, horizontal: BarShape, z: number): 1 | -1 => {
  if (up) return 1;
  if (r.stack?.below || r.onFooting) return -1;
  const hook = Math.max(...horizontal.pts.map((p) => p[1]));
  return z + hook <= r.height - r.cover || z - hook < r.cover ? 1 : -1;
};

export const wallHoop = (r: WallRow, det: WallDetail, R: BendRules): BarShape | null => {
  const t = det.boundary?.ties;
  if (!det.boundary || !t) return null;
  const d = t.dia / 1000;
  return hoop(det.boundary.length - r.cover - d, r.thickness - 2 * r.cover - d, t.dia, R);
};
export const wallTie = (r: WallRow, det: WallDetail, R: BendRules): BarShape | null =>
  (det.crossTies ? tieAcross(r.thickness - 2 * r.cover - det.horizontals.dia / 1000, det.crossTies.dia, R) : null);

export const wallLapTie = (r: WallRow, det: WallDetail, R: BendRules): BarShape | null =>
  (det.lapTies?.at.length ? tieAcross(r.thickness - 2 * r.cover - det.horizontals.dia / 1000, det.lapTies.dia, R) : null);

export function wallGrid(r: WallRow, det: WallDetail): { horizontals: number[]; hoops: number[]; ties: { along: number[]; up: number[] } } {
  return {
    horizontals: wallLevels(r.height, det.horizontals.spacing, Infinity, firstLevel(r, det.horizontals.spacing)),
    hoops: det.boundary?.ties ? wallLevels(r.height, det.boundary.ties.spacing, Infinity, firstLevel(r, det.boundary.ties.spacing)) : [],
    ties: det.crossTies ? { along: wallLevels(r.length, det.crossTies.along), up: wallLevels(r.height, det.crossTies.up, Infinity, firstLevel(r, det.crossTies.up)) } : { along: [], up: [] },
  };
}

function wallPieces(rows: readonly WallRow[], r: WallRow, o: PieceOptions, R: BendRules): ScheduleElement {
  const pieces: Piece[] = [];
  const det = wallDetail(r, o.code);
  const up = wallAbove(rows, r);
  const joint = up ? wallJoint(r, up, o.code) : null;
  const groups = new Map<string, { kind: 'boundary' | 'vertical'; shape: BarShape; count: number }>();
  det.verticals.forEach((v, i) => {
    for (const pc of wallVerticalPieces(r, up, v.dia, v.boundary, det.horizontals.dia, R, joint?.bars[i], v.rise).pieces) {
      const kind = v.boundary ? 'boundary' as const : 'vertical' as const, k = `${kind}|${JSON.stringify(pc.shape)}`;
      const g = groups.get(k) ?? { kind, shape: pc.shape, count: 0 };
      g.count += pc.count;
      groups.set(k, g);
    }
  });
  for (const g of groups.values()) pieces.push({ kind: g.kind, count: g.count, shape: g.shape });
  const dowels = new Map<string, { dia: number; rise: number; count: number }>();
  for (const d of joint?.dowels ?? []) {
    const rise = d.rise ?? 0, k = `${d.dia}|${rise}`;
    dowels.set(k, { dia: d.dia, rise, count: (dowels.get(k)?.count ?? 0) + 1 });
  }
  for (const { dia, rise, count } of dowels.values()) pieces.push({ kind: 'dowel', count, shape: wallDowel(r, up!, dia, det.horizontals.dia, R, rise).shape });
  const grid = wallGrid(r, det), levels = grid.horizontals.length;
  const { horizontal, ubar } = wallHorizontalShapes(r, det, R);
  pieces.push({ kind: 'horizontal', count: levels * (ubar ? det.horizontals.y.length : 1), shape: horizontal });
  if (ubar) pieces.push({ kind: 'ubar', count: 2 * levels, shape: ubar });
  const h = wallHoop(r, det, R);
  if (h) pieces.push({ kind: 'hoop', count: 2 * grid.hoops.length, shape: h });
  const tie = wallTie(r, det, R);
  if (tie) pieces.push({ kind: 'wallTie', count: grid.ties.along.length * grid.ties.up.length, shape: tie });
  const lapTie = wallLapTie(r, det, R);
  if (lapTie) pieces.push({ kind: 'wallTie', count: det.lapTies!.at.length, shape: lapTie });
  pieces.push(...openingPieces(r, R), ...lintelPieces(r, R));
  return { key: r.key, name: r.name, level: r.level, family: 'wall', pieces };
}

/** The bars round a storey's openings: over and under each one (only over a door), and up each side, past the corners by their extension, within the wall. */
export function openingPieces(r: WallRow, R: BendRules): Piece[] {
  const b = r.openingBars, boxes = r.demand.openings;
  if (!b || !boxes?.length) return [];
  const L = r.demand.storey?.length ?? r.length, H = r.demand.storey?.height ?? r.height;
  return boxes.flatMap((o) => {
    const along = Math.min(L, o.u1 + b.extend) - Math.max(0, o.u0 - b.extend);
    const up = Math.min(H, o.z1 + b.extend) - Math.max(0, o.z0 - b.extend);
    return [
      { kind: 'openingBar' as const, count: b.perSide * (o.z0 > 1e-3 ? 2 : 1), shape: straightBar(along, b.dia, R) },
      { kind: 'openingBar' as const, count: b.perSide * 2, shape: straightBar(up, b.dia, R) },
    ];
  });
}

/** A lintel's bars: its top, bottom and side bars straight across its opening and into the piers by the wall's tension lap, and its closed stirrups. */
export function lintelPieces(r: WallRow, R: BendRules): Piece[] {
  return (r.lintels ?? []).flatMap((l) => {
    const hold = l.diagonal?.held, length = l.demand.length + 2 * (hold?.enters ?? r.hLap);
    const st = l.adopted.stirrups, d = st.dia / 1000;
    const n = Math.floor(l.demand.length / st.spacing) + 1, sides = sideBarsPlaced(l.adopted);
    return [
      ...[...l.adopted.bottom, ...l.adopted.top].map((g) => ({ kind: 'continuous' as const, count: g.count, shape: straightBar(length, g.dia, R) })),
      ...(sides.perSide > 0 ? [{ kind: 'side' as const, count: 2 * sides.perSide, shape: straightBar(length, sides.dia, R) }] : []),
      { kind: 'stirrup' as const, count: n, shape: hoop(l.demand.b - 2 * r.cover - d, l.demand.h - 2 * r.cover - d, st.dia, R) },
      ...(hold?.ties ? [{ kind: 'wallTie' as const, count: n * hold.ties, shape: tieAcross(l.demand.b - 2 * r.cover, hold.dia, R) }] : []),
      ...(l.diagonal ? [{ kind: 'couplingDiagonal' as const, count: 2 * l.diagonal.bars, shape: straightBar(l.diagonal.length, l.diagonal.dia, R) }] : []),
    ];
  });
}

/** A level's slab bars as its plan lays them, packages crossing panels and lapped over supports. */
export const packageShape = (plan: Pick<LevelPlan, 'anchorage'>, p: Pick<SlabPackage, 'shape'>): BarShape => lapped(p.shape, plan.anchorage?.find((x) => x.dia === p.shape.dia)?.lap ?? 0);

function levelPieces(plan: LevelPlan): ScheduleElement {
  const pieces = plan.packages.map((p) => ({ kind: p.layer === 'top' ? 'slabTop' as const : 'slabBottom' as const, count: p.count, shape: packageShape(plan, p), elevation: p.mark }));
  return { key: `slabplan:${plan.level}`, name: plan.level, level: plan.level, family: 'slab', pieces };
}

/** A strap beam the footing's row holds itself (the model has no member for it), once for the pair of footings it joins. */
export function ownStrapResults(r: FootingRow, all: readonly FootingRow[]): StrapResult[] {
  const strapsOf = (o: FootingRow) => [...(o.edge?.straps ?? []), ...(o.group?.straps ?? [])];
  const holds = (o: FootingRow, key: string) => o.key === key || !!o.demand.group?.members.some((m) => m.key === key);
  return strapsOf(r).filter((s) => {
    const from = s.holder ?? r.key;
    return s.line && s.group === undefined && !(all.some((o) => holds(o, s.partnerKey) && strapsOf(o).some((t) => t.partnerKey === from)) && s.partnerKey < from);
  });
}

const ownStraps = (r: FootingRow, all: readonly FootingRow[]): LineLayout[] => ownStrapResults(r, all).map((s) => s.line!);

const DOWEL_COVER = 'rcSheets.v.footDowelCover';

/** A footing's two bottom layers, hooked up where they need it, a combined footing's top bars, a pile cap's piles' bars and hoops, its dowels by shape (`footing-dowels.ts`), and the strap beams it holds. */
function footingPieces(r: FootingRow, all: readonly FootingRow[], R: BendRules, columns: readonly ColumnRow[]): ScheduleElement {
  if (r.group) {
    const own = r.uncovered ? null : groupPieces(r, R, columns);
    return { key: r.key, name: r.name, level: r.level, family: 'footing', ...(own?.block ? { fabricationBlock: own.block } : {}), pieces: [...(own?.pieces ?? []), ...ownStraps(r, all).flatMap((l) => linePieces(l, R).pieces)] };
  }
  const det = footingDetail(r, R);
  const pieces: Piece[] = r.uncovered ? [] : det.layers.map((l) => ({ kind: l.dir === 'x' ? 'footingX' : 'footingY', count: l.positions.length, shape: l.shape }));
  if (!r.uncovered) for (const t of det.tops) pieces.push({ kind: 'footingTop', axis: t.dir, count: t.positions.length, shape: t.shape });
  const piles = r.uncovered ? null : pileDetail(r, R);
  if (piles) pieces.push({ kind: 'pileBar', count: piles.piles.length * piles.bar.ring.length, shape: piles.bar.shape }, { kind: 'pileHoop', count: piles.piles.length * piles.hoop.zs.length, shape: piles.hoop.shape });
  let block: string | undefined;
  if (!r.uncovered) {
    const rowOf = (key: string | undefined) => (key ? columns.find((c) => c.key === key) : undefined);
    const places = dowelPlaces(r, R, { first: rowOf(r.demand.column?.rowKey), second: rowOf(r.demand.carried?.column?.rowKey) });
    if (dowelsCovered(places)) for (const g of dowelGroups(r, places, R)) pieces.push({ kind: 'dowel', count: g.count, shape: g.shape });
    else block = DOWEL_COVER;
  }
  for (const l of ownStraps(r, all)) pieces.push(...linePieces(l, R).pieces);
  return { key: r.key, name: r.name, level: r.level, family: 'footing', ...(block ? { fabricationBlock: block } : {}), pieces };
}

/** A strip's or mat's meshes and added bars, bottom and top, each drop's own mesh, each column's stirrup legs for punching, and each column's or core's dowels by shape, one under each of its bars. */
export function groupPieces(r: FootingRow, R: BendRules, columns: readonly ColumnRow[] = []): { pieces: Piece[]; block?: string } {
  const det = groupDetail(r, R);
  const laid = groupDowelRows(r).map((m) => ({ row: m.row, places: dowelPlaces(m.row, R, { first: columns.find((c) => c.key === m.rowKey) }) }));
  const covered = laid.every((m) => dowelsCovered(m.places));
  const dowels = covered ? laid.flatMap((m) => dowelGroups(m.row, m.places, R)) : [];
  return {
    pieces: [
      ...groupLayers(det).map((l) => ({ axis: l.dir, kind: l.face === 'top' ? 'footingTop' as const : l.dir === 'x' ? 'footingX' as const : 'footingY' as const, count: l.positions.length, shape: l.shape })),
      ...det.cages.map((k) => ({ kind: 'footingPunch' as const, count: k.legs.length, shape: k.shape })),
      ...dowels.map((g) => ({ kind: 'dowel' as const, count: g.count, shape: g.shape })),
    ],
    ...(covered ? {} : { block: DOWEL_COVER }),
  };
}

/** A punching stirrup's leg: through the slab between its top and bottom bars, hooked over both. */
export const punchingLegLength = (r: PunchingRow, o: Pick<PieceOptions, 'slabCover'>): number => Math.max(0.05, r.demand.thickness - 2 * o.slabCover);

export const punchingLeg = (r: PunchingRow, legDiameter: number, o: Pick<PieceOptions, 'slabCover'>, R: BendRules): BarShape => tieAcross(punchingLegLength(r, o), legDiameter, R);

function punchingPieces(r: PunchingRow, fig: PunchingFigure, o: PieceOptions, R: BendRules): ScheduleElement {
  return { key: r.key, name: r.name, ...(r.level !== undefined ? { level: r.level } : {}), family: 'punching', pieces: [{ kind: 'punchingLeg', count: punchingLegs(fig).length, shape: punchingLeg(r, fig.reinforcement!.legDiameter, o, R) }] };
}

const STAIR_KIND: Record<StairBarRole, PieceKind> = { main: 'stairMain', landing: 'stairLanding', topFoot: 'stairTop', topFootFlight: 'stairTop', topHead: 'stairTop', dist: 'stairDist', distTop: 'stairDist' };

/** A stair's positions, each bar as it is bent in the stair's section, as many as the width or the run takes. */
export function stairPieces(r: StairRow): ScheduleElement {
  return { key: r.key, name: r.name, ...(r.level !== undefined ? { level: r.level } : {}), family: 'stair', pieces: r.bars.map((b) => ({ kind: STAIR_KIND[b.role], count: b.count, shape: b.shape })) };
}

/** Every element's pieces, beams, columns, slabs, walls, footings, punching joints and stairs in that order, each family in the rows' order; a level with a slab plan gives its packages instead of its panels' layers. */
export function scheduleElements(rows: PieceRows, o: PieceOptions): ScheduleElement[] {
  const R = rulesFor(o.code).bends;
  const planned = new Set((rows.slabPlan ?? []).filter((p) => p.packages.length).map((p) => p.level));
  const inPlan = new Set((rows.slabPlan ?? []).filter((p) => p.packages.length).flatMap((p) => p.panels.map((x) => x.key)));
  return [
    ...rows.line.map((l) => linePieces(l, R)),
    ...rows.column.map((r) => columnPieces(rows.column, r, o, R)),
    ...(rows.slabPlan ?? []).filter((p) => planned.has(p.level)).map(levelPieces),
    ...rows.slab.filter((r) => !inPlan.has(r.key)).map((r) => slabPieces(r, o, R)),
    ...rows.slab.filter((r) => r.openingBars?.length).map((r) => slabOpeningPieces(r, R)),
    ...rows.slab.filter((r) => r.ribs?.length).map((r) => ribPieces(r, R)),
    ...rows.wall.map((r) => wallPieces(rows.wall, r, o, R)),
    ...(rows.footing ?? []).filter((r) => r.B > 0 && (!r.uncovered || ownStraps(r, rows.footing ?? []).length)).map((r) => footingPieces(r, rows.footing ?? [], R, rows.column)),
    ...(rows.punching ?? []).flatMap((r) => (r.figure?.reinforcement ? [punchingPieces(r, r.figure, o, R)] : [])),
    ...(rows.stair ?? []).filter((r) => !!r.design).map(stairPieces),
  ].map((e) => ({ ...e, pieces: e.pieces.filter((p) => p.count > 0) }));
}
