/**
 * switch-2d.ts — carrying a 3D model into the 2D workspace.
 *
 * # The question this asks
 *
 * A 3D model cannot simply be looked at in 2D: the 2D solver has three
 * degrees of freedom per node and no notion of an out-of-plane coordinate, so
 * SOMETHING has to be decided about the third dimension before the switch can
 * mean anything. There are exactly three answers, and they are answers to
 * different questions:
 *
 *   * **Stay in 3D** — the switch was a mistake.
 *   * **Project** — flatten everything onto a plane. Answers "what does all of
 *     this look like from the side", which for a warehouse is every frame
 *     drawn on top of one frame.
 *   * **Slice** — take what lies in ONE plane, at a distance you choose.
 *     Answers "give me the frame on grid line 12", which is usually what was
 *     meant, and which the old dialog could not do at all.
 *
 * The fourth — erase and start empty — is not an answer to the question; it is
 * declining to bring the model at all, which is why it sits apart and asks
 * again before doing it.
 *
 * # Why a module and not a component
 *
 * Two callers already need this: the ribbon in the current shell and the
 * legacy toolbar PRO still mounts. Two implementations of "replace the model,
 * remember the original, remap the plane, clear the results" is two chances to
 * forget the backup — and the backup is the only thing standing between a user
 * and the loss of a 3D model they spent an afternoon on.
 */

import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { resultsStore } from './results.svelte';
import {
  buildSimplified2DModel, countCollapsedElements, type DrawPlane,
} from '../geometry/plane-projection';
import { sliceModelAtPlane, planeOffsets, type PlaneOffset, SLICE_TOL } from '../geometry/plane-slice';
import { planeBending, type PlaneBending } from '../geometry/plane-cut-guard';
import { ModelInputError } from '../engine/model-input-numbers';
import { constraintsAcrossDepth, constraintsCoupledAcrossPlane, constraintsInXY, constraintsInXZ } from '../engine/constraint-2d-remap';
import type { Constraint3D } from '../engine/types-3d';
import type { Section } from './model.svelte';

/**
 * The geometry modules describe a support structurally, with an index
 * signature for the type-specific fields (spring stiffnesses, prescribed
 * displacements) they pass through without reading. `Support` is a closed
 * interface, and TypeScript will not widen a closed interface into an indexed
 * one even when every declared field lines up — so the crossing is made here,
 * once, at the boundary between the typed store and the generic geometry,
 * rather than by loosening either side.
 */
type LooseSupport = { id: number; nodeId: number; type: string; [k: string]: unknown };
type LooseLoad = { type: string; data: Record<string, unknown> };
const supportsForGeometry = (): Iterable<LooseSupport> =>
  modelStore.supports.values() as unknown as Iterable<LooseSupport>;
/** Same crossing, same reason: `Load`'s `data` is a union of per-type shapes. */
const loadsForGeometry = (): Iterable<LooseLoad> =>
  modelStore.loads as unknown as Iterable<LooseLoad>;

export type { DrawPlane, PlaneOffset };

/** Supports and loads that only a 3D model can carry. */
const SUPPORTS_3D = new Set(['fixed3d', 'pinned3d', 'spring3d', 'rollerXZ', 'rollerXY', 'rollerYZ', 'custom3d']);
const LOADS_3D = new Set(['nodal3d', 'distributed3d', 'pointOnElement3d', 'surface3d', 'prestress3d', 'displacement3d']);

/**
 * Whether the model is already flat enough to switch without deciding anything.
 *
 * A model drawn in 3D that happens to have every node at z = 0 and no 3D-only
 * conditions IS a 2D model; asking its author to choose a projection plane for
 * it would be asking a question with one possible answer.
 */
export function isModelNative2D(): boolean {
  for (const node of modelStore.nodes.values()) {
    if (Math.abs(node.z ?? 0) > 1e-9) return false;
  }
  for (const s of modelStore.supports.values()) {
    if (SUPPORTS_3D.has(s.type)) return false;
  }
  for (const l of modelStore.loads) {
    if (LOADS_3D.has(l.type)) return false;
    // A temperature difference across local y is out of the plane.
    if (l.type === 'thermal' && l.data.dtGradientY) return false;
  }
  return true;
}

/** True when switching to 2D needs the user to decide something first. */
export function needsPlaneChoice(): boolean {
  return modelStore.nodes.size > 0 && !isModelNative2D();
}

/** How many members would become points if the model were flattened onto each plane. */
export function collapsedByPlane(): Record<DrawPlane, number> {
  const nodes = [...modelStore.nodes.values()];
  const elements = [...modelStore.elements.values()];
  return {
    xy: countCollapsedElements('xy', nodes, elements),
    xz: countCollapsedElements('xz', nodes, elements),
    yz: countCollapsedElements('yz', nodes, elements),
  };
}

/** The cuts available on a plane, with what each would yield. */
export function cutsOn(plane: DrawPlane): PlaneOffset[] {
  return planeOffsets(
    plane, modelStore.nodes.values(), modelStore.elements.values(), modelStore.supports.values(),
    // Loads too, so the dialog can warn about a cut that takes none BEFORE it is
    // made. That is the failure the solver will not report: it solves, and every
    // result is zero.
    loadsForGeometry(),
  );
}

/**
 * The 3D model as it was before the switch.
 *
 * Module-level rather than per-component: the dialog that starts the switch is
 * unmounted long before the button that undoes it is pressed, and a backup
 * that dies with its component is not a backup.
 */
let backup: {
  nodes: Map<number, unknown>;
  elements: Map<number, unknown>;
  supports: Map<number, unknown>;
  loads: unknown[];
  constraints: Constraint3D[];
  turnedSections: number[];
} | null = null;

export function hasBackup(): boolean {
  return backup !== null;
}

function takeBackup() {
  // Only once. A second switch — 3D → 2D → 3D → 2D — must not overwrite the
  // original with the simplified version, which would make the round trip
  // lossy in a way nothing on screen would reveal.
  if (backup) return;
  backup = {
    nodes: new Map(modelStore.nodes),
    elements: new Map(modelStore.elements),
    supports: new Map(modelStore.supports),
    loads: [...modelStore.loads],
    constraints: [...modelStore.constraints],
    turnedSections: [],
  };
}

/** What a conversion did, for the banner that stays on screen afterwards. */
export interface SwitchStats {
  mergedNodes: number;
  removedElements: number;
  duplicateElements: number;
  /** Present only for a slice: what the cut left behind. */
  droppedCrossing?: number;
  droppedElsewhere?: number;
  /**
   * Load the cut left behind, which is the count this banner most needs.
   *
   * The dialog warns before the cut; this is what stays on screen while the
   * results are read. A frame missing members looks weaker than it is and the
   * reader distrusts it. A frame missing LOAD looks stronger, solves, and
   * reports zero — so the standing context is exactly where the number has to
   * survive, not just the moment before the decision.
   */
  droppedLoads?: number;
  /**
   * Members whose section bends this plane about an axis of its own that the plane solver has no
   * name for (oblique to the plane, or a channel or angle that would have to be turned over):
   * the plane model gives them the inertia they bend with in the plane while the other direction
   * is held, under a section of their own named after the plane.
   */
  approximatedMembers?: number;
  /** Diaphragms, links and MPCs the plane model cannot keep: one reaching out of the cut, or one coupling the plane with its normal. */
  droppedConstraints?: number;
  /** Which plane and, for a slice, where. */
  plane: DrawPlane;
  offset?: number;
}

export type SwitchOutcome = { ok: true; stats: SwitchStats } | { ok: false; error: string };

/**
 * The sections the plane model bends its members with: a turned copy where the space model bends
 * a member about the other axis of a section that turns safely, and an in-plane copy where nothing
 * the plane solver reads can name the axis (`PlaneBending.inPlane`).
 */
function planeSections(
  elements: Map<number, { sectionId: number; variableSection?: { sectionJ: number } }>,
  turns: PlaneBending['turns'],
  inPlane: PlaneBending['inPlane'],
  plane: DrawPlane,
): { sections: Map<number, Section>; added: number[] } | null {
  if (turns.size === 0 && inPlane.size === 0) return null;
  const sections = new Map(modelStore.sections);
  const added: number[] = [];
  const derived = new Map<string, number>();
  let next = Math.max(0, ...sections.keys()) + 1;
  const copy = (key: string, make: (id: number) => Section) => {
    let id = derived.get(key);
    if (id === undefined) {
      id = next++;
      derived.set(key, id);
      sections.set(id, make(id));
      added.push(id);
    }
    return id;
  };
  const turnedId = (sid: number, rotation: number) =>
    copy(`${sid}:${rotation}`, (id) => ({ ...sections.get(sid)!, id, rotation }));
  /*
   * A properties-only section: no outline, no canonical geometry, no turn. The plane solver then
   * reads `iy` as it is (`effectiveBendingInertia`), which is the one number this copy carries.
   */
  const inPlaneId = (sid: number, inertia: number) => copy(`${sid}:in-plane:${inertia.toPrecision(12)}`, (id) => {
    const { canonical: _c, polygon: _p, drawn: _d, composition: _k, built: _b, ...base } = sections.get(sid)! as Section & Record<string, unknown>;
    return { ...base, id, name: `${base.name} (${plane.toUpperCase()})`, shape: 'generic', rotation: 0, iy: inertia, iz: inertia } as Section;
  });
  const swap = (memberId: number, to: (sid: number) => number | undefined) => {
    const e = elements.get(memberId);
    if (!e) return;
    const turned = { ...e };
    const main = to(e.sectionId);
    if (main !== undefined) turned.sectionId = main;
    const j = e.variableSection ? to(e.variableSection.sectionJ) : undefined;
    if (e.variableSection && j !== undefined) turned.variableSection = { ...e.variableSection, sectionJ: j };
    elements.set(memberId, turned);
  };
  for (const [memberId, { rotation, sections: sids }] of turns) {
    swap(memberId, (sid) => (sids.includes(sid) ? turnedId(sid, rotation) : undefined));
  }
  for (const [memberId, inertias] of inPlane) {
    swap(memberId, (sid) => { const i = inertias.get(sid); return i === undefined ? undefined : inPlaneId(sid, i); });
  }
  return { sections, added };
}

function land(m: {
  nodes: Map<number, { id: number; x: number; y: number }>;
  elements: Map<number, unknown>;
  supports: Map<number, unknown>;
  loads: unknown[];
}, plane: DrawPlane, bending: CutBending) {
  const derived = planeSections(m.elements as Map<number, never>, bending.turns, bending.inPlane, plane);
  if (derived && backup) backup.turnedSections.push(...derived.added);
  modelStore.replaceModelData(
    m.nodes as never, m.elements as never, m.supports as never, m.loads as never,
    derived?.sections, constraintsInXY(plane, bending.kept),
  );
  /*
   * The builder has already rewritten the coordinates into the 2D convention,
   * so the viewport and the solver must NOT remap them a second time — which
   * is what a drawPlane2D other than 'xy' would tell them to do.
   */
  uiStore.drawPlane2D = 'xy';
  uiStore.simplified2DMode = true;
  uiStore.analysisMode = '2d';
  resultsStore.clear();
}

function constraintNodes(c: Constraint3D): number[] {
  switch (c.type) {
    case 'diaphragm': return [c.masterNode, ...c.slaveNodes];
    case 'linearMPC': return c.terms.map((t) => t.nodeId);
    default: return [c.masterNode, c.slaveNode];
  }
}

function constraintsReaching(kept: Iterable<number>): Constraint3D[] {
  const nodes = new Set(kept);
  return modelStore.constraints.filter((c) => constraintNodes(c).some((n) => nodes.has(n)));
}

/** How the plane model of a cut bends its members, and which of the space model's constraints it keeps. */
interface CutBending {
  turns: PlaneBending['turns'];
  inPlane: PlaneBending['inPlane'];
  /** The constraints kept, as the space model writes them. */
  kept: Constraint3D[];
  dropped: number;
}

/** Whether the plane model can keep this constraint: inside the cut, and moving only in the plane. */
function keepsInPlane(c: Constraint3D, plane: DrawPlane, inCut: ReadonlySet<number>, inModel: ReadonlySet<number>): boolean {
  if (constraintNodes(c).some((n) => !inCut.has(n) || !inModel.has(n))) return false;
  if (constraintsCoupledAcrossPlane(constraintsInXZ(plane, [c])).length > 0) return false;
  return constraintsAcrossDepth(plane, [c], (id) => modelStore.nodes.get(id)).length === 0;
}

/**
 * The plane model of this cut as the space model bends it. What a plane model cannot carry as it is
 * does not refuse the cut: it is carried as close as it can be and counted, for the banner that
 * stays on screen while its results are read (`SwitchStats`). Only a constraint written wrong (a
 * seventh release) refuses it, with the message that names the field, as every other entry does.
 */
function cutBending(plane: DrawPlane, kept: Iterable<number>, landed: Iterable<number>, members: Iterable<number>): CutBending | { error: string } {
  const inCut = new Set(kept);
  const inModel = new Set(landed);
  const reaching = constraintsReaching(inCut);
  try {
    constraintsInXZ(plane, reaching);
  } catch (error) {
    if (error instanceof ModelInputError) return { error: error.message };
    throw error;
  }
  const keptConstraints = reaching.filter((c) => keepsInPlane(c, plane, inCut, inModel));
  const bending = planeBending(plane, members, modelStore.elements, modelStore.nodes, modelStore.sections);
  return { turns: bending.turns, inPlane: bending.inPlane, kept: keptConstraints, dropped: reaching.length - keptConstraints.length };
}

const cutNotes = (bending: CutBending) => ({
  ...(bending.inPlane.size > 0 ? { approximatedMembers: bending.inPlane.size } : {}),
  ...(bending.dropped > 0 ? { droppedConstraints: bending.dropped } : {}),
});

/** Flatten the whole structure onto a plane. */
export function projectOnto(plane: DrawPlane): SwitchOutcome {
  const result = buildSimplified2DModel(
    plane,
    modelStore.nodes.values(),
    modelStore.elements.values(),
    supportsForGeometry(),
    loadsForGeometry(),
    modelStore.materials,
    modelStore.sections,
  );
  if (!result.ok) return { ok: false, error: result.error };
  const bending = cutBending(plane, modelStore.nodes.keys(), result.model.nodes.keys(), result.model.elements.keys());
  if ('error' in bending) return { ok: false, error: bending.error };

  takeBackup();
  land(result.model, plane, bending);
  const stats: SwitchStats = { ...result.model.stats, ...cutNotes(bending), plane };
  uiStore.simplified2DStats = stats;
  return { ok: true, stats };
}

/** Take the frame lying in a plane at a given distance along its normal. */
export function sliceAt(plane: DrawPlane, offset: number, tol = SLICE_TOL): SwitchOutcome {
  const result = sliceModelAtPlane(
    plane,
    offset,
    modelStore.nodes.values(),
    modelStore.elements.values(),
    supportsForGeometry(),
    loadsForGeometry(),
    modelStore.materials,
    modelStore.sections,
    tol,
  );
  if (!result.ok) return { ok: false, error: result.error };
  const bending = cutBending(plane, result.model.nodes.keys(), result.model.nodes.keys(), result.model.elements.keys());
  if ('error' in bending) return { ok: false, error: bending.error };

  takeBackup();
  land(result.model, plane, bending);
  const stats: SwitchStats = {
    ...result.model.stats,
    ...cutNotes(bending),
    droppedCrossing: result.slice.crossingElements,
    droppedElsewhere: result.slice.elsewhereElements,
    droppedLoads: result.slice.droppedLoads,
    plane,
    offset,
  };
  uiStore.simplified2DStats = stats;
  return { ok: true, stats };
}

/** Drop the model and start again in 2D. Destructive; ask first. */
export function eraseAndSwitch(): void {
  modelStore.clear();
  backup = null;
  uiStore.simplified2DMode = false;
  uiStore.simplified2DStats = null;
  uiStore.drawPlane2D = 'xy';
  uiStore.analysisMode = '2d';
  resultsStore.clear();
}

/** Switch to 2D with nothing to decide — a model already flat, or no model. */
export function switchPlain(): void {
  uiStore.drawPlane2D = 'xy';
  uiStore.analysisMode = '2d';
}

function withoutSections(ids: number[]): Map<number, Section> {
  const sections = new Map(modelStore.sections);
  for (const id of ids) sections.delete(id);
  return sections;
}

/** Put the original 3D model back. */
export function restore3D(): void {
  if (backup) {
    modelStore.replaceModelData(
      backup.nodes as never,
      backup.elements as never,
      backup.supports as never,
      backup.loads as never,
      backup.turnedSections.length > 0 ? withoutSections(backup.turnedSections) : undefined,
      backup.constraints,
    );
    backup = null;
  }
  uiStore.simplified2DMode = false;
  uiStore.simplified2DStats = null;
  uiStore.drawPlane2D = 'xy';
  uiStore.analysisMode = '3d';
  resultsStore.clear();
}

/**
 * Forget the backup and the simplified-2D flags because the MODEL they
 * describe is gone.
 *
 * The backup is module-level, so without this it survives whatever model
 * replaces the one it was taken from: slice model A, open project B, and the
 * ribbon's dim-up button would "restore" A over B, wiping it. The reset is
 * wired into the two funnels every wholesale replacement goes through —
 * `modelStore.clear()` (new project, example load) and `deserializeProject()`
 * in file.ts (file open). `modelStore.restore()` is deliberately NOT a hook:
 * undo/redo and a cancelled CAD draft also go through it with snapshots of
 * the SAME model, where the backup is still the only way back to the 3D
 * original.
 *
 * The ui flags are written through the store's public setters, here rather
 * than in ui.svelte.ts, so the invariant "no backup ⇒ not in simplified
 * mode" has exactly one owner.
 */
let onReset: (() => void) | null = null;

/** Called with every reset below, so a tab's kept base goes with the model it belonged to. */
export function onSwitchReset(fn: () => void): void {
  onReset = fn;
}

export function resetSwitchBackup(): void {
  onReset?.();
  backup = null;
  uiStore.simplified2DMode = false;
  uiStore.simplified2DStats = null;
}
