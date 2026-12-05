import { withScenarioSurfaceIntent } from '../engine/accounting-source';
import { plainDeepCopy } from '../utils/plain-deep-copy';
/**
 * "What if…?" — the session behind the Explore panel.
 *
 * ── Why it is a store and not the panel's own state ─────────────────
 *
 * The panel is docked in the right-hand column, and that column shows one
 * thing at a time: picking a diagram in the ribbon swaps it for Results. The
 * panel then unmounted with the session inside it — the baseline it was to
 * restore went with it, and the model stayed as the sliders had left it. The
 * session lives here, so the column can show something else and come back.
 *
 * ── How it recomputes ──────────────────────────────────────────────
 *
 * Every change rebuilds the model from the baseline taken on entry (so
 * nothing accumulates) and lets live calculation solve it: entering turns
 * live calc on, leaving puts it back as it was. The solve is then the app's
 * ordinary one — combinations, sliding joints, the error when a change makes
 * a mechanism — and a re-solve keeps the diagram, case and combination on
 * screen (resultsStore.restoreView). The panel used to solve on its own,
 * which skipped all of that and landed every slider move on the deformed
 * shape.
 */
import { recheckStore } from './recheck.svelte';
import type { SolveStamp } from '../provenance/solve-stamp';
import { scaledLoad } from '../model/loads/load-magnitudes';
import { tick } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { isInteriorSplit, modelStore } from './model.svelte';
import { t as translate } from '../i18n';
import { uiStore } from './ui.svelte';
import type { ModelSnapshot } from './history.svelte';
import type { Release, Section, SupportType } from './model.svelte';
import { spaceBendingInertias } from '../engine/solver-service';
import { solverProperties } from '../section/state';
import { resultsStore } from './results.svelte';
import { screenModel } from './screen-model.svelte';
import { type Response, response2D, response3D } from '../whatif/response';
import { loadsDrawn2D } from '../viewport/pick-visibility';
import { currentLoadDrawView, loadsLayerDrawn } from '../viewport3d/load-drawn';
import { liveCalcFollowsEdits, liveSolveBusy } from '../engine/live-calc-state';
import { projectNode, to2D, to3D } from '../geometry/plane-projection';
import { modelCoords, shownCoords } from '../axes/display';
import { is3DWorkspace } from '../utils/workspace';

export interface MemberFactors { e: number; a: number; iy: number }

let baseline = $state<ModelSnapshot | null>(null);
let liveWasOn = false;
let loadFactors = $state<number[]>([]);
let all = $state<MemberFactors>({ e: 1, a: 1, iy: 1 });
let members = $state<Record<number, MemberFactors>>({});
let releases = $state<Record<number, { i?: Release; j?: Release }>>({});
let supportTypes = $state<Record<number, SupportType>>({});
/** A point load on a member at another distance from its node I (m). */
let loadAt = $state<Record<number, number>>({});
/** A load on a node, carried to another node. */
let loadNode = $state<Record<number, number>>({});
/** A support carried to another node, by support id. */
let supportNode = $state<Record<number, number>>({});
/** A point along a member (0 < t < 1 from node I), where a nodal load or a support was carried. */
export interface Along { elementId: number; t: number }
/** A nodal load carried onto a member, by load index. */
let loadAlong = $state<Record<number, Along>>({});
/** A support carried onto a member, by support id. */
let supportAlong = $state<Record<number, Along>>({});
/** What the canvas showed on entry, put back on leaving. */
let viewAtOpen: { showLoads: boolean; showLoads3D: boolean; hideLoadsWithDiagram: boolean } | null = null;
/** A node moved, in the coordinates the reader sees (`shownCoords`). */
let nodeShift = $state<Record<number, number[]>>({});
/** The response before any change, for the panel's comparison. */
const references = new SvelteMap<string, Response>();
const solveContext = () => JSON.stringify([uiStore.analysisMode, uiStore.drawPlane2D, uiStore.axisConvention3D, uiStore.includeSelfWeight, uiStore.selfWeightCaseId]);
let baselineContext = '';
function resultSelection(): string {
  const view = resultsStore.activeView;
  const id = view === 'single' ? resultsStore.activeCaseId : view === 'combo' ? resultsStore.activeComboId : null;
  const run = resultsStore.movingLoadEnvelope;
  const position = resultsStore.activeMovingLoadPosition;
  const moving = run && [run.train, run.path, position, run.positions[position]?.refPosition, resultsStore.movingLoadShowEnvelope];
  return JSON.stringify([moving, resultsStore.screen.secondOrder, solveContext(), view, id, view === 'envelope' ? resultsStore.viewedEnvelopeKey : null]);
}
let appliedChange = false;
let rebuilt = false;
let splitStations = new Map<number, Along>();
let originalMembers = new Map<number, { nodeI: number; nodeJ: number }>();
let referenceSolve: ModelSnapshot | null = null;
let entryLengths = new Map<number, number>();
let frame: { cancel: () => void } | null = null;
let pending = false;
/*
 * The model version this session last produced. Anything else moving it —
 * an edit on the canvas, undo, opening a file, loading an example — changed
 * the model under the session, and its baseline no longer describes it.
 */
let ownVersion = -1;
/** The project's solve stamp when Explore opened, put back when it closes. */
let stampAtOpen: SolveStamp | undefined;

const ONE: MemberFactors = { e: 1, a: 1, iy: 1 };

function restoreView(): void {
  if (!viewAtOpen) return;
  uiStore.showLoads = viewAtOpen.showLoads;
  uiStore.showLoads3D = viewAtOpen.showLoads3D;
  uiStore.hideLoadsWithDiagram = viewAtOpen.hideLoadsWithDiagram;
  viewAtOpen = null;
}

function restoreBaseline(snap: ModelSnapshot): void {
  modelStore.restore(snap);
  if (snap.presentation3D) uiStore.viewportPresentation3D = snap.presentation3D;
}

/**
 * The fields of each load type that are its magnitude: what the load slider
 * multiplies. Positions (`a`, `b`), directions (`angle`, `isGlobal`) and ids
 * stay as they are.
 *
 * Every load type the model defines has an entry, and each entry names only
 * fields that type has: a load type added to `Load` without one here fails
 * the typecheck, instead of keeping its baseline value whatever the slider
 * says (which is what a 2D point moment and a 3D point load on a member did).
 * Legacy aliases (`fy`, `mz` on a plane load) are scaled too, so the load
 * scales whichever of the pair the solver reads.
 *
 * What the slider reaches is what the panel lists under "Loads": one slider
 * per entry of `model.loads`. A temperature load is one of them (listed as
 * "Thermal"), so it scales like any other: twice the ΔT, twice the response.
 * A support settlement is not a load but a property of the support (`dx`,
 * `dz`, `dry`… on `Support`), shown under "Supports" with no slider, so the
 * load sliders leave it as it is. With settlements in the model the response
 * is then the settlement's plus k times the loads'; without them, all loads
 * × k gives displacements, reactions and member forces × k. Self-weight,
 * likewise, is not an entry of `model.loads` and has no slider.
 */
// The registry is shared with the load operations (`model/loads/load-magnitudes.ts`).

/**
 * Each load of the model times its slider's factor. `apply` has just rebuilt
 * the model from the baseline, as a deep copy, so the loads here are the
 * baseline's and scaling them in place does not accumulate. Scaling what
 * `restore` wrote, rather than the snapshot's own fields, also scales the
 * canonical fields it fills in (a legacy nodal load's `fz`/`my`).
 */
function scaleLoads(): void {
  if (!modelStore.model.loads.some((_, i) => (loadFactors[i] ?? 1) !== 1)) return;
  modelStore.model.loads = modelStore.model.loads.map((original, i) => {
    const f = loadFactors[i] ?? 1;
    if (f === 1) return original;
    // What every scaling of a load scales: a shell's values per corner and its variation too (a
    // soil or a fluid on a wall is q = 0, all of it in the variation).
    const intent = original.type === 'surface3d' && original.data.fromDef !== undefined
      ? { baseline: plainDeepCopy(original.data), factor: f }
      : undefined;
    const scaled = scaledLoad(original, f);
    return intent && scaled.type === 'surface3d' ? withScenarioSurfaceIntent(scaled, intent) : scaled;
  });
}

/**
 * A section with its area and strong-axis inertia scaled. It is written as a
 * properties-only section: a geometry-backed one reports its polygons'
 * values to the solver whatever its fields say, so scaling the fields alone
 * did nothing to a profile from the library.
 */
function scaledSection(sec: Section, fa: number, fi: number): Section {
  const p = solverProperties(sec);
  const spatialFactor = uiStore.is3DWorkspace ? fi : 1;
  const { iy, iz } = uiStore.is3DWorkspace ? spaceBendingInertias(sec, p) : p;
  const out = { ...sec, a: p.a * fa, iy: iy * fi, iz: iz * spatialFactor };
  if (p.j != null) out.j = p.j;
  delete (out as { canonical?: unknown }).canonical;
  return out;
}

function moveNodes(): void {
  const m = modelStore.model;
  const space = is3DWorkspace(uiStore.analysisMode);
  for (const [key, d] of Object.entries(nodeShift)) {
    const n = m.nodes.get(Number(key));
    if (!n || d.every((v) => v === 0)) continue;
    const plane = uiStore.drawPlane2D;
    const at = shownCoords(space ? n : projectNode(plane, n), space).map((v, i) => v + (d[i] ?? 0));
    const { x, y, z } = modelCoords(at, space);
    if (space) m.nodes.set(n.id, { ...n, x, y, z });
    else if (plane === 'xy') m.nodes.set(n.id, { ...n, x, y });
    else m.nodes.set(n.id, { ...n, ...to3D(plane, x, y, n) });
  }
  m.nodes = new Map(m.nodes);
}

function memberLength(elementId: number): number {
  const m = modelStore.model;
  const el = originalMembers.get(elementId);
  const a = el && m.nodes.get(el.nodeI), b = el && m.nodes.get(el.nodeJ);
  if (!a || !b) return 0;
  const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z ?? 0) - (a.z ?? 0);
  if (uiStore.is3DWorkspace) return Math.hypot(dx, dy, dz);
  const projected = to2D(uiStore.drawPlane2D, dx, dy, dz);
  return Math.hypot(projected.x, projected.y);
}

/* Positions apply after the nodes moved, so a load stays on the member it was on, within its new length. */
function pointStation(index: number, original: number, member: number, length: number): number {
  if (loadAt[index] === undefined && entryLengths.get(member) === length) return original;
  return Math.min(Math.max(loadAt[index] ?? original, 0), length);
}

function moveLoads(): void {
  const loads = [...modelStore.model.loads];
  let moved = false;
  for (const [i, l] of loads.entries()) {
    if (l.type !== 'pointOnElement' && l.type !== 'pointOnElement3d') continue;
    const d = l.data as { elementId: number; a: number };
    const a = pointStation(i, d.a, d.elementId, memberLength(d.elementId));
    if (Object.is(a, d.a)) continue;
    loads[i] = { ...l, data: { ...l.data, a } } as typeof l;
    moved = true;
  }
  for (const [key, nodeId] of Object.entries(loadNode)) {
    const i = Number(key), l = loads[i];
    if (i in loadAlong) continue;
    if (!l || (l.type !== 'nodal' && l.type !== 'nodal3d') || !modelStore.model.nodes.has(nodeId)) continue;
    if (l.data.nodeId === nodeId) continue;
    loads[i] = { ...l, data: { ...l.data, nodeId } } as typeof l;
    moved = true;
  }
  if (moved) modelStore.model.loads = loads;
}

function validStation(elementId: number, t: number): boolean {
  if (baseline?.elements.some(([id]) => id === elementId) && isInteriorSplit(t)) return true;
  uiStore.toast(translate('whatif.invalidPlacement'), 'error');
  return false;
}

function supportDestinationFree(id: number, destination: number | Along): boolean {
  const occupied = baseline?.supports.some(([other, support]) => {
    if (id === other) return false;
    const along = supportAlong[other];
    if (typeof destination === 'number') return !along && (supportNode[other] ?? support.nodeId) === destination;
    return along?.elementId === destination.elementId && along.t === destination.t;
  });
  if (occupied) uiStore.toast(translate('whatif.invalidPlacement'), 'error');
  return !occupied;
}

function placementLayout() {
  return { loadNode: { ...loadNode }, supportNode: { ...supportNode }, loadAlong: { ...loadAlong },
    supportAlong: { ...supportAlong }, nodeShift: { ...nodeShift } };
}

let acceptedLayout: ReturnType<typeof placementLayout>;

function restoreLayout(layout: ReturnType<typeof placementLayout>) {
  loadNode = { ...layout.loadNode };
  supportNode = { ...layout.supportNode };
  loadAlong = { ...layout.loadAlong };
  supportAlong = { ...layout.supportAlong };
  nodeShift = { ...layout.nodeShift };
}

function placeAlong(): true | false | { failedMember: number } {
  splitStations.clear();
  const m = modelStore.model;
  const baselineNodes = new Set(baseline?.nodes.map(([id]) => id));
  const destinations = new Map(Object.entries(supportNode).map(([id, node]) => [Number(id), node]));
  const byMember = new Map<number, Array<{ t: number; place: (nodeId: number) => void }>>();
  const add = (a: Along, place: (nodeId: number) => void) => {
    const t = a.t;
    byMember.set(a.elementId, [...(byMember.get(a.elementId) ?? []), { t, place }]);
  };
  for (const [key, a] of Object.entries(loadAlong)) {
    const load = m.loads[Number(key)];
    if (!load || (load.type !== 'nodal' && load.type !== 'nodal3d')) continue;
    add(a, (nodeId) => {
      const i = modelStore.model.loads.indexOf(load);
      if (i < 0) throw new Error(translate('whatif.invalidPlacement'));
      modelStore.model.loads = modelStore.model.loads.map((l, k) => (k === i ? { ...load, data: { ...load.data, nodeId } } as typeof load : l));
    });
  }
  for (const [key, a] of Object.entries(supportAlong)) {
    const id = Number(key);
    add(a, nodeId => destinations.set(id, nodeId));
  }
  for (const [elementId, list] of byMember) {
    const stations = [...new Set(list.map(p => p.t))].sort((a, b) => a - b);
    try {
      const split = modelStore.withoutUndo(() => modelStore.splitMember(elementId, stations, { keepOriginalId: true }));
      if (!split || split.nodeIds.length !== stations.length) throw new Error(translate('whatif.invalidPlacement'));
      const nodes = new Map(stations.map((t, i) => [t, split.nodeIds[i]!]));
      for (const [t, nodeId] of nodes) if (!baselineNodes.has(nodeId)) splitStations.set(nodeId, { elementId, t });
      for (const placement of list) placement.place(nodes.get(placement.t)!);
    } catch {
      return { failedMember: elementId };
    }
  }
  const occupied = new Set([...m.supports.values()].filter(s => !destinations.has(s.id)).map(s => s.nodeId));
  for (const nodeId of destinations.values()) {
    if (occupied.has(nodeId)) return false;
    occupied.add(nodeId);
  }
  const supports = new Map(m.supports);
  for (const [id, support] of supports) {
    const nodeId = destinations.get(id) ?? support.nodeId;
    if (nodeId !== support.nodeId) supports.set(id, { ...support, nodeId });
  }
  m.supports = supports;
  return true;
}

function recoverPlacements(snap: ModelSnapshot, requested: ReturnType<typeof placementLayout>, failedMember?: number) {
  const attempt = (layout: typeof requested) => {
    restoreLayout(layout);
    rebuild(snap);
    return placeAlong() === true;
  };
  let retained = acceptedLayout;
  if (!attempt(retained)) {
    retained = { loadNode: {}, supportNode: {}, loadAlong: {}, supportAlong: {}, nodeShift: {} };
  }
  const groups = [['nodeShift'], ['loadNode', 'loadAlong'], ['supportNode', 'supportAlong']] as const;
  for (const fields of groups) {
    const ids = new Set(fields.flatMap(field => [...Object.keys(requested[field]), ...Object.keys(retained[field])]));
    for (const key of ids) {
      const id = Number(key);
      if (fields.every(field => requested[field][id] === retained[field][id])) continue;
      if (failedMember !== undefined && fields.some(field =>
        (field === 'loadAlong' || field === 'supportAlong') && requested[field][id]?.elementId === failedMember)) continue;
      const candidate = { ...retained };
      for (const field of fields) {
        const updated = { ...retained[field] };
        if (id in requested[field]) updated[id] = requested[field][id]!;
        else delete updated[id];
        Object.assign(candidate, { [field]: updated });
      }
      if (attempt(candidate)) retained = candidate;
    }
  }
  if (!attempt(retained)) {
    restoreLayout({ loadNode: {}, supportNode: {}, loadAlong: {}, supportAlong: {}, nodeShift: {} });
    rebuild(snap);
    splitStations.clear();
  }
}

function apply(): void {
  const snap = baseline;
  if (!snap) return;
  if (!rebuilt && !whatIf.changed) return;
  rebuilt = true;
  rebuild(snap);
  const placed = placeAlong();
  if (placed !== true) {
    uiStore.toast(translate('whatif.invalidPlacement'), 'error');
    recoverPlacements(snap, placementLayout(), placed ? placed.failedMember : undefined);
  }
  acceptedLayout = placementLayout();
  appliedChange = whatIf.changed;
  ownVersion = modelStore.modelVersion;
  if (uiStore.analysisMode === 'pro') {
    void import('../engine/live-calc').then(({ runLiveCalc }) => runLiveCalc('pro', uiStore.axisConvention3D));
  }
}

function rebuild(snap: ModelSnapshot): void {
  restoreBaseline(snap);
  const m = modelStore.model;
  moveNodes();
  scaleLoads();
  moveLoads();

  if (all.e !== 1) for (const mat of m.materials.values()) mat.e *= all.e;
  if (all.a !== 1 || all.iy !== 1) {
    for (const [id, sec] of m.sections) m.sections.set(id, scaledSection(sec, all.a, all.iy));
  }

  /* A member of its own: its own copy of the material and section, scaled. */
  let nextMat = Math.max(0, ...m.materials.keys()) + 1;
  let nextSec = Math.max(0, ...m.sections.keys()) + 1;
  for (const [key, f] of Object.entries(members)) {
    const id = Number(key);
    const el = m.elements.get(id);
    if (!el || (f.e === 1 && f.a === 1 && f.iy === 1)) continue;
    const patch: Record<string, number> = {};
    if (f.e !== 1) {
      const mat = m.materials.get(el.materialId);
      if (mat) { m.materials.set(nextMat, { ...mat, id: nextMat, e: mat.e * f.e }); patch.materialId = nextMat++; }
    }
    if (f.a !== 1 || f.iy !== 1) {
      const sec = m.sections.get(el.sectionId);
      if (sec) { m.sections.set(nextSec, { ...scaledSection(sec, f.a, f.iy), id: nextSec }); patch.sectionId = nextSec++; }
    }
    m.elements.set(id, { ...el, ...patch });
  }

  modelStore.withoutUndo(() => {
    for (const [key, type] of Object.entries(supportTypes)) {
      modelStore.updateSupport(Number(key), { type });
    }
  });

  for (const [key, r] of Object.entries(releases)) {
    const el = m.elements.get(Number(key));
    if (el) m.elements.set(el.id, { ...el, ...(r.i ? { releaseI: r.i } : {}), ...(r.j ? { releaseJ: r.j } : {}) });
  }

  m.materials = new Map(m.materials);
  m.sections = new Map(m.sections);
  m.elements = new Map(m.elements);
}

function nextFrame(run: () => void): { cancel: () => void } {
  if (typeof requestAnimationFrame === 'function') {
    const id = requestAnimationFrame(run);
    return { cancel: () => cancelAnimationFrame(id) };
  }
  const id = setTimeout(run, 16);
  return { cancel: () => clearTimeout(id) };
}

function screenResponse(): Response | null {
  const screen = resultsStore.screen;
  const result = uiStore.is3DWorkspace ? screen.results3D : screen.results;
  if (!result) return null;
  const rows = (resultsStore.screenModelFor(result) ?? screen.model ?? screenModel()).responseRows;
  if (uiStore.is3DWorkspace) return screen.results3D && response3D(screen.results3D, rows, screen.envelopeActive ? screen.envelope3D : null);
  return screen.results && response2D(screen.results, rows, screen.envelopeActive ? screen.envelope2D : null);
}

function captureReference(): void {
  if (!baseline || appliedChange || ownVersion !== modelStore.modelVersion || resultsStore.screen.held) return;
  const selection = resultSelection();
  if (references.has(selection) || solveContext() !== baselineContext) return;
  const reference = screenResponse();
  if (reference) references.set(selection, reference);
}

function pump(): void {
  frame = null;
  if (!pending) return;
  if (referenceSolve === baseline || liveSolveBusy()) { frame = nextFrame(pump); return; }
  captureReference();
  pending = false;
  apply();
}

function schedule(): void {
  pending = true;
  frame ??= nextFrame(pump);
}

function cancelScheduled(): void {
  frame?.cancel();
  frame = null;
  pending = false;
}

export const whatIf = {
  pointStation,
  memberLength,
  get active() { return baseline !== null; },
  get loadFactors() { return loadFactors; },
  get all() { return all; },
  get members() { return members; },
  get releases() { return releases; },
  get supportTypes() { return supportTypes; },
  get loadAt() { return loadAt; },
  get loadNode() { return loadNode; },
  get supportNode() { return supportNode; },
  get nodeShift() { return nodeShift; },
  get reference() { return references.get(resultSelection()) ?? null; },
  /** The response before any change: taken once, on the first results of an unchanged model. */
  captureReference,
  screenResponse,
  async startReferenceSolve(): Promise<void> {
    captureReference();
    const session = baseline;
    if (!session || references.has(resultSelection()) || appliedChange || referenceSolve === session || liveSolveBusy()) return;
    referenceSolve = session;
    try {
      const { runLiveCalc } = await import('../engine/live-calc');
      if (session !== baseline) return;
      await runLiveCalc(uiStore.analysisMode, uiStore.axisConvention3D);
      if (session === baseline) captureReference();
    } finally {
      if (referenceSolve === session) referenceSolve = null;
    }
  },
  /** Whether anything differs from the model as it was on entry. */
  get changed(): boolean {
    return loadFactors.some((f) => f !== 1) || all.e !== 1 || all.a !== 1 || all.iy !== 1
      || Object.keys(members).some((id) => this.isMemberChanged(Number(id))) || Object.keys(releases).length > 0
      || Object.keys(supportTypes).length > 0 || Object.keys(loadAt).length > 0 || Object.keys(loadNode).length > 0
      || Object.keys(supportNode).length > 0 || Object.values(nodeShift).some((d) => d.some((v) => v !== 0))
      || Object.keys(loadAlong).length > 0 || Object.keys(supportAlong).length > 0;
  },
  get baseline() { return baseline; },

  /** Enter: remember the model and whether live calc was on, and turn it on. */
  open(): void {
    if (baseline) return;
    baseline = { ...modelStore.snapshot(), presentation3D: uiStore.viewportPresentation3D };
    stampAtOpen = recheckStore.capture();
    loadFactors = modelStore.model.loads.map(() => 1);
    all = { ...ONE };
    members = {};
    releases = {};
    supportTypes = {};
    loadAt = {};
    loadNode = {};
    supportNode = {};
    nodeShift = {};
    loadAlong = {};
    supportAlong = {};
    references.clear();
    baselineContext = solveContext();
    appliedChange = false;
    rebuilt = false;
    acceptedLayout = placementLayout();
    splitStations.clear();
    originalMembers = new Map(baseline.elements);
    entryLengths = new Map([...modelStore.elements.keys()].map(id => [id, memberLength(id)]));
    viewAtOpen = { showLoads: uiStore.showLoads, showLoads3D: uiStore.showLoads3D, hideLoadsWithDiagram: uiStore.hideLoadsWithDiagram };
    liveWasOn = uiStore.liveCalc;
    uiStore.liveCalc = true;
    uiStore.showWhatIf = true;
    ownVersion = modelStore.modelVersion;
    captureReference();
  },

  /** True when the model version moved and this session did not move it. */
  changedFromOutside(version: number): boolean {
    return baseline !== null && version !== ownVersion;
  },

  /** Leave: the model as it was, and live calc as it was — with results. */
  async close(): Promise<void> {
    cancelScheduled();
    const snap = baseline;
    baseline = null;
    uiStore.showWhatIf = false;
    if (!snap) return;
    const was = liveWasOn;
    uiStore.liveCalc = was;
    restoreView();
    if (!rebuilt) return;
    restoreBaseline(snap);
    // What the what-if solves stamped belongs to a model that no longer exists (recheck.svelte.ts).
    recheckStore.restoreStamp(stampAtOpen);
    if (!liveCalcFollowsEdits(was, uiStore.analysisMode)) {
      await tick();
      const { runLiveCalc } = await import('../engine/live-calc');
      await runLiveCalc(uiStore.analysisMode, uiStore.axisConvention3D);
    }
  },

  /** The model was replaced under the session (a project or example load): drop it, keep the new model. */
  abandon(): void {
    cancelScheduled();
    if (!baseline) return;
    baseline = null;
    uiStore.liveCalc = liveWasOn;
    restoreView();
  },

  setLoadFactor(i: number, f: number) { loadFactors[i] = f; schedule(); },
  setAll(k: keyof MemberFactors, f: number) { all[k] = f; schedule(); },
  memberFactors(id: number): MemberFactors { return members[id] ?? ONE; },
  setMember(id: number, k: keyof MemberFactors, f: number) {
    members[id] = { ...(members[id] ?? ONE), [k]: f };
    schedule();
  },
  setRelease(id: number, end: 'i' | 'j', r: Release) {
    const member = baseline?.elements.find(([key]) => key === id)?.[1];
    if (!member) return;
    const original = end === 'i' ? member.releaseI : member.releaseJ;
    const next = { ...releases[id] };
    if (r.my === !!original?.my && r.mz === !!original?.mz && r.t === !!original?.t
      && r.slide === original?.slide && (!r.slide || (r.slideAxis ?? 'global') === (original?.slideAxis ?? 'global'))) delete next[end];
    else next[end] = r;
    if (next.i || next.j) releases[id] = next;
    else delete releases[id];
    schedule();
  },
  setSupportType(id: number, type: SupportType) {
    if (baseline?.supports.find(([key]) => key === id)?.[1].type === type) delete supportTypes[id];
    else supportTypes[id] = type;
    schedule();
  },
  setLoadAt(i: number, a: number) {
    if (baseline?.loads[i]?.data.a === a) delete loadAt[i];
    else loadAt[i] = a;
    schedule();
  },
  setLoadNode(i: number, nodeId: number) {
    const load = baseline?.loads[i];
    if (!load || (load.type !== 'nodal' && load.type !== 'nodal3d')) return;
    const along = splitStations.get(nodeId);
    if (along) { this.setLoadAlong(i, along.elementId, along.t); return; }
    if (!baseline?.nodes.some(([id]) => id === nodeId)) {
      uiStore.toast(translate('whatif.invalidPlacement'), 'error');
      return;
    }
    delete loadAlong[i];
    if (baseline?.loads[i]?.data.nodeId === nodeId) delete loadNode[i];
    else loadNode[i] = nodeId;
    schedule();
  },
  setSupportNode(id: number, nodeId: number) {
    if (!baseline?.supports.some(([key]) => key === id)) return;
    const along = splitStations.get(nodeId);
    if (along) { this.setSupportAlong(id, along.elementId, along.t); return; }
    if (!baseline?.nodes.some(([key]) => key === nodeId)) {
      uiStore.toast(translate('whatif.invalidPlacement'), 'error');
      return;
    }
    if (!supportDestinationFree(id, nodeId)) return;
    delete supportAlong[id];
    if (baseline?.supports.find(([key]) => key === id)?.[1].nodeId === nodeId) delete supportNode[id];
    else supportNode[id] = nodeId;
    schedule();
  },
  get loadAlong() { return loadAlong; },
  get supportAlong() { return supportAlong; },
  /** A nodal load carried onto a member, at `t` of its length from node I. */
  setLoadAlong(i: number, elementId: number, t: number): false | void {
    const load = baseline?.loads[i];
    if (!load || (load.type !== 'nodal' && load.type !== 'nodal3d') || !validStation(elementId, t)) return false;
    delete loadNode[i];
    loadAlong[i] = { elementId, t };
    schedule();
    return undefined;
  },
  setSupportAlong(id: number, elementId: number, t: number): false | void {
    if (!baseline?.supports.some(([key]) => key === id) || !validStation(elementId, t) || !supportDestinationFree(id, { elementId, t })) return false;
    delete supportNode[id];
    supportAlong[id] = { elementId, t };
    schedule();
    return undefined;
  },

  /** Whether the canvas draws the loads, with or without a diagram on screen. */
  get loadsShown(): boolean {
    if (uiStore.is3DWorkspace) return loadsLayerDrawn(currentLoadDrawView());
    const screen = resultsStore.screen;
    return loadsDrawn2D(uiStore.showLoads, uiStore.hideLoadsWithDiagram, !!screen.results && screen.diagram !== 'none');
  },
  showLoads(on: boolean) {
    if (is3DWorkspace(uiStore.analysisMode)) uiStore.showLoads3D = on; else uiStore.showLoads = on;
    if (on) uiStore.hideLoadsWithDiagram = false;
  },
  setNodeShift(id: number, axis: number, d: number) {
    const cur = [...(nodeShift[id] ?? [0, 0, 0])];
    cur[axis] = d;
    nodeShift[id] = cur;
    schedule();
  },

  /** Everything back to the model as it was on entry. */
  reset() {
    loadFactors = loadFactors.map(() => 1);
    all = { ...ONE };
    members = {};
    releases = {};
    supportTypes = {};
    loadAt = {};
    loadNode = {};
    supportNode = {};
    nodeShift = {};
    loadAlong = {};
    supportAlong = {};
    schedule();
  },

  /** Whether a member differs from the baseline in anything the panel changes. */
  isMemberChanged(id: number): boolean {
    const f = members[id];
    return !!releases[id] || (!!f && (f.e !== 1 || f.a !== 1 || f.iy !== 1));
  },
};
