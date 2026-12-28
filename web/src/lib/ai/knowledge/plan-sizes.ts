/**
 * A building on a plan predimensioned member by member, as it would be built: each beam line one
 * depth and width but where dropping it pays, each slab panel its own thickness by its spans and
 * the sides it rests on and is continuous over, kept within 2 cm of the panels it is continuous
 * with, and each column from the floors and the area it carries. The AI's sizes are replaced.
 */
import type { PlanBuildingSpec, PlanColumn } from '../../pro/ai-building/plan-spec';
import { roomsFromWalls } from '../../plan-reading/rooms';
import { area as polyArea, pointInPolygon } from '../../plan-reading/geometry';
import type { Pt } from '../../plan-reading/types';
import { isSeismic } from './building-sizes';
import { beamLines, fromPlan, lineSpans, spanRuns, type Beam } from './design-review';
import { columnFloorLoad, rcColumn } from './predimension';
import { beamLineSizes, DEFAULT_CODE, harmonizeSlabs, PANEL_SIDES, slabPanelThickness, type PanelSide, type RcOptions, type SlabPanel } from './rc-sizing';
import { param, RULES, type KnowledgeCode } from './rules';

/** `unsized`: the solid slabs left at their thickness: supports that do not say how they carry, an outline not found, or one that is not a rectangle. */
export interface PlanSizing { spec: PlanBuildingSpec; rules: string[]; unsized: Array<{ slab: number; reason: 'unsupported' | 'ambiguous' | 'geometry' | 'irregular' }> }

const TOL = 0.3;
const SUPPORT_TOL = 0.2;

export interface Box { x0: number; y0: number; x1: number; y1: number }
const boxOf = (pts: readonly (readonly [number, number])[]): Box => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export type Segment = readonly [readonly [number, number], readonly [number, number]];

/** How much of the stretch [lo, hi] of the line `at` (vertical: x = at) lies along the segments, as a share of it; overlapping segments count once. */
function coveredStretch(vertical: boolean, at: number, lo: number, hi: number, segs: readonly Segment[]): number {
  const parts: Array<[number, number]> = [];
  for (const [p, q] of segs) {
    const on = vertical ? Math.abs(p[0] - at) <= SUPPORT_TOL && Math.abs(q[0] - at) <= SUPPORT_TOL : Math.abs(p[1] - at) <= SUPPORT_TOL && Math.abs(q[1] - at) <= SUPPORT_TOL;
    if (!on) continue;
    const a = Math.max(lo, Math.min(vertical ? p[1] : p[0], vertical ? q[1] : q[0])), b = Math.min(hi, Math.max(vertical ? p[1] : p[0], vertical ? q[1] : q[0]));
    if (b > a) parts.push([a, b]);
  }
  parts.sort((x, y) => x[0] - y[0]);
  let sum = 0, end = -Infinity;
  for (const [a, b] of parts) { if (b <= end) continue; sum += b - Math.max(a, end); end = b; }
  return Math.min(1, sum / Math.max(1e-6, hi - lo));
}

const FACING: Record<PanelSide, PanelSide> = { x0: 'x1', x1: 'x0', y0: 'y1', y1: 'y0' };
const sideLine = (b: Box, side: PanelSide) => {
  const vertical = side === 'x0' || side === 'x1';
  return { vertical, at: b[side], lo: vertical ? b.y0 : b.x0, hi: vertical ? b.y1 : b.x1 };
};

/** Of `a`'s side, the stretch `b` lies against across it, or 0. */
function sharedStretch(a: Box, side: PanelSide, b: Box): number {
  const la = sideLine(a, side), lb = sideLine(b, FACING[side]);
  return Math.abs(la.at - lb.at) > TOL ? 0 : overlap(la.lo, la.hi, lb.lo, lb.hi);
}

/** An outline that fills its bounding box: a rectangle along the axes. */
function rectangular(ol: readonly Pt[]): boolean {
  const b = boxOf(ol);
  return Math.abs(polyArea(ol) - (b.x1 - b.x0) * (b.y1 - b.y0)) <= 0.01 * (b.x1 - b.x0) * (b.y1 - b.y0);
}

/** Why a solid slab of a level is not read as a panel: its outline is not found, or it is not a rectangle. */
export function unreadSlabs(s: PlanBuildingSpec, level: string): Array<{ slab: number; reason: 'geometry' | 'irregular' }> {
  const panels = planSlabPanels(s, level);
  const ids = s.slabs.flatMap((sl, i) => (sl.level === level && sl.type === 'solid' ? [i] : []));
  return ids.flatMap((slab, a) => {
    if (panels[a]) return [];
    const sl = s.slabs[slab]!;
    return [{ slab, reason: sl.outline && polyArea(sl.outline.map((p) => [p[0], p[1]] as Pt)) >= 0.5 ? 'irregular' as const : 'geometry' as const }];
  });
}

/** A slab of a level as a panel: its box, how it rests, and the slabs it is continuous with (indices into the level's list). */
export interface PlanPanel { slab: number; box: Box; panel: SlabPanel; continuousWith: number[] }

/**
 * Rectangular panels from their boxes and the beams and bearing walls under them. A side rests
 * when supports run along at least half of it. A side is continuous when it rests and the panels
 * against it cover at least the rule's share of it, together. Two panels are continuous with each
 * other when they lie against each other over a supported stretch of at least that share of the
 * shorter of their two sides: the same answer whichever is read first.
 */
export function panelsFromBoxes(boxes: ReadonlyArray<Box | null>, supports: readonly Segment[], partitions = false, code: KnowledgeCode = DEFAULT_CODE): Array<{ panel: SlabPanel; continuousWith: number[] } | null> {
  const share = param(RULES.rcSlabContinuity, 'minSharedEdge', code);
  return boxes.map((box, a) => {
    if (!box) return null;
    const rests = (side: PanelSide) => { const l = sideLine(box, side); return coveredStretch(l.vertical, l.at, l.lo, l.hi, supports) >= 0.5 - 1e-9; };
    const supported = Object.fromEntries(PANEL_SIDES.map((k) => [k, rests(k)])) as Record<PanelSide, boolean>;
    const continuous = Object.fromEntries(PANEL_SIDES.map((k) => {
      const l = sideLine(box, k);
      const against = boxes.reduce((t, other, b) => t + (b !== a && other ? sharedStretch(box, k, other) : 0), 0);
      return [k, supported[k] && against >= share * (l.hi - l.lo) - 1e-9];
    })) as Record<PanelSide, boolean>;
    const continuousWith = boxes.flatMap((other, b) => {
      if (b === a || !other) return [];
      return PANEL_SIDES.some((k) => {
        const shared = sharedStretch(box, k, other);
        if (shared <= 1e-9) return false;
        const la = sideLine(box, k), lb = sideLine(other, FACING[k]);
        const lo = Math.max(la.lo, lb.lo), hi = Math.min(la.hi, lb.hi);
        return shared >= share * Math.min(la.hi - la.lo, lb.hi - lb.lo) - 1e-9 && coveredStretch(la.vertical, la.at, lo, hi, supports) >= 0.5 - 1e-9;
      }) ? [b] : [];
    });
    return { panel: { xM: box.x1 - box.x0, yM: box.y1 - box.y0, supported, continuous, partitions }, continuousWith };
  });
}

/**
 * The solid slabs of a level as panels: each the face of the beams and bearing walls it lies in
 * (or its outline), how it rests on them and the neighbours it is continuous with. Null for a slab
 * no face holds.
 */
export function planSlabPanels(s: PlanBuildingSpec, level: string, code: KnowledgeCode = DEFAULT_CODE): Array<PlanPanel | null> {
  const idx = new Map(s.levels.map((l, k) => [l.name, k]));
  const k = idx.get(level) ?? 0;
  const ids = s.slabs.flatMap((sl, i) => (sl.level === level && sl.type === 'solid' ? [i] : []));
  const supports: Segment[] = [
    ...s.beams.filter((b) => b.level === level).map((b) => [b.from, b.to] as const),
    ...s.walls.filter((w) => w.type !== 'partition' && (idx.get(w.bottom) ?? 0) < k && (idx.get(w.top) ?? 0) >= k).map((w) => [w.from, w.to] as const),
  ];
  const faces = roomsFromWalls(supports.map(([a, b]) => ({ a: [a[0], a[1]] as Pt, b: [b[0], b[1]] as Pt })), { snap: 0.05, gap: 0, minArea: 0.5 });
  const outlines = ids.map((i) => {
    const sl = s.slabs[i]!;
    if (sl.outline) return sl.outline.map((p) => [p[0], p[1]] as Pt);
    return faces.find((f) => pointInPolygon([sl.at![0], sl.at![1]], f)) ?? null;
  });
  // Only a rectangle is read as a panel: an irregular outline is not given its bounding box's behaviour.
  const boxes = outlines.map((ol) => (ol && polyArea(ol) >= 0.5 && rectangular(ol) ? boxOf(ol) : null));
  const partitions = s.walls.some((w) => w.type !== 'concrete');
  return panelsFromBoxes(boxes, supports, partitions, code).map((p, a) => (p ? { slab: ids[a]!, box: boxes[a]!, ...p } : null));
}

/** The predimensioned building: the same members, every size from the rules. `ownLoads` as in `predimensionBuilding`. */
export function predimensionPlanBuilding(s: PlanBuildingSpec, o: { code?: KnowledgeCode; ownLoads?: boolean } = {}): PlanSizing {
  const code = o.code ?? DEFAULT_CODE;
  const seismic = isSeismic(s, code);
  const partitions = s.walls.some((w) => w.type !== 'concrete');
  const rc: RcOptions = { seismic, partitions, code };
  const frame = fromPlan(s, code);
  const idx = new Map(s.levels.map((l, k) => [l.name, k]));
  const used = new Set<string>();

  const beams = s.beams.map((b) => ({ ...b }));
  const frameBeams: Beam[] = beams.map((b) => ({ level: idx.get(b.level) ?? 0, a: b.from, b: b.to, w: b.b, d: b.h, flat: b.flat }));
  for (const line of beamLines(frameBeams)) for (const spans of spanRuns(lineSpans(line, frame.cols, frame.walls))) {
    const sized = beamLineSizes(spans.map((sp) => ({ spanM: sp.span, ends: sp.ends })), rc);
    used.add(RULES.rcBeamDepth.id).add(RULES.rcBeamLine.id).add(RULES.rcBeamWidth.id);
    if (seismic) used.add(RULES.rcBeamSeismic.id);
    beams.forEach((b, i) => {
      const fb = frameBeams[i]!;
      if (fb.flat || fb.level !== line.level) return;
      const ta = (fb.a[0] - line.origin[0]) * line.u[0] + (fb.a[1] - line.origin[1]) * line.u[1];
      const tb = (fb.b[0] - line.origin[0]) * line.u[0] + (fb.b[1] - line.origin[1]) * line.u[1];
      const off = Math.abs(-(fb.a[0] - line.origin[0]) * line.u[1] + (fb.a[1] - line.origin[1]) * line.u[0]);
      if (off > TOL / 3) return;
      const [lo, hi] = [Math.min(ta, tb), Math.max(ta, tb)];
      const mine = spans.map((sp, k) => (overlap(lo, hi, sp.t0, sp.t1) > 0.05 ? sized.depths[k]! : 0)).filter((d) => d > 0);
      if (!mine.length) return;
      b.h = Math.max(...mine);
      b.b = sized.width;
    });
  }

  const slabs = s.slabs.map((sl) => ({ ...sl }));
  const unsized: PlanSizing['unsized'] = [];
  for (const level of new Set(slabs.map((x) => x.level))) {
    const panels = planSlabPanels({ ...s, beams, slabs }, level, code);
    const sizes = panels.map((p) => (p ? slabPanelThickness(p.panel, rc) : null));
    sizes.forEach((z, a) => { if (z && z.thicknessM === null) unsized.push({ slab: panels[a]!.slab, reason: z.bearing.kind }); });
    unsized.push(...unreadSlabs({ ...s, beams, slabs }, level));
    // A panel left unsized keeps its thickness, and neither takes part in nor moves the continuity.
    const sized = (a: number) => sizes[a]?.thicknessM != null;
    const known = sizes.map((z, a) => (z?.thicknessM ?? (panels[a] ? s.slabs[panels[a]!.slab]!.thickness : 0)));
    const even = harmonizeSlabs(known, panels.flatMap((p, a) => (p && sized(a) ? p.continuousWith.filter((b) => b > a && sized(b)).map((b) => [a, b] as [number, number]) : [])), code);
    panels.forEach((p, a) => { if (p && sized(a)) slabs[p.slab]!.thickness = even[a]!; });
    if (sizes.some((z) => z?.thicknessM != null)) used.add(RULES.rcSlabThickness.id).add(RULES.rcSlabContinuity.id);
    if (partitions && sizes.some((z) => z?.oneWay)) used.add(RULES.rcSlabPartitions.id);
  }

  const floorLoad = s.liveLoad >= param(RULES.rcColumnArea, 'officeLiveFromKnM2', code) ? param(RULES.rcColumnArea, 'floorLoadKnM2', code) : param(RULES.rcColumnArea, 'housingFloorLoadKnM2', code);
  const thickest = Math.max(0, ...slabs.map((x) => x.thickness)), heaviest = beams.reduce((a, b) => (b.b * b.h > a.b * a.h ? b : a), { b: 0, h: 0 });
  const storeyH = (k: number) => (s.levels[k]?.z ?? 0) - (s.levels[k - 1]?.z ?? 0);
  const columns = s.columns.map((c): PlanColumn => {
    const lo = (idx.get(c.from) ?? 0) + 1;
    const same = s.columns.filter((x) => x !== c && (idx.get(x.from) ?? 0) + 1 <= lo && (idx.get(x.to) ?? 0) >= lo);
    const reach = (axis: 0 | 1, sign: number) => {
      const d = same.filter((x) => Math.abs(x.at[1 - axis]! - c.at[1 - axis]!) <= TOL && (x.at[axis]! - c.at[axis]!) * sign > TOL).map((x) => Math.abs(x.at[axis]! - c.at[axis]!));
      return d.length ? Math.min(...d) / 2 : 0;
    };
    const wx = reach(0, 1) + reach(0, -1), wy = reach(1, 1) + reach(1, -1);
    const missX = Number(reach(0, 1) === 0) + Number(reach(0, -1) === 0), missY = Number(reach(1, 1) === 0) + Number(reach(1, -1) === 0);
    const position = missX && missY ? 'corner' : missX || missY ? 'edge' : 'interior';
    const storeys = Math.max(1, s.levels.length - lo);
    const clear = Math.max(0, storeyH(lo) - Math.max(0, ...beams.filter((b) => idx.get(b.level) === lo).map((b) => b.h)));
    const ownWeight = (side: number) => side * side * param(RULES.rcColumnArea, 'concreteUnitWeightKnM3', code) * Math.max(...s.levels.slice(1).map((_, k) => storeyH(k + 1)));
    const floorLoadKnM2 = o.ownLoads ? columnFloorLoad(floorLoad, s, [wx, wy], thickest, heaviest, code) : floorLoad;
    let side = rcColumn(Math.max(wx * wy, 1), storeys, { corner: position === 'corner', position, clearHeightM: clear, seismic, floorLoadKnM2, code }).value;
    for (let pass = 0; pass < 2; pass++) side = rcColumn(Math.max(wx * wy, 1), storeys, { corner: position === 'corner', position, clearHeightM: clear, seismic, floorLoadKnM2, extraKn: ownWeight(side) * storeys, code }).value;
    return { ...c, b: side, h: side, angle: c.angle };
  });
  used.add(RULES.rcColumnArea.id).add(RULES.rcColumnSimplified.id);
  return { spec: { ...s, beams, slabs, columns }, rules: [...used], unsized };
}
