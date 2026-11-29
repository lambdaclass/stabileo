import { uiStore } from './ui.svelte';
import { modelStore } from './model.svelte';
import { buildingUi } from './building-ui.svelte';
import { t, tp } from '../i18n';
import type { Level } from '../model/grid';
import { typologyFamily } from '../model/building/typology-defaults';
import { storeyAt } from '../model/storeys';
import {
  beamAxis, beamFromFaces, beamFromRect, footprintAt, footprintCorners, footprintFromCorners, footprintFromSide,
  placeBeamOnPlan, placeColumnOnPlan, rectCorners, type Footprint, type P2, type PlanPlaced,
} from '../model/building/draw-on-plan';
import { framingAt, placeSlabOnPlan, slabFraming, type FramingAt, type SlabEdge } from '../model/building/slab-on-plan';
import { placeWallOnPlan } from '../model/building/wall-on-plan';
import { beamEnds, clipToSupports, supportCorners, supportsAtLevel, type Support } from '../model/building/plan-supports';
import { captureBand, captureRect } from '../model/building/template-capture';
import { segmentsNear, underlayLevelFor } from '../model/osnap';
import type { BuildingTool } from './building-ui.svelte';
import { isWallShape, polylineWalls, wallFromFootprint } from '../model/building/column-or-wall';
import { compositeSection, encased, profileOutline, sectionForProfile, type CompositeKind } from '../model/building/catalogue-section';
import { profileByName } from '../data/steel-profiles';

/** What the drawing bar draws: a column or a wall (one tool: the shape says which), a beam, a slab. */
export type PlanDrawKind = 'column' | 'beam' | 'slab';
export type ColumnMode = 'point' | 'corners' | 'side' | 'capture' | 'polyline';
export type BeamMode = 'rect' | 'capture' | 'axis' | 'faces';
export const PLAN_DRAW_KINDS: readonly PlanDrawKind[] = ['column', 'beam', 'slab'];
const TOOL_OF: Record<PlanDrawKind, BuildingTool> = { column: 'columns', beam: 'beams', slab: 'slabs' };

const NEED: Record<ColumnMode | BeamMode, number> = { point: 1, corners: 2, side: 3, capture: 1, polyline: Infinity, rect: 2, axis: 2, faces: 3 };

/** What a point snaps to while drawing on the plan, each turned on or off; `on` is all of them at once (F3). */
export const STRUCTURE_SNAPS = ['column', 'beam', 'node', 'axes', 'grid'] as const;
export type StructureSnap = (typeof STRUCTURE_SNAPS)[number];
const SNAP_KEY = 'stabileo-plan-snaps';
const snapDefaults = { on: true, template: true, column: true, beam: true, node: true, axes: true, grid: false };
const snap = $state<typeof snapDefaults>((() => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SNAP_KEY) : null;
    if (raw) return { ...snapDefaults, ...(JSON.parse(raw) as Partial<typeof snapDefaults>) };
  } catch { /* private mode, or a value from elsewhere */ }
  return { ...snapDefaults };
})());
function saveSnaps() { try { localStorage.setItem(SNAP_KEY, JSON.stringify(snap)); } catch { /* not kept */ } }

let kind = $state<PlanDrawKind | null>(null);
/** What the last click placed, said in the bar rather than in a toast over the drawing. */
let last = $state('');
let points = $state<P2[]>([]);
let hover = $state<P2 | null>(null);
let typed = $state('');
let ortho = $state(false);
/** Ortho kept on (F8), as Shift holds it while pressed. */
let orthoLock = $state(false);
const column = $state({
  mode: 'corners' as ColumnMode, b: 0.3, h: 0.3, angle: 0, fixedPoint: [0, 0] as [number, number], levelFrom: '', levelTo: '', fixBase: true,
  typology: 'concrete', sectionId: null as number | null,
  /** Column or wall: by its shape (`auto`), or as the person says. */
  as: 'auto' as 'auto' | 'column' | 'wall',
  /** A steel column's profile, and a composite's kind and profile (`model/building/catalogue-section.ts`). */
  profile: 'HEB 200', composite: { kind: 'encasedRect' as CompositeKind, profile: 'HEB 160' },
  wallTypology: 'concrete', wallThickness: 0.2, wallAlign: 0 as -1 | 0 | 1, wallMesh: 1,
});
const beam = $state({ mode: 'rect' as BeamMode, width: 0.2, height: 0.5, align: 0 as -1 | 0 | 1, topFlush: true, typology: 'dropped', sectionId: null as number | null });
const slab = $state({ thickness: 0.15, typology: 'solid' });
/** What can carry a slab on the level being drawn, read once per model change rather than on every pointer move. */
let framingCache: { key: string; at: FramingAt } | null = null;
let modeBefore: 'wireframe' | 'solid' | 'sections' | null = null;
/** What a beam on the level drawn can frame into, read once per model change. */
let supportsCache: { key: string; list: Support[] } | null = null;
function supports(z: number): Support[] {
  const key = `${modelStore.modelVersion}:${z}`;
  if (supportsCache?.key !== key) supportsCache = { key, list: supportsAtLevel(z) };
  return supportsCache.list;
}

/** The template a click on this storey captures: its own, else the one it borrows from below. */
function templateNear(): ((x: number, y: number, r: number) => Array<[[number, number], [number, number]]>) | null {
  const z = underlayLevelFor(modelStore.underlays, uiStore.nodeCreateZ);
  return z === null ? null : (x, y, r) => segmentsNear(modelStore.underlays, x, y, r, z);
}
let captureCache: { key: string; column: Footprint | null; beam: { a: P2; b: P2; width: number } | null } | null = null;
/** What a click at `p` captures on the template: the column outline around it, or the beam in the wall band it is in. */
function captured(p: P2): { column: Footprint | null; beam: { a: P2; b: P2; width: number } | null } {
  const key = `${modelStore.modelVersion}:${uiStore.nodeCreateZ}:${kind}:${p.x.toFixed(4)},${p.y.toFixed(4)}`;
  if (captureCache?.key === key) return captureCache;
  const near = templateNear();
  let column: Footprint | null = null, beam: { a: P2; b: P2; width: number } | null = null;
  if (near && kind === 'column') column = captureRect(near, p);
  if (near && kind === 'beam') {
    const band = captureBand(near, p);
    const ceiling = beamLevel();
    if (band && ceiling) beam = { ...clipToSupports(band.a, band.b, p, supports(ceiling.z)), width: band.width };
  }
  captureCache = { key, column, beam };
  return captureCache;
}

const levels = (): Level[] => [...(modelStore.grid?.levels ?? [])].sort((a, b) => a.z - b.z);
const levelHere = (): Level | undefined => levels().find((l) => Math.abs(l.z - uiStore.nodeCreateZ) < 1e-6);
/** A storey's beams frame its ceiling: the next level up, or the level itself on the top one. */
const beamLevel = (): Level | undefined => (levelHere() ? storeyAt(levels(), uiStore.nodeCreateZ).ceiling ?? levelHere() : undefined);

/** Whether the next point draws a line from the last one, which is what Shift squares. */
const linear = () => (points.length === 1 && ((kind === 'beam' && beam.mode !== 'rect') || (kind === 'column' && column.mode === 'side')))
  || (points.length >= 1 && kind === 'column' && column.mode === 'polyline');

function constrain(p: P2): P2 {
  const last = points[points.length - 1];
  if (!(ortho || orthoLock) || !last || !linear()) return p;
  return Math.abs(p.x - last.x) >= Math.abs(p.y - last.y) ? { x: p.x, y: last.y } : { x: last.x, y: p.y };
}

/** The beam the points and the pointer give, before its ends are carried to what they frame into. */
function beamShape(pts: readonly P2[]): { a: P2; b: P2; width: number } | null {
  if (beam.mode === 'capture') return beamLine(pts);
  if (beam.mode === 'faces' && pts.length < 3) return null;
  return pts.length >= 2 ? beamLine(pts) : null;
}

const mode = (): ColumnMode | BeamMode => (kind === 'column' ? column.mode : kind === 'beam' ? beam.mode : 'rect');

function band(a: P2, b: P2, width: number): P2[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1e-9) return [];
  const n = { x: -(b.y - a.y) / L * width / 2, y: (b.x - a.x) / L * width / 2 };
  return [{ x: a.x - n.x, y: a.y - n.y }, { x: b.x - n.x, y: b.y - n.y }, { x: b.x + n.x, y: b.y + n.y }, { x: a.x + n.x, y: a.y + n.y }];
}

/** Whether a column drawn as `f` goes as a wall: only concrete is drawn as walls. */
const goesAsWall = (f: Footprint): boolean => column.typology === 'concrete' && (column.as === 'wall' || (column.as === 'auto' && isWallShape(f)));

/** The model section a column of this typology is built with, for the footprint drawn; null for one cut to the drawn rectangle. */
function columnSection(f: Footprint): number | null {
  if (column.sectionId !== null) return column.sectionId;
  if (column.typology === 'steel') return sectionForProfile(column.profile);
  if (column.typology === 'composite') return compositeSection({ ...column.composite, b: f.b, h: f.h, concreteId: buildingUi.material('column') });
  return null;
}

/** The storeys a column or a wall drawn on this storey spans: the ones chosen, else this one to its ceiling. */
function span(): { from: string; to: string } {
  const all = levels();
  const from = column.levelFrom || levelHere()?.id || '';
  const start = all.find((l) => l.id === from);
  return { from, to: column.levelTo || all.find((l) => l.z > (start?.z ?? Infinity) + 1e-6)?.id || '' };
}

function placeWalls(lines: Array<{ a: P2; b: P2 }>, thickness: number) {
  const { from, to } = span();
  let made = 0, shells = 0, refused: string | undefined;
  modelStore.batch(() => {
    for (const l of lines) {
      const r = placeWallOnPlan({ a: l.a, b: l.b, thickness, levels: levels(), levelFrom: from, levelTo: to,
        materialId: buildingUi.material('wall'), meshSize: column.wallMesh, typology: column.wallTypology, fixBase: column.fixBase });
      made += r.created; shells += r.shells; refused ??= r.refused;
    }
  });
  if (made === 0) uiStore.toast(t(refused === 'size' || refused === 'levels' ? `planDraw.refused.${refused}` : `building.refused.${refused ?? 'cannotMesh'}`), 'error');
  else last = `✓ ${tp('planDraw.placed.walls', { n: lines.length, shells })}`;
}

function columnFootprint(pts: readonly P2[]): Footprint | null {
  if (column.mode === 'polyline') return null;
  if (column.mode === 'capture') return pts[0] ? captured(pts[0]).column : null;
  if (column.mode === 'point') return pts[0] ? footprintAt(pts[0], column.b, column.h, column.angle, column.fixedPoint) : null;
  if (column.mode === 'corners') return pts.length >= 2 ? footprintFromCorners(pts[0]!, pts[1]!) : null;
  return pts.length >= 3 ? footprintFromSide(pts[0]!, pts[1]!, pts[2]!) : null;
}

function beamLine(pts: readonly P2[]): { a: P2; b: P2; width: number } | null {
  if (beam.mode === 'capture') return pts[0] ? captured(pts[0]).beam : null;
  if (beam.mode === 'rect') return pts.length >= 2 ? beamFromRect(pts[0]!, pts[1]!) : null;
  if (beam.mode === 'axis') return pts.length >= 2 ? { ...beamAxis(pts[0]!, pts[1]!, beam.width, beam.align), width: beam.width } : null;
  return pts.length >= 3 ? beamFromFaces(pts[0]!, pts[1]!, pts[2]!) : null;
}

function report(r: PlanPlaced, what: 'column' | 'beam'): boolean {
  if (r.refused) uiStore.toast(t(`planDraw.refused.${r.refused}`), 'error');
  else if (r.created === 0) uiStore.toast(t('planDraw.nothing'), 'info');
  else last = `✓ ${(r.groupId !== undefined ? modelStore.model.groups.get(r.groupId)?.name : undefined) ?? tp(`planDraw.placed.${what}`, { n: r.bars.length })}`;
  return !r.refused;
}

function commit(pts: P2[]) {
  const level = levelHere();
  if (kind === 'column') {
    const f = columnFootprint(pts);
    points = [];
    if (!f) { uiStore.toast(t(column.mode === 'capture' ? 'planDraw.refused.noOutline' : 'planDraw.refused.size'), 'error'); return; }
    if (!level) { uiStore.toast(t('planDraw.refused.levels'), 'error'); return; }
    if (goesAsWall(f)) { const w = wallFromFootprint(f); placeWalls([w], w.thickness); return; }
    const { from, to } = span();
    const sectionId = columnSection(f);
    if ((column.typology === 'steel' || column.typology === 'composite') && sectionId === null) { uiStore.toast(t('planDraw.refused.profile'), 'error'); return; }
    const materialId = buildingUi.materialFor(typologyFamily('column', column.typology), 'column');
    const placed = report(placeColumnOnPlan({
      footprint: f, fixedPoint: column.fixedPoint, levels: levels(), levelFrom: from, levelTo: to, materialId,
      typology: column.typology, fixBase: column.fixBase, ...(sectionId !== null ? { sectionId } : {}),
    }), 'column');
    if (placed && column.mode !== 'point' && sectionId === null) { column.b = Math.round(f.b * 100) / 100; column.h = Math.round(f.h * 100) / 100; }
    return;
  }
  const ceiling = beamLevel();
  if (kind === 'slab') {
    points = [];
    if (!ceiling) { uiStore.toast(t('planDraw.noLevel'), 'error'); return; }
    const r = placeSlabOnPlan({ corners: rectCorners(pts[0]!, pts[1]!), level: ceiling, thickness: slab.thickness, materialId: buildingUi.material('slab'), typology: slab.typology });
    if (r.refused) { uiStore.toast(t(`planDraw.refused.${r.refused}`), 'error'); return; }
    const free = r.edges.filter((e) => e.support === 'free').length;
    if (free) uiStore.toast(tp('planDraw.placed.slabFree', { n: free, level: ceiling.name }), 'info');
    last = `✓ ${free ? tp('planDraw.placed.slabFree', { n: free, level: ceiling.name }) : tp('planDraw.placed.slab', { level: ceiling.name })}`;
    return;
  }
  const line = beamLine(pts);
  if (!ceiling) { uiStore.toast(t('planDraw.noLevel'), 'error'); points = []; return; }
  if (!line) { uiStore.toast(t(beam.mode === 'capture' ? 'planDraw.refused.noBand' : 'planDraw.refused.size'), 'error'); points = []; return; }
  const materialId = buildingUi.materialFor(typologyFamily('beam', beam.typology), 'beam');
  const placed = report(placeBeamOnPlan({
    a: line.a, b: line.b, width: line.width, height: beam.height, level: ceiling, materialId, typology: beam.typology, topFlush: beam.topFlush,
    ...(beam.sectionId !== null ? { sectionId: beam.sectionId } : {}),
  }), 'beam');
  if (placed && beam.mode !== 'axis' && beam.sectionId === null) beam.width = Math.round(line.width * 100) / 100;
  points = placed && beam.mode === 'axis' ? [pts[1]!] : [];
}

export const planDraw = {
  get active() { return kind !== null; },
  get last() { return last; },
  get kind() { return kind; },
  get points() { return points; },
  get hover() { return hover; },
  set hover(p: P2 | null) { hover = p ? constrain(p) : null; },
  get typed() { return typed; },
  get ortho() { return ortho; },
  set ortho(v: boolean) { ortho = v; },
  get orthoLock() { return orthoLock; },
  set orthoLock(v: boolean) { orthoLock = v; },
  /** The snaps, read by the viewport; set through `setSnap`, which keeps them for the next visit. */
  get snap(): Readonly<typeof snapDefaults> { return snap; },
  setSnap(k: keyof typeof snapDefaults, v: boolean) { snap[k] = v; saveSnaps(); },
  column,
  beam,
  slab,
  get levels() { return levels(); },
  /**
   * A column typology chosen: steel and filled-tube composites are placed by their fixed point at
   * the profile's size; concrete, timber and encased composites are drawn.
   */
  setTypology(tp: string) {
    column.typology = tp;
    column.sectionId = null;
    const placedByPoint = tp === 'steel' || (tp === 'composite' && !encased(column.composite.kind));
    const prof = profileByName(tp === 'steel' ? column.profile : column.composite.profile);
    if (placedByPoint && prof) { column.b = prof.b / 1000; column.h = prof.h / 1000; }
    if (placedByPoint) column.mode = 'point';
    else if (column.mode === 'point') column.mode = 'corners';
    points = [];
  },
  /** What the column being drawn will be, read from its shape: column, wall, or not yet known. */
  get becomes(): 'column' | 'wall' | null {
    if (kind !== 'column') return null;
    if (column.mode === 'polyline') return 'wall';
    const f = columnFootprint(hover ? [...points, hover] : points);
    return f ? (goesAsWall(f) ? 'wall' : 'column') : null;
  },
  /** The polyline walls drawn so far, placed; the polyline is done. */
  finish(): boolean {
    if (kind !== 'column' || column.mode !== 'polyline' || points.length < 2) return false;
    const pts = points;
    points = []; typed = '';
    placeWalls(polylineWalls(pts, column.wallThickness, column.wallAlign), column.wallThickness);
    return true;
  },
  /** Whether a click captures what is around it on the template, so the pointer is not snapped. */
  get capturing() { return mode() === 'capture'; },
  /** Whether the storey has a template to capture outlines and wall bands from. */
  get canCapture() { return underlayLevelFor(modelStore.underlays, uiStore.nodeCreateZ) !== null; },
  /** The level the next click lands on: the storey's floor for a column, its ceiling for a beam. */
  get z(): number { return kind === 'beam' || kind === 'slab' ? beamLevel()?.z ?? uiStore.nodeCreateZ : uiStore.nodeCreateZ; },
  /** The level a beam or a slab is placed on, while drawing them. */
  get beamLevel(): Level | undefined { return kind === 'beam' || kind === 'slab' ? beamLevel() : undefined; },
  /** The sides of the slab the next click would place, and what carries each. */
  get slabEdges(): SlabEdge[] {
    if (kind !== 'slab' || points.length !== 1 || !hover) return [];
    const z = beamLevel()?.z;
    if (z === undefined) return [];
    const key = `${modelStore.modelVersion}:${z}`;
    if (framingCache?.key !== key) framingCache = { key, at: framingAt(z) };
    return slabFraming(rectCorners(points[0]!, hover), z, framingCache.at);
  },
  /** Another kind drawn on the same storey; the Building panel shows its tool. */
  switchTo(k: PlanDrawKind) {
    if (kind === k) return;
    this.start(k);
    buildingUi.tool = TOOL_OF[k];
  },
  /** What the beam the pointer gives frames into at each end, outlined, and the two names. */
  get frames(): { outlines: P2[][]; text: string } | null {
    if (kind !== 'beam') return null;
    const line = beamShape(hover ? [...points, hover] : points);
    const ceiling = beamLevel();
    if (!line || !ceiling) return null;
    const e = beamEnds(line.a, line.b, supports(ceiling.z));
    const name = (s: Support | null) => (s ? s.name ?? t(`planDraw.support.${s.kind}`) : t('planDraw.support.none'));
    const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
    return { outlines: [e.start, e.end].filter((x): x is Support => !!x).map(supportCorners), text: `${name(e.start)} → ${name(e.end)} · ${L.toFixed(2)} × ${line.width.toFixed(2)} m` };
  },
  /** What a click needs next, as a key of `planDraw.step.*`. */
  get step(): string {
    const m = mode();
    if (m === 'capture') return `capture.${kind}`;
    if (m === 'polyline') return `polyline.${Math.min(points.length, 2)}`;
    return `${m}.${Math.min(points.length, NEED[m] - 1)}`;
  },
  start(k: PlanDrawKind) {
    kind = k; points = []; typed = ''; hover = null; ortho = false; last = '';
    uiStore.workingPlane = 'XY';
    uiStore.planView3D = true;
    uiStore.currentTool = 'pan';
    if (uiStore.renderMode3D !== 'sections') { modeBefore ??= uiStore.renderMode3D; uiStore.renderMode3D = 'sections'; }
  },
  stop() {
    if (kind === null) return;
    kind = null; points = []; typed = ''; hover = null; ortho = false;
    if (modeBefore) { uiStore.renderMode3D = modeBefore; modeBefore = null; }
  },
  /** What was half drawn is dropped: another storey was taken, and a rectangle cannot start on one and end on another. */
  drop() { points = []; typed = ''; },
  /** Another way of drawing: what was half drawn the other way is dropped. */
  setMode(m: ColumnMode | BeamMode) {
    if (kind === 'column') column.mode = m as ColumnMode; else if (kind === 'beam') beam.mode = m as BeamMode;
    points = []; typed = '';
  },
  /** Whether a key typed now belongs to the drawing: a length, from a point, along a line. */
  get typing() { return linear(); },
  add(p: P2) {
    if (!kind) return;
    const q = constrain(p);
    const last = points[points.length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) < 1e-6) { if (this.finish()) return; return; }
    const first = points[0];
    if (kind === 'column' && column.mode === 'polyline' && first && points.length >= 2 && Math.hypot(q.x - first.x, q.y - first.y) < 1e-6) {
      points = [...points, q];
      this.finish();
      return;
    }
    const next = [...points, q];
    typed = '';
    if (next.length >= NEED[mode()]) commit(next);
    else points = next;
  },
  /** Back one point, or out of the tool with none. */
  back() {
    if (typed) { typed = typed.slice(0, -1); return; }
    if (points.length) points = points.slice(0, -1);
    else this.stop();
  },
  cancel() { if (points.length || typed) { points = []; typed = ''; } else this.stop(); },
  type(ch: string) { if (linear()) typed = (typed + ch).replace(',', '.'); },
  /** The length typed, from the last point towards the pointer. */
  enter() {
    const last = points[points.length - 1], len = parseFloat(typed);
    if (!last || !hover || !Number.isFinite(len) || len <= 0) { typed = ''; return; }
    const d = Math.hypot(hover.x - last.x, hover.y - last.y);
    if (d < 1e-9) return;
    this.add({ x: last.x + (hover.x - last.x) / d * len, y: last.y + (hover.y - last.y) / d * len });
  },
  /** The outline the next click would place, in plan. */
  get preview(): P2[] {
    if (!kind) return [];
    const pts = hover ? [...points, hover] : [...points];
    if (kind === 'column') {
      if (column.mode === 'polyline') return [];
      const f = columnFootprint(pts);
      const prof = f && column.mode === 'point' && (column.typology === 'steel' || column.typology === 'composite') ? profileOutline(column.typology === 'steel' ? column.profile : column.composite.profile) : null;
      if (f && prof) return prof.map(([x, y]) => ({ x: f.center.x + f.u.x * x + f.v.x * y, y: f.center.y + f.u.y * x + f.v.y * y }));
      if (f) return footprintCorners(f);
      return pts.length === 2 && column.mode === 'side' ? pts : [];
    }
    if (kind === 'slab') return pts.length >= 2 ? rectCorners(pts[0]!, pts[1]!) : [];
    const line = beamShape(pts);
    const ceiling = beamLevel();
    if (line) { const e = ceiling ? beamEnds(line.a, line.b, supports(ceiling.z)) : line; return band(e.a, e.b, line.width); }
    if (beam.mode === 'rect' && pts.length >= 2) return rectCorners(pts[0]!, pts[1]!);
    return beam.mode === 'faces' && pts.length === 2 ? pts : [];
  },
  /** Every outline the next click would place: one, or one per wall of a polyline. */
  get outlines(): P2[][] {
    if (kind === 'column' && column.mode === 'polyline') {
      const pts = hover ? [...points, hover] : [...points];
      return polylineWalls(pts, column.wallThickness, column.wallAlign).map((w) => band(w.a, w.b, column.wallThickness));
    }
    const one = this.preview;
    return one.length ? [one] : [];
  },
  /** A rectangle's two sides, from the first corner to the pointer, while one is drawn. */
  get size(): string | null {
    if (kind === 'column' && column.mode !== 'polyline') {
      const f = columnFootprint(hover ? [...points, hover] : points);
      if (!f) return null;
      const w = goesAsWall(f);
      const [a, b] = w ? [Math.max(f.b, f.h), Math.min(f.b, f.h)] : [f.b, f.h];
      return `${t(w ? 'planDraw.wall' : 'planDraw.column')} · ${a.toFixed(2)} × ${b.toFixed(2)} m`;
    }
    const rect = kind === 'slab' || (kind === 'beam' && beam.mode === 'rect');
    const p = points[0];
    return rect && points.length === 1 && p && hover ? `${Math.abs(hover.x - p.x).toFixed(2)} × ${Math.abs(hover.y - p.y).toFixed(2)} m` : null;
  },
  /** The length from the last point to the pointer, m. */
  get rubber(): number | null {
    const last = points[points.length - 1];
    return last && hover ? Math.hypot(hover.x - last.x, hover.y - last.y) : null;
  },
};
