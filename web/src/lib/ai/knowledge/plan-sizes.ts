/**
 * A building on a plan predimensioned member by member, as it would be built: each beam line one
 * depth and width but where dropping it pays, each slab panel its own thickness by its spans and
 * the sides it rests on and is continuous over, kept within 2 cm of the panels it is continuous
 * with, and each column from the floors and the area it carries. The AI's sizes are replaced.
 */
import type { PlanBuildingSpec, PlanColumn, XY as PlanXY } from '../../pro/ai-building/plan-spec';
import { roomsFromWalls } from '../../plan-reading/rooms';
import { area as polyArea, pointInPolygon } from '../../plan-reading/geometry';
import type { Pt } from '../../plan-reading/types';
import { isSeismic } from './building-sizes';
import { beamLines, fromPlan, lineSpans, type Beam } from './design-review';
import { rcColumn } from './predimension';
import { beamLineSizes, harmonizeSlabs, slabPanelThickness, type Ends, type RcOptions, type SlabPanel } from './rc-sizing';
import { param, RULES, type KnowledgeCode } from './rules';

export interface PlanSizing { spec: PlanBuildingSpec; rules: string[] }

const TOL = 0.3;
const SUPPORT_TOL = 0.2;

interface Box { x0: number; y0: number; x1: number; y1: number }
const boxOf = (pts: readonly (readonly [number, number])[]): Box => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

type Side = 'x0' | 'x1' | 'y0' | 'y1';
const SIDES: readonly Side[] = ['x0', 'x1', 'y0', 'y1'];

/** How much of a box's side lies along the given segments, as a share of the side. */
function covered(b: Box, side: Side, segs: ReadonlyArray<readonly [PlanXY, PlanXY]>): number {
  const vertical = side === 'x0' || side === 'x1';
  const at = b[side], lo = vertical ? b.y0 : b.x0, hi = vertical ? b.y1 : b.x1;
  let sum = 0;
  for (const [p, q] of segs) {
    if (vertical && Math.abs(p[0] - at) <= SUPPORT_TOL && Math.abs(q[0] - at) <= SUPPORT_TOL) sum += overlap(Math.min(p[1], q[1]), Math.max(p[1], q[1]), lo, hi);
    if (!vertical && Math.abs(p[1] - at) <= SUPPORT_TOL && Math.abs(q[1] - at) <= SUPPORT_TOL) sum += overlap(Math.min(p[0], q[0]), Math.max(p[0], q[0]), lo, hi);
  }
  return Math.min(1, sum / Math.max(1e-6, hi - lo));
}

/** Whether `b` lies against `a`'s side and covers enough of it to be continuous with it. */
function continuousOver(a: Box, side: Side, b: Box, share: number): boolean {
  const vertical = side === 'x0' || side === 'x1';
  const facing: Side = side === 'x0' ? 'x1' : side === 'x1' ? 'x0' : side === 'y0' ? 'y1' : 'y0';
  if (Math.abs(a[side] - b[facing]) > TOL) return false;
  const lenA = vertical ? a.y1 - a.y0 : a.x1 - a.x0;
  const shared = vertical ? overlap(a.y0, a.y1, b.y0, b.y1) : overlap(a.x0, a.x1, b.x0, b.x1);
  return shared / lenA > share;
}

/** A solid slab of a level as a panel: its box, what it rests on, and the slabs it is continuous with (indices into the level's list). */
export interface PlanPanel { slab: number; box: Box; panel: SlabPanel; continuousWith: number[] }

/**
 * The solid slabs of a level as panels: each the face of the beams and bearing walls it lies in
 * (or its outline), the sides that rest on them, and the neighbours that cover enough of a side to
 * be continuous with it. Null for a slab no face holds.
 */
export function planSlabPanels(s: PlanBuildingSpec, level: string): Array<PlanPanel | null> {
  const idx = new Map(s.levels.map((l, k) => [l.name, k]));
  const k = idx.get(level) ?? 0;
  const ids = s.slabs.flatMap((sl, i) => (sl.level === level && sl.type === 'solid' ? [i] : []));
  const supports: Array<readonly [PlanXY, PlanXY]> = [
    ...s.beams.filter((b) => b.level === level).map((b) => [b.from, b.to] as const),
    ...s.walls.filter((w) => w.type !== 'partition' && (idx.get(w.bottom) ?? 0) < k && (idx.get(w.top) ?? 0) >= k).map((w) => [w.from, w.to] as const),
  ];
  const faces = roomsFromWalls(supports.map(([a, b]) => ({ a: [a[0], a[1]] as Pt, b: [b[0], b[1]] as Pt })), { snap: 0.05, gap: 0, minArea: 0.5 });
  const outlines = ids.map((i) => {
    const sl = s.slabs[i]!;
    if (sl.outline) return sl.outline.map((p) => [p[0], p[1]] as Pt);
    return faces.find((f) => pointInPolygon([sl.at![0], sl.at![1]], f)) ?? null;
  });
  const boxes = outlines.map((ol) => (ol && polyArea(ol) >= 0.5 ? boxOf(ol) : null));
  const share = param(RULES.rcSlabContinuity, 'minSharedEdge');
  return ids.map((slab, a) => {
    const box = boxes[a];
    if (!box) return null;
    const sx = box.x1 - box.x0, sy = box.y1 - box.y0;
    const supported = SIDES.filter((side) => covered(box, side, supports) >= 0.5).length;
    const cont = SIDES.map((side) => boxes.some((other, b) => b !== a && !!other && continuousOver(box, side, other, share)));
    const continuousWith = boxes.flatMap((other, b) => (b !== a && other && SIDES.some((side) => continuousOver(box, side, other, share)) ? [b] : []));
    const shortIsX = sx <= sy;
    const count = (v: boolean[]) => v.filter(Boolean).length as 0 | 1 | 2;
    const panel: SlabPanel = { shortM: Math.min(sx, sy), longM: Math.max(sx, sy), supported, continuousLong: count(shortIsX ? [cont[0]!, cont[1]!] : [cont[2]!, cont[3]!]), continuousShort: count(shortIsX ? [cont[2]!, cont[3]!] : [cont[0]!, cont[1]!]) };
    return { slab, box, panel, continuousWith };
  });
}

/** The predimensioned building: the same members, every size from the rules. */
export function predimensionPlanBuilding(s: PlanBuildingSpec, o: { code?: KnowledgeCode } = {}): PlanSizing {
  const seismic = isSeismic(s.seismicZone);
  const partitions = s.walls.some((w) => w.type !== 'concrete');
  const rc: RcOptions = { seismic, partitions, ...(o.code ? { code: o.code } : {}) };
  const frame = fromPlan(s);
  const idx = new Map(s.levels.map((l, k) => [l.name, k]));
  const used = new Set<string>();

  const beams = s.beams.map((b) => ({ ...b }));
  const frameBeams: Beam[] = beams.map((b) => ({ level: idx.get(b.level) ?? 0, a: b.from, b: b.to, w: b.b, d: b.h, flat: b.flat }));
  for (const line of beamLines(frameBeams)) {
    const spans = lineSpans(line, frame.cols, frame.walls);
    if (!spans.length) continue;
    const sized = beamLineSizes(spans.map((sp) => ({ spanM: sp.span, ends: sp.ends as Ends })), rc);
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
  for (const level of new Set(slabs.map((x) => x.level))) {
    const panels = planSlabPanels({ ...s, beams, slabs }, level);
    const known = panels.map((p) => (p ? slabPanelThickness({ ...p.panel, partitions }, rc).thicknessM : 0));
    const even = harmonizeSlabs(known, panels.flatMap((p, a) => (p ? p.continuousWith.filter((b) => b > a && panels[b]).map((b) => [a, b] as [number, number]) : [])));
    panels.forEach((p, a) => { if (p) slabs[p.slab]!.thickness = even[a]!; });
    if (panels.some(Boolean)) used.add(RULES.rcSlabThickness.id).add(RULES.rcSlabContinuity.id);
    if (partitions && panels.some(Boolean)) used.add(RULES.rcSlabPartitions.id);
  }

  const floorLoad = s.liveLoad >= param(RULES.rcColumnArea, 'officeLiveFromKnM2') ? param(RULES.rcColumnArea, 'floorLoadKnM2') : param(RULES.rcColumnArea, 'housingFloorLoadKnM2');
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
    const ownWeight = (side: number) => side * side * param(RULES.rcColumnArea, 'concreteUnitWeightKnM3') * Math.max(...s.levels.slice(1).map((_, k) => storeyH(k + 1)));
    let side = rcColumn(Math.max(wx * wy, 1), storeys, { corner: position === 'corner', position, clearHeightM: clear, seismic, floorLoadKnM2: floorLoad }).value;
    for (let pass = 0; pass < 2; pass++) side = rcColumn(Math.max(wx * wy, 1), storeys, { corner: position === 'corner', position, clearHeightM: clear, seismic, floorLoadKnM2: floorLoad, extraKn: ownWeight(side) * storeys }).value;
    return { ...c, b: side, h: side, angle: c.angle };
  });
  used.add(RULES.rcColumnArea.id).add(RULES.rcColumnSimplified.id);
  return { spec: { ...s, beams, slabs, columns }, rules: [...used] };
}
