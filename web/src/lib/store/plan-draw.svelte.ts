import { uiStore } from './ui.svelte';
import { fmtAt, fromQ, lengthSaid } from './display-units.svelte';
import { modelStore } from './model.svelte';
import { buildingUi } from './building-ui.svelte';
import { t, tp } from '../i18n';
import type { Level } from '../model/grid';
import { beamAxisZ, typologyFamily } from '../model/building/typology-defaults';
import { storeyAt } from '../model/storeys';
import {
  beamAxis, beamFromFaces, beamFromRect, distToSegment, footprintAt, footprintCorners, footprintFromCorners, footprintFromSide,
  placeBeamOnPlan, placeBraceOnPlan, placeColumnOnPlan, rectCorners, type Footprint, type P2, type PlanPlaced,
} from '../model/building/draw-on-plan';
import { patchGroupData } from '../model/building/declare';
import { framingAt, placeSlabOnPlan, slabFraming, slabOutlineOnPlan, slabSides, type FramingAt, type SlabEdge } from '../model/building/slab-on-plan';
import { slabOutlines } from '../model/building/slab-outlines';
import { slabSupport } from '../model/building/slab-support';
import { insidePolygon, openPanelsAt, panelAround, panelsAt } from '../model/building/slab-panels';
import { DEFAULT_RIBS, seatSlabSystem } from '../model/building/slab-systems';
import { angleName, lineDegrees, spanDegrees } from '../model/building/slab-span';
import { physicalPlates, setPlateHoles } from './physical-plates';
import { placeWallOnPlan, setWallOpenings, wallStorey, type WallStorey } from '../model/building/wall-on-plan';
import { DEFAULT_MASONRY, type WallMasonry } from '../model/building/masonry-units';
import { beamEnds, clipToSupports, supportCorners, supportsAtLevel, type Support } from '../model/building/plan-supports';
import { captureBand, captureRect } from '../model/building/template-capture';
import { segmentsNear, underlayLevelFor } from '../model/osnap';
import type { BuildingTool } from './building-ui.svelte';
import { isWallShape, polylineWalls, wallFromFootprint, WALL_RATIO } from '../model/building/column-or-wall';
import { compositeSection, encased, profileOutline, sectionForProfile, type CompositeKind } from '../model/building/catalogue-section';
import { profileByName } from '../data/steel-profiles';
import { aided, typedPoint } from '../model/building/drafting-input';
import { planTyped } from '../axes/plan-names';
import { layoutCirculation, flightCorners3, type CirculationLayout, type CirculationSpec, type PieceKind } from '../model/building/circulation';
import { placeCirculation, placeCirculationAsLoads } from '../model/building/circulation-on-plan';
import type { LandingRest } from '../model/building/landing-rest';
import { planLoadPatch, placePlanLoad } from '../model/building/load-on-plan';
import { panelsWithoutSlab } from '../model/building/review';
import { placeBoundaryOnPlan } from '../model/building/boundary-on-plan';
import { beamFitOnSlabs, fitEdgeBeams, slabsAlongLine } from '../model/building/edit-physical';

/** What the drawing bar draws: a column or a wall (one tool: the shape says which), a beam, a slab. */
export type PlanDrawKind = 'column' | 'beam' | 'slab' | 'stair' | 'load';
/** `opening`: a door or window cut in a wall of the storey, by two points along it. */
export type ColumnMode = 'point' | 'corners' | 'side' | 'capture' | 'polyline' | 'opening';
export type BeamMode = 'rect' | 'capture' | 'axis' | 'faces' | 'diagonal';
/** A slab by a click in a panel, as a rectangle, as a polygon, or a hole cut in one as a polygon (`hole`) or a rectangle (`holeRect`). */
export type SlabMode = 'panel' | 'rect' | 'polygon' | 'hole' | 'holeRect';
export type LoadMode = 'point' | 'line' | 'rect' | 'polygon';
export const PLAN_DRAW_KINDS: readonly PlanDrawKind[] = ['column', 'beam', 'slab', 'stair', 'load'];
/** The Building step each kind is drawn from; a load is drawn from any. */
const TOOL_OF: Partial<Record<PlanDrawKind, BuildingTool>> = { column: 'columns', beam: 'beams', slab: 'slabs', stair: 'stairs' };

const NEED: Record<ColumnMode | BeamMode | SlabMode | LoadMode | 'path', number> = { path: Infinity, line: 2,  point: 1, corners: 2, side: 3, capture: 1, polyline: Infinity, rect: 2, axis: 2, faces: 3, diagonal: 2, panel: 1, polygon: Infinity, hole: Infinity, holeRect: 2, opening: 2 };

/** A stair or ramp being drawn: its width, the riser aimed at, the levels it joins, and what each next side is. */
const stair = $state({
  width: 1.2, riserTarget: 0.175, maxSlope: 0.08, waist: 0.15, from: '', to: '',
  firstRiser: null as number | null, lastRiser: null as number | null,
  /** What the next side drawn is; R switches it while drawing. */
  next: 'stairs' as PieceKind,
  kinds: [] as PieceKind[],
  risers: {} as Record<number, number>,
  /** Solved apart, its reactions put on what carries it (`placeCirculationAsLoads`), with this live load, kN/m² of plan. */
  asLoads: false, live: 3,
  /** What a landing rests on besides its flights (`landing-rest.ts`). */
  landing: 'free' as LandingRest,
});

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

/** The drafting aids of the status bar: polar angles, object tracking and the direction lines are drawn in. */
const AIDS_KEY = 'stabileo-plan-aids';
const aidsDefaults = { polar: false, polarStep: 15, track: false, direction: 'free' as 'free' | 'x' | 'y' };
const aids = $state<typeof aidsDefaults>((() => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AIDS_KEY) : null;
    if (raw) return { ...aidsDefaults, ...(JSON.parse(raw) as Partial<typeof aidsDefaults>) };
  } catch { /* private mode, or a value from elsewhere */ }
  return { ...aidsDefaults };
})());
function saveAids() { try { localStorage.setItem(AIDS_KEY, JSON.stringify(aids)); } catch { /* not kept */ } }
/** Points the pointer rested on, for object tracking: the last few. */
let acquired = $state<P2[]>([]);

let kind = $state<PlanDrawKind | null>(null);
/** What the last click placed, said in the bar rather than in a toast over the drawing. */
let last = $state('');
let points = $state<P2[]>([]);
let hover = $state<P2 | null>(null);
let rawHover: P2 | null = null;
const reconstrain = () => { hover = rawHover ? constrain(rawHover) : null; };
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
  wallTypology: 'concrete', wallMasonry: { ...DEFAULT_MASONRY } as WallMasonry, wallThickness: 0.2, wallAlign: 0 as -1 | 0 | 1, wallMesh: 1,
  /** The opening cut by the `opening` mode: a door from the floor, or a window over its sill, m. */
  opening: { sill: 0, height: 2.1 },
});
const beam = $state({ mode: 'rect' as BeamMode, width: 0.2, height: 0.5, align: 0 as -1 | 0 | 1, typology: 'dropped', sectionId: null as number | null, profile: 'IPE 300', braceProfile: 'UPN 120' });
/** A load drawn on the plan (`model/building/load-on-plan.ts`): its value, its case, and the strip or patch it is spread over. */
const load = $state({ mode: 'rect' as LoadMode, value: 2, caseId: null as number | null, width: 0.15, size: 0.2 });
const slab = $state({
  thickness: 0.15, typology: 'solid', mode: 'panel' as SlabMode,
  /** Raised from the storey's level, m: the slabs and beams drawn next sit that much higher. */
  rise: 0,
  ribs: { ...DEFAULT_RIBS },
  /** The direction its joists, planks, deck ribs or a waffle's first ribs run, degrees from X. */
  angle: 0,
  /** A composite slab's deck, from `slab-catalogue.ts`. */
  deck: '60',
  /** A hollow-core plank's width, m. */
  plankWidth: 1.2,
  /** A slab on grade's modulus of subgrade reaction, kN/m³ (`subgrade.ts`). */
  subgrade: 40_000,
});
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
  if (near && kind === 'column') {
    column = captureRect(near, p);
    // No closed outline around the click: the band between a wall's two faces, a leg of a core's U or an L.
    const band = column ? null : captureBand(near, p);
    if (band) {
      const L = Math.hypot(band.b.x - band.a.x, band.b.y - band.a.y);
      if (L > WALL_RATIO * band.width) column = { center: { x: (band.a.x + band.b.x) / 2, y: (band.a.y + band.b.y) / 2 }, u: band.u, v: { x: -band.u.y, y: band.u.x }, b: L, h: band.width };
    }
  }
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
const linear = () => (points.length === 1 && ((kind === 'beam' && beam.mode !== 'rect' && beam.mode !== 'capture') || (kind === 'column' && column.mode === 'side')))
  || (points.length === 1 && kind === 'load' && load.mode === 'line')
  || (points.length >= 1 && ((kind === 'column' && column.mode === 'polyline') || kind === 'stair' || (kind === 'slab' && (slab.mode === 'polygon' || slab.mode === 'hole')) || (kind === 'load' && load.mode === 'polygon')));
/** Drawn point by point until finished: a wall's polyline, a slab's or a hole's polygon, a stair's walking line. */
const open = () => (kind === 'column' && column.mode === 'polyline') || kind === 'stair' || (kind === 'slab' && (slab.mode === 'polygon' || slab.mode === 'hole')) || (kind === 'load' && load.mode === 'polygon');

/** The stair's spec for a walking line: from the storey's floor to its ceiling unless other levels are chosen. */
function circulationSpec(path: P2[]): CirculationSpec | null {
  const all = levels();
  const floor = all.find((l) => l.id === stair.from) ?? levelHere();
  const top = all.find((l) => l.id === stair.to) ?? (floor ? storeyAt(all, floor.z).ceiling ?? undefined : undefined);
  if (!floor || !top || path.length < 2) return null;
  return {
    path, kinds: path.slice(1).map((_, i) => stair.kinds[i] ?? stair.next), width: stair.width, zFrom: floor.z, zTo: top.z,
    riserTarget: stair.riserTarget, risers: stair.risers, maxSlope: stair.maxSlope,
    ...(stair.firstRiser !== null ? { firstRiser: stair.firstRiser } : {}), ...(stair.lastRiser !== null ? { lastRiser: stair.lastRiser } : {}),
  };
}

let panelCache: { key: string; panels: number[][] } | null = null;
let emptyCache: { key: string; list: Array<{ outline: P2[]; center: P2 }> } | null = null;
function panels(z: number): number[][] {
  const key = `${modelStore.modelVersion}:${z}`;
  if (panelCache?.key !== key) panelCache = { key, panels: panelsAt(z) };
  return panelCache.panels;
}
let openCache: { key: string; panels: number[][] } | null = null;
/** The panels with their open sides closed between columns and along other slabs' free sides. */
function openPanels(z: number): number[][] {
  const key = `${modelStore.modelVersion}:${z}`;
  if (openCache?.key !== key) {
    const free = slabOutlines().filter((o) => Math.abs(o.z - z) < 1e-6).flatMap((o) => slabSides(o).filter((e) => e.support === 'free').map((e) => [e.a, e.b] as [P2, P2]));
    openCache = { key, panels: openPanelsAt(z, free) };
  }
  return openCache.panels;
}
/** The panel a click at `p` takes: the closed one around it, else the open one. */
const panelAt = (p: P2, z: number): P2[] | null => panelAround(p, z, panels(z)) ?? panelAround(p, z, openPanels(z));

/** A point asked for by an edit (`model/building/edit-physical.ts`): taken with the snaps and aids, then handed to `run`. */
export interface PlanPick {
  action: string; from: P2 | null; z: number; run: (p: P2) => string | null;
  /** The slab outline the point would give, to show which of its sides would rest on what; `self` is that slab. */
  outline?: (p: P2) => P2[]; self?: number;
}
let pick = $state<PlanPick | null>(null);
/** The kind drawn when a right click stopped the drawing, to take it up again with one click. */
let paused = $state<PlanDrawKind | null>(null);

/** A typed point goes where it was typed, aids or not. */
let exact = false;
function constrain(p: P2): P2 {
  if (pick) return exact || !pick.from ? p : aided(p, pick.from, { ortho: ortho || orthoLock, polar: aids.polar, polarStep: aids.polarStep, direction: aids.direction });
  const last = points[points.length - 1];
  if (exact || !last || !linear()) return p;
  return aided(p, last, { ortho: ortho || orthoLock, polar: aids.polar, polarStep: aids.polarStep, direction: aids.direction });
}

/** The beam the points and the pointer give, before its ends are carried to what they frame into. */
function beamShape(pts: readonly P2[]): { a: P2; b: P2; width: number } | null {
  if (beam.mode === 'capture') return beamLine(pts);
  if (beam.mode === 'faces' && pts.length < 3) return null;
  return pts.length >= 2 ? beamLine(pts) : null;
}

const mode = (): ColumnMode | BeamMode | SlabMode | LoadMode | 'path' => (kind === 'column' ? column.mode : kind === 'beam' ? beam.mode : kind === 'stair' ? 'path' : kind === 'load' ? load.mode : slab.mode);
/** The load case a drawn load goes in: the one chosen, else the first live case, else the first. */
const loadCase = (): number | null => {
  const cases = modelStore.model.loadCases;
  return cases.find((c) => c.id === load.caseId)?.id ?? cases.find((c) => c.type === 'L')?.id ?? cases[0]?.id ?? null;
};
/** The next load's name, after the highest Q the model's zones have. */
function loadName(): string {
  let n = 0;
  for (const g of modelStore.model.groups.values()) { const m = /^Q(\d+)$/.exec(g.name); if (g.kind === 'loadZone' && m) n = Math.max(n, Number(m[1])); }
  return `Q${n + 1}`;
}
/** The outline a load being drawn covers, from its points. */
function loadOutline(pts: readonly P2[]): P2[] {
  if (load.mode === 'rect') return pts.length >= 2 ? rectCorners(pts[0]!, pts[1]!) : [];
  if (load.mode === 'polygon') return [...pts];
  const patch = planLoadPatch({ kind: load.mode, points: [...pts], value: 1, width: load.width, size: load.size });
  return patch?.outline ?? [];
}

function band(a: P2, b: P2, width: number): P2[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1e-9) return [];
  const n = { x: -(b.y - a.y) / L * width / 2, y: (b.x - a.x) / L * width / 2 };
  return [{ x: a.x - n.x, y: a.y - n.y }, { x: b.x - n.x, y: b.y - n.y }, { x: b.x + n.x, y: b.y + n.y }, { x: a.x + n.x, y: a.y + n.y }];
}

const ccw = (ps: P2[]): P2[] => (ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) < 0 ? [...ps].reverse() : ps);

/** A hole cut in the slab of this ceiling that holds the outline drawn. */
function cutHole(outline: P2[], z: number) {
  const nodes = (g: { members: { nodes?: number[] } }) => (g.members.nodes ?? []).map((id) => modelStore.nodes.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
  const host = physicalPlates().find((e) => {
    const ns = nodes(e.group);
    if (!ns.length || ns.some((n) => Math.abs((n.z ?? 0) - z) > 1e-6)) return false;
    const loop = (e.surface.loops[0] ?? 0);
    const poly = ns.slice(0, loop).map((n) => ({ x: n.x, y: n.y }));
    return outline.every((p) => insidePolygon(p, poly));
  });
  if (!host) { uiStore.toast(t('planDraw.refused.noHost'), 'error'); return; }
  const loops = host.surface.loops;
  const all = host.group.members.nodes ?? [];
  const holes: number[][] = [];
  let at = loops[0] ?? 0;
  for (const n of loops.slice(1)) { holes.push(all.slice(at, at + n)); at += n; }
  modelStore.batch(() => {
    const ids = ccw(outline).reverse().map((p) => modelStore.addNode(p.x, p.y, z));
    const problem = setPlateHoles(host.id, [...holes, ids]);
    if (problem) { for (const id of ids) modelStore.removeNode(id); uiStore.toast(t('planDraw.refused.shape'), 'error'); return; }
    last = `✓ ${t('planDraw.placed.hole')}`;
  });
}

/**
 * A one-way slab placed by panel asks for a beam it rests on, as CYPECAD does: its joists run
 * across that beam, from it to the one opposite.
 */
function askJoistDirection(groupId: number, z: number) {
  pick = {
    action: 'joistDirection', from: null, z,
    run: (p) => {
      let best: { u: P2; d: number } | null = null;
      for (const s of supports(z)) {
        const line = s.kind === 'beam' && s.bar ? s.bar : s.kind === 'wall' ? { A: { x: s.center.x - s.u.x * s.hu, y: s.center.y - s.u.y * s.hu }, B: { x: s.center.x + s.u.x * s.hu, y: s.center.y + s.u.y * s.hu } } : null;
        if (!line) continue;
        const { A, B } = line;
        const L = Math.hypot(B.x - A.x, B.y - A.y);
        if (L < 1e-9) continue;
        const d = distToSegment(p, A, B);
        if (!best || d < best.d) best = { u: { x: (B.x - A.x) / L, y: (B.y - A.y) / L }, d };
      }
      if (!best || best.d > 1) { uiStore.toast(t('planDraw.refused.noBeam'), 'error'); return null; }
      const angle = spanDegrees(lineDegrees({ x: 0, y: 0 }, best.u) + 90);
      seatSlabSystem(groupId, slab.typology, slab.ribs, angle);
      return tp('planDraw.placed.joistDirection', { axis: angleName(angle) });
    },
  };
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

/** The column's «to» that means the top level, whatever it is when the column is drawn. */
export const TOP = '__top';

/** The storeys a column or a wall drawn on this storey spans: the ones chosen, else this one to its ceiling. */
function span(): { from: string; to: string } {
  const all = levels();
  // On the lowest storey, a column starts at the foundation when there is one, as in CYPECAD.
  const fdn = all.find((l) => l.foundation), ground = all.find((l) => !l.foundation);
  const here = levelHere()?.id || '';
  const from = column.levelFrom || (fdn && ground && here === ground.id ? fdn.id : here);
  // Up to the ceiling of the storey drawn on, whatever level it starts from.
  const base = all.find((l) => l.id === (column.levelFrom || here));
  const next = all.find((l) => l.z > (base?.z ?? Infinity) + 1e-6)?.id || '';
  return { from, to: column.levelTo === TOP ? all[all.length - 1]?.id ?? next : column.levelTo || next };
}

function placeWalls(lines: Array<{ a: P2; b: P2 }>, thickness: number) {
  const { from, to } = span();
  let made = 0, shells = 0, skipped = 0, refused: string | undefined, system: string | undefined;
  modelStore.batch(() => {
    for (const l of lines) {
      const r = placeWallOnPlan({ a: l.a, b: l.b, thickness, levels: levels(), levelFrom: from, levelTo: to,
        materialId: buildingUi.material('wall'), meshSize: column.wallMesh, typology: column.wallTypology, masonry: column.wallMasonry, fixBase: column.fixBase });
      made += r.created; shells += r.shells; skipped += r.skipped ?? 0; refused ??= r.refused; system ??= r.system;
    }
  });
  if (system) uiStore.toast(t(`building.wall.refused.${system}`), 'info');
  if (made === 0) uiStore.toast(t(refused === 'size' || refused === 'levels' ? `planDraw.refused.${refused}` : `building.refused.${refused ?? 'cannotMesh'}`), 'error');
  else {
    last = `✓ ${tp('planDraw.placed.walls', { n: lines.length, shells })}`;
    if (skipped) uiStore.toast(tp('planDraw.wallStoreysLeft', { n: skipped, why: t(`building.refused.${refused ?? 'cannotMesh'}`) }), 'info');
  }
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

function report(r: PlanPlaced, what: 'column' | 'beam' | 'brace'): boolean {
  if (r.refused) uiStore.toast(t(`planDraw.refused.${r.refused}`), 'error');
  else if (r.created === 0) uiStore.toast(t('planDraw.nothing'), 'info');
  else last = `✓ ${(r.groupId !== undefined ? modelStore.model.groups.get(r.groupId)?.name : undefined) ?? tp(`planDraw.placed.${what}`, { n: r.bars.length })}`;
  return !r.refused;
}

/** The wall of this storey a point along it lies on, with the point's distance along it from its start. */
function wallUnder(p: P2): { id: number; w: WallStorey; s: number } | null {
  const floor = levelHere();
  if (!floor) return null;
  let best: { id: number; w: WallStorey; s: number; d: number } | null = null;
  for (const g of modelStore.model.groups.values()) {
    if ((g.data as { kind?: string; levelFrom?: string } | undefined)?.kind !== 'wall' || (g.data as { levelFrom?: string }).levelFrom !== floor.id) continue;
    const w = wallStorey(g.id);
    if (!w || w.length < 1e-6) continue;
    const t = { x: (w.b.x - w.a.x) / w.length, y: (w.b.y - w.a.y) / w.length };
    const s = (p.x - w.a.x) * t.x + (p.y - w.a.y) * t.y;
    const d = Math.abs((p.x - w.a.x) * t.y - (p.y - w.a.y) * t.x);
    if (s < -0.05 || s > w.length + 0.05 || d > w.thickness / 2 + 0.2) continue;
    if (!best || d < best.d) best = { id: g.id, w, s: Math.min(w.length, Math.max(0, s)), d };
  }
  return best;
}

/** The opening the two points give along the wall under the first: its wall, where it starts and how wide it is. */
function openingAlong(p: P2, q: P2): { id: number; w: WallStorey; offset: number; width: number } | null {
  const at = wallUnder(p);
  if (!at) return null;
  const t = { x: (at.w.b.x - at.w.a.x) / at.w.length, y: (at.w.b.y - at.w.a.y) / at.w.length };
  const s2 = Math.min(at.w.length, Math.max(0, (q.x - at.w.a.x) * t.x + (q.y - at.w.a.y) * t.y));
  return { id: at.id, w: at.w, offset: Math.min(at.s, s2), width: Math.abs(s2 - at.s) };
}

/** A door or window cut in the wall under the two points, on this storey only. */
function cutOpening(p: P2, q: P2) {
  const o = openingAlong(p, q);
  if (!o) { uiStore.toast(t('planDraw.refused.noWall'), 'error'); return; }
  if (o.width < 0.1) { uiStore.toast(t('planDraw.refused.size'), 'error'); return; }
  const g = modelStore.model.groups.get(o.id)!;
  const had = ((g.data as { openings?: Array<{ offset: number; width: number; sill: number; height: number }> }).openings ?? []);
  const next = { offset: o.offset, width: o.width, sill: column.opening.sill, height: column.opening.height };
  const why = setWallOpenings(o.id, [...had, next], o.w.mesh);
  if (typeof why === 'string') { uiStore.toast(t(why === 'fit' ? 'planDraw.refused.openingFit' : 'planDraw.refused.shape'), 'error'); return; }
  last = `✓ ${tp(column.opening.sill > 1e-6 ? 'planDraw.placed.window' : 'planDraw.placed.door', { name: g.name, w: o.width.toFixed(2), h: column.opening.height.toFixed(2) })}`;
}

function commit(pts: P2[]) {
  const level = levelHere();
  if (kind === 'column' && column.mode === 'opening') { points = []; cutOpening(pts[0]!, pts[1]!); return; }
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
  if (kind === 'load') {
    points = [];
    const caseId = loadCase();
    if (!ceiling) { uiStore.toast(t('planDraw.noLevel'), 'error'); return; }
    if (caseId === null) { uiStore.toast(t('planDraw.refused.noCase'), 'error'); return; }
    const kindOf = load.mode === 'point' ? 'point' : load.mode === 'line' ? 'line' : 'area';
    const area = kindOf === 'area' ? (load.mode === 'rect' ? rectCorners(pts[0]!, pts[1]!) : pts) : pts;
    const r = placePlanLoad({ kind: kindOf, points: area, value: load.value, caseId, z: ceiling.z, width: load.width, size: load.size }, loadName());
    if (r.refused) { uiStore.toast(t(`planDraw.refused.load.${r.refused}`), 'error'); return; }
    last = `✓ ${tp(`planDraw.placed.load.${kindOf}`, { v: load.value, level: ceiling.name })}`;
    return;
  }
  if (kind === 'slab') {
    points = [];
    if (!ceiling) { uiStore.toast(t('planDraw.noLevel'), 'error'); return; }
    const outline = slab.mode === 'panel' ? panelAt(pts[0]!, ceiling.z) : slab.mode === 'rect' || slab.mode === 'holeRect' ? rectCorners(pts[0]!, pts[1]!) : pts;
    if (!outline || outline.length < 3) { uiStore.toast(t(slab.mode === 'panel' ? 'planDraw.refused.noPanel' : 'planDraw.refused.shape'), 'error'); return; }
    if (slab.mode === 'hole' || slab.mode === 'holeRect') { cutHole(outline, ceiling.z); return; }
    const spec = { corners: ccw(outline), level: ceiling, thickness: slab.thickness, materialId: buildingUi.material('slab'), typology: slab.typology, ...(slab.rise ? { rise: slab.rise } : {}) };
    const pre = slabOutlineOnPlan(spec);
    if ('refused' in pre) { uiStore.toast(t(`planDraw.refused.${pre.refused}`), 'error'); return; }
    // One click, one undo step: the slab, what seats its type and the beams fitted to it.
    let r!: ReturnType<typeof placeSlabOnPlan>;
    modelStore.batch(() => {
      r = placeSlabOnPlan(spec);
      if (r.groupId === undefined) return;
      if (slab.typology === 'hollowCore' || slab.typology === 'composite') patchGroupData(r.groupId, { precast: { depth: slab.thickness, ...(slab.typology === 'composite' ? { deck: slab.deck } : { width: slab.plankWidth }) } });
      if (slab.typology === 'onGrade') patchGroupData(r.groupId, { subgrade: slab.subgrade });
      seatSlabSystem(r.groupId, slab.typology, slab.ribs, slab.angle);
      fitEdgeBeams(r.groupId);
    });
    if (r.refused) { uiStore.toast(t(`planDraw.refused.${r.refused}`), 'error'); return; }
    if (r.groupId !== undefined && slab.typology === 'joist' && slab.mode === 'panel') askJoistDirection(r.groupId, ceiling.z);
    const o = r.groupId !== undefined ? slabOutlines().find((x) => x.id === r.groupId) : undefined;
    const rest = o ? slabSupport(o, modelStore.model.groups.get(o.id)?.data) : null;
    const said = tp(`planDraw.placed.rest.${rest?.rest ?? 'framed'}`, { name: o?.name ?? '', n: rest?.free ?? 0, level: ceiling.name });
    if (rest && rest.rest !== 'framed') uiStore.toast(said, rest.rest === 'onNothing' || rest.rest === 'joistsLoose' ? 'error' : 'info');
    last = `${rest?.rest === 'onNothing' || rest?.rest === 'joistsLoose' ? '⚠' : '✓'} ${said}`;
    return;
  }
  if (beam.mode === 'diagonal') {
    points = [];
    const top = storeyAt(levels(), uiStore.nodeCreateZ).ceiling;
    if (!level || !top) { uiStore.toast(t('planDraw.refused.levels'), 'error'); return; }
    const sectionId = sectionForProfile(beam.braceProfile);
    if (sectionId === null) { uiStore.toast(t('planDraw.refused.profile'), 'error'); return; }
    report(placeBraceOnPlan({ a: pts[0]!, b: pts[1]!, zFrom: level.z, zTo: top.z, materialId: buildingUi.material('steel') || buildingUi.material('beam'), sectionId }), 'brace');
    return;
  }
  const line = beamLine(pts);
  if (!ceiling) { uiStore.toast(t('planDraw.noLevel'), 'error'); points = []; return; }
  if (!line) { uiStore.toast(t(beam.mode === 'capture' ? 'planDraw.refused.noBand' : 'planDraw.refused.size'), 'error'); points = []; return; }
  if (beam.typology === 'boundary') {
    const r = placeBoundaryOnPlan({ a: line.a, b: line.b, level: ceiling, width: beam.mode === 'axis' ? 0 : line.width });
    if (r.refused) { uiStore.toast(t(`planDraw.refused.${r.refused}`), 'error'); points = []; return; }
    last = `✓ ${modelStore.model.groups.get(r.groupId!)?.name ?? ''}`;
    points = beam.mode === 'axis' ? [pts[1]!] : [];
    return;
  }
  const materialId = buildingUi.materialFor(typologyFamily('beam', beam.typology), 'beam');
  const sectionId = beam.typology === 'steel' ? sectionForProfile(beam.profile) : beam.sectionId;
  const given = beam.typology === 'flat' ? slab.thickness : sectionId !== null ? modelStore.sections.get(sectionId)?.h ?? beam.height : beam.height;
  const fit = beamFitOnSlabs(beam.typology, given, slabsAlongLine(line.a, line.b, line.width, ceiling.z));
  const depth = fit?.height ?? given;
  const placed = report(placeBeamOnPlan({
    a: line.a, b: line.b, width: line.width, height: depth, level: ceiling, materialId, typology: beam.typology,
    axisZ: fit?.axisZ ?? slab.rise + beamAxisZ(beam.typology, depth, slab.thickness), ...(sectionId !== null && !(fit && beam.typology === 'flat') ? { sectionId } : {}),
  }), 'beam');
  if (placed && beam.mode !== 'axis' && beam.sectionId === null) beam.width = Math.round(line.width * 100) / 100;
  points = placed && beam.mode === 'axis' ? [pts[1]!] : [];
}

export const planDraw = {
  get active() { return kind !== null || pick !== null; },
  get picking(): Readonly<PlanPick> | null { return pick; },
  get paused(): PlanDrawKind | null { return paused; },
  /** A right click while drawing: a point being asked for is dropped, else the drawing stops and can be taken up again. */
  pause() {
    if (pick) { this.endPick(); return; }
    if (!kind) return;
    const k = kind;
    this.stop();
    paused = k;
  },
  resume() { if (paused) this.start(paused); },
  /** Another step opened: the drawing, going or paused, becomes that step's own, or stops where the step draws nothing. */
  followStep(kinds: readonly PlanDrawKind[]) {
    if (kind && !kinds.includes(kind)) { if (kinds[0]) this.start(kinds[0]); else this.stop(); }
    if (paused && !kinds.includes(paused)) paused = kinds[0] ?? null;
  },
  forgetPause() { paused = null; },
  /** Ask for a point on the plan for an edit; the drawing in progress, if any, waits. */
  startPick(p: PlanPick) {
    pick = p; typed = ''; hover = null; rawHover = null; acquired = [];
    uiStore.workingPlane = 'XY';
    uiStore.planView3D = true;
    uiStore.currentTool = 'pan';
  },
  endPick() { pick = null; typed = ''; hover = null; rawHover = null; },
  get last() { return last; },
  get kind() { return kind; },
  get points() { return points; },
  get hover() { return hover; },
  set hover(p: P2 | null) { rawHover = p; hover = p ? constrain(p) : null; },
  get typed() { return typed; },
  get ortho() { return ortho; },
  set ortho(v: boolean) { ortho = v; reconstrain(); },
  get orthoLock() { return orthoLock; },
  set orthoLock(v: boolean) { orthoLock = v; reconstrain(); },
  /** The snaps, read by the viewport; set through `setSnap`, which keeps them for the next visit. */
  get snap(): Readonly<typeof snapDefaults> { return snap; },
  setSnap(k: keyof typeof snapDefaults, v: boolean) { snap[k] = v; saveSnaps(); },
  /** The drafting aids; set through `setAid`, which keeps them for the next visit. */
  get aids(): Readonly<typeof aidsDefaults> { return aids; },
  setAid<K extends keyof typeof aidsDefaults>(k: K, v: (typeof aidsDefaults)[K]) { aids[k] = v; saveAids(); reconstrain(); },
  get acquired(): readonly P2[] { return acquired; },
  /** A point the pointer rested on, kept for tracking (the last four, once each). */
  acquire(p: P2) {
    if (!aids.track || acquired.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-6)) return;
    acquired = [...acquired.slice(-3), p];
  },
  column,
  beam,
  slab,
  load,
  stair,
  /** The stair the walking line drawn so far gives, with the pointer as its next corner. */
  get circulation(): { spec: CirculationSpec; layout: CirculationLayout } | null {
    if (kind !== 'stair') return null;
    const spec = circulationSpec(hover ? [...points, hover] : [...points]);
    return spec ? { spec, layout: layoutCirculation(spec) } : null;
  },
  /** The next side of the stair a ramp, or steps. */
  toggleNextPiece() {
    stair.next = stair.next === 'stairs' ? 'ramp' : 'stairs';
    stair.kinds = [...stair.kinds.slice(0, Math.max(0, points.length - 1))];
  },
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
    if (kind !== 'column' || column.mode === 'opening') return null;
    if (column.mode === 'polyline') return 'wall';
    const f = columnFootprint(hover ? [...points, hover] : points);
    return f ? (goesAsWall(f) ? 'wall' : 'column') : null;
  },
  /** The polyline walls drawn so far, placed; the polyline is done. */
  finish(): boolean {
    if (kind === 'stair' && points.length >= 2) {
      const spec = circulationSpec(points);
      points = []; typed = '';
      if (!spec) { uiStore.toast(t('planDraw.refused.levels'), 'error'); return true; }
      const lay = layoutCirculation(spec);
      stair.kinds = []; stair.risers = {};
      if (stair.asLoads) {
        const r = placeCirculationAsLoads(spec, lay, { materialId: buildingUi.material('slab'), waist: stair.waist, live: stair.live });
        if (r.groupId === undefined) { uiStore.toast(t('planDraw.refused.shape'), 'error'); return true; }
        if (!r.supported.every(Boolean)) uiStore.toast(t('planDraw.placed.stairUnsupported'), 'error');
        last = `✓ ${tp('planDraw.placed.stairLoads', { foot: r.foot.toFixed(1), head: r.head.toFixed(1) })}`;
        return true;
      }
      const r = placeCirculation(spec, lay, { materialId: buildingUi.material('slab'), waist: stair.waist, landing: stair.landing, live: stair.live });
      if (!r.created) uiStore.toast(t('planDraw.refused.shape'), 'error');
      else last = `✓ ${tp('planDraw.placed.stair', { n: lay.risers, quads: r.quads })}`;
      if (r.landing?.refused.length) uiStore.toast(tp('building.stairs.landingRestRefused', { n: r.landing.refused.length }), 'info');
      return true;
    }
    if (((kind === 'slab' && (slab.mode === 'polygon' || slab.mode === 'hole')) || (kind === 'load' && load.mode === 'polygon')) && points.length >= 3) {
      const pts = points;
      points = []; typed = '';
      commit(pts);
      return true;
    }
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
  get z(): number { if (pick) return pick.z; return kind === 'beam' || kind === 'slab' || kind === 'load' ? beamLevel()?.z ?? uiStore.nodeCreateZ : uiStore.nodeCreateZ; },
  /** The level a beam or a slab is placed on, while drawing them. */
  get beamLevel(): Level | undefined { return kind === 'beam' || kind === 'slab' || kind === 'load' ? beamLevel() : undefined; },
  /** The sides of the slab the next click would place, and what carries each. */
  get slabEdges(): SlabEdge[] {
    if (pick?.outline && hover) {
      const o = pick.outline(hover);
      if (o.length < 3) return [];
      const key = `${modelStore.modelVersion}:${pick.z}:${pick.self ?? ''}`;
      if (framingCache?.key !== key) framingCache = { key, at: framingAt(pick.z, pick.self) };
      return slabFraming(ccw(o), pick.z, framingCache.at);
    }
    if (pick || kind !== 'slab' || slab.mode === 'hole' || slab.mode === 'holeRect' || !hover) return [];
    const outline = this.preview;
    if (outline.length < 3) return [];
    const z = beamLevel()?.z;
    if (z === undefined) return [];
    const key = `${modelStore.modelVersion}:${z}`;
    if (framingCache?.key !== key) framingCache = { key, at: framingAt(z) };
    return slabFraming(ccw(outline), z, framingCache.at);
  },
  /** Another kind drawn on the same storey; the Building panel shows its tool. */
  switchTo(k: PlanDrawKind) {
    if (kind === k) return;
    this.start(k);
    const tool = TOOL_OF[k];
    if (tool) buildingUi.tool = tool;
  },
  /** What the beam the pointer gives frames into at each end, outlined, and the two names. */
  get frames(): { outlines: P2[][]; text: string } | null {
    if (pick || kind !== 'beam') return null;
    const line = beamShape(hover ? [...points, hover] : points);
    const ceiling = beamLevel();
    if (!line || !ceiling) return null;
    const e = beamEnds(line.a, line.b, supports(ceiling.z));
    const name = (s: Support | null) => (s ? s.name ?? t(`planDraw.support.${s.kind}`) : t('planDraw.support.none'));
    const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
    return { outlines: [e.start, e.end].filter((x): x is Support => !!x).map(supportCorners), text: `${name(e.start)} → ${name(e.end)} · ${fmtAt(L, 'length', 2)} × ${lengthSaid(line.width)}` };
  },
  /** What a click needs next, as a key of `planDraw.step.*`. */
  get step(): string {
    const m = mode();
    if (m === 'capture') return `capture.${kind}`;
    if (m === 'polyline') return `polyline.${Math.min(points.length, 2)}`;
    if (m === 'polygon' || m === 'hole') return `polygon.${Math.min(points.length, 3)}`;
    if (m === 'holeRect') return `rect.${Math.min(points.length, 1)}`;
    if (m === 'panel') return 'panel.0';
    if (kind === 'load') return `load.${m}.${Math.min(points.length, NEED[m] - 1)}`;
    if (kind === 'stair') return `stair.${Math.min(points.length, 2)}`;
    return `${m}.${Math.min(points.length, NEED[m] - 1)}`;
  },
  start(k: PlanDrawKind) {
    paused = null;
    kind = k; points = []; typed = ''; hover = null; rawHover = null; ortho = false; last = ''; acquired = [];
    uiStore.workingPlane = 'XY';
    uiStore.planView3D = true;
    uiStore.currentTool = 'pan';
    if (uiStore.renderMode3D !== 'sections') { modeBefore ??= uiStore.renderMode3D; uiStore.renderMode3D = 'sections'; }
  },
  stop() {
    pick = null;
    if (kind === null) return;
    kind = null; points = []; typed = ''; hover = null; rawHover = null; ortho = false;
    if (modeBefore) { uiStore.renderMode3D = modeBefore; modeBefore = null; }
  },
  /** What was half drawn is dropped: another storey was taken, and a rectangle cannot start on one and end on another. */
  drop() { points = []; typed = ''; },
  /** Another way of drawing: what was half drawn the other way is dropped. */
  setMode(m: ColumnMode | BeamMode | SlabMode | LoadMode) {
    if (kind === 'column') column.mode = m as ColumnMode; else if (kind === 'beam') beam.mode = m as BeamMode; else if (kind === 'slab') slab.mode = m as SlabMode; else if (kind === 'load') load.mode = m as LoadMode;
    points = []; typed = '';
  },
  /** Whether a key typed now belongs to the drawing: a length, from a point, along a line. */
  get typing() { return kind !== null || pick !== null; },
  add(p: P2) {
    if (pick) {
      const run = pick.run;
      const q = constrain(p);
      this.endPick();
      last = run(q) ?? '';
      return;
    }
    if (!kind) return;
    const q = constrain(p);
    const prev = points[points.length - 1];
    if (prev && Math.hypot(q.x - prev.x, q.y - prev.y) < 1e-6) { if (this.finish()) return; return; }
    const first = points[0];
    if (open() && first && points.length >= 2 && Math.hypot(q.x - first.x, q.y - first.y) < 1e-6) {
      if (kind === 'column') points = [...points, q];
      this.finish();
      return;
    }
    const next = [...points, q];
    if (kind === 'stair' && points.length >= 1) stair.kinds = [...stair.kinds.slice(0, points.length - 1), stair.next];
    typed = '';
    if (next.length >= NEED[mode()]) commit(next);
    else points = next;
  },
  /** Back one point, or out of the tool with none. */
  back() {
    if (typed) { typed = typed.slice(0, -1); return; }
    if (pick) { this.endPick(); return; }
    if (points.length) points = points.slice(0, -1);
    else this.stop();
  },
  type(ch: string) { if (kind || pick) typed += ch; },
  /** The point typed (`drafting-input.ts`): a length towards the pointer, relative, polar or absolute. */
  enter() {
    const last = pick ? pick.from : points[points.length - 1] ?? null;
    const p = typedPoint(typed, last, hover, (v) => fromQ(v, 'length'), planTyped);
    typed = '';
    if (!p) return;
    exact = true;
    try { this.add(p); } finally { exact = false; }
  },
  /** The outline the next click would place, in plan. */
  get preview(): P2[] {
    if (pick) return pick.from && hover ? [pick.from, hover] : [];
    if (!kind) return [];
    const pts = hover ? [...points, hover] : [...points];
    if (kind === 'column' && column.mode === 'opening') {
      const o = pts.length >= 2 ? openingAlong(pts[0]!, pts[1]!) : null;
      if (!o) return [];
      const t = { x: (o.w.b.x - o.w.a.x) / o.w.length, y: (o.w.b.y - o.w.a.y) / o.w.length };
      const at = (s: number) => ({ x: o.w.a.x + t.x * s, y: o.w.a.y + t.y * s });
      return band(at(o.offset), at(o.offset + o.width), o.w.thickness + 0.04);
    }
    if (kind === 'column') {
      if (column.mode === 'polyline') return [];
      const f = columnFootprint(pts);
      const prof = f && column.mode === 'point' && (column.typology === 'steel' || column.typology === 'composite') ? profileOutline(column.typology === 'steel' ? column.profile : column.composite.profile) : null;
      if (f && prof) return prof.map(([x, y]) => ({ x: f.center.x + f.u.x * x + f.v.x * y, y: f.center.y + f.u.y * x + f.v.y * y }));
      if (f) return footprintCorners(f);
      return pts.length === 2 && column.mode === 'side' ? pts : [];
    }
    if (kind === 'load') return loadOutline(pts);
    if (kind === 'slab') {
      if (slab.mode === 'panel') { const z = beamLevel()?.z; return hover && z !== undefined ? panelAt(hover, z) ?? [] : []; }
      if (slab.mode === 'rect' || slab.mode === 'holeRect') return pts.length >= 2 ? rectCorners(pts[0]!, pts[1]!) : [];
      return pts.length >= 2 ? pts : [];
    }
    if (beam.mode === 'diagonal') return pts.length >= 2 ? [pts[0]!, pts[1]!] : [];
    const line = beamShape(pts);
    const ceiling = beamLevel();
    if (line) { const e = ceiling ? beamEnds(line.a, line.b, supports(ceiling.z)) : line; return band(e.a, e.b, line.width); }
    if (beam.mode === 'rect' && pts.length >= 2) return rectCorners(pts[0]!, pts[1]!);
    return beam.mode === 'faces' && pts.length === 2 ? pts : [];
  },
  /** Every outline the next click would place: one, or one per wall of a polyline. */
  get outlines(): P2[][] {
    if (pick?.outline) return hover ? [pick.outline(hover)] : [];
    if (pick) { const one = this.preview; return one.length ? [one] : []; }
    if (kind === 'stair') {
      const c = this.circulation;
      if (!c) return [];
      return [...c.layout.flights.map((f) => flightCorners3(f, c.spec.width).map(({ x, y }) => ({ x, y }))), ...c.layout.landings.map((l) => l.corners)];
    }
    if (kind === 'column' && column.mode === 'polyline') {
      const pts = hover ? [...points, hover] : [...points];
      return polylineWalls(pts, column.wallThickness, column.wallAlign).map((w) => band(w.a, w.b, column.wallThickness));
    }
    const one = this.preview;
    return one.length ? [one] : [];
  },
  /** A rectangle's two sides, from the first corner to the pointer, while one is drawn. */
  get size(): string | null {
    if (pick) return null;
    if (kind === 'column' && column.mode === 'opening') {
      const o = points[0] && hover ? openingAlong(points[0], hover) : null;
      return o ? `${t(column.opening.sill > 1e-6 ? 'planDraw.window' : 'planDraw.door')} · ${fmtAt(o.width, 'length', 2)} × ${lengthSaid(column.opening.height)}` : null;
    }
    if (kind === 'column' && column.mode !== 'polyline') {
      const f = columnFootprint(hover ? [...points, hover] : points);
      if (!f) return null;
      const w = goesAsWall(f);
      const [a, b] = w ? [Math.max(f.b, f.h), Math.min(f.b, f.h)] : [f.b, f.h];
      return `${t(w ? 'planDraw.wall' : 'planDraw.column')} · ${fmtAt(a, 'length', 2)} × ${lengthSaid(b)}`;
    }
    const rect = kind === 'slab' || (kind === 'beam' && beam.mode === 'rect');
    const p = points[0];
    return rect && points.length === 1 && p && hover ? `${fmtAt(Math.abs(hover.x - p.x), 'length', 2)} × ${lengthSaid(Math.abs(hover.y - p.y))}` : null;
  },
  /** While slabs are placed by panel, the panels with no slab yet, to light them up and mark them. */
  get emptyPanels(): Array<{ outline: P2[]; center: P2 }> {
    if (pick || kind !== 'slab' || slab.mode !== 'panel') return [];
    const z = beamLevel()?.z;
    if (z === undefined) return [];
    const key = `${modelStore.modelVersion}:${z}`;
    if (emptyCache?.key !== key) emptyCache = { key, list: panelsWithoutSlab(z, panels(z)) };
    return emptyCache.list;
  },
  /** The length from the last point to the pointer, m. */
  get rubber(): number | null {
    const last = pick ? pick.from : points[points.length - 1];
    return last && hover ? Math.hypot(hover.x - last.x, hover.y - last.y) : null;
  },
};
