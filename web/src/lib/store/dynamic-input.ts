/**
 * The input every dynamic analysis runs on: the model with its offsets, its mass source, and the
 * densities that carry it. One builder for the advanced panel's modal, spectral, time history and
 * harmonic runs and for the spectral load cases, so none of them weighs the structure differently.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { t } from '../i18n';
import { imposedRefusal } from '../engine/solver-service';
import { flatWithOffsets, hasOffsets } from '../engine/model-embedding';
import { withMassSource, densitiesFor } from '../engine/dynamics/mass-source-model';
import { massWeightLoads } from '../engine/dynamics/mass-weights';
import type { MassSourceReport, MassWeight } from '../engine/dynamics/mass-source';
import { eigenDivisionsOf } from '../engine/analysis-settings';
import type { ModelData } from '../engine/solver-service';
import type { Load } from './model.svelte';
import type { SolverInput3D } from '../engine/types-3d';
import type { Subdivision } from '../model/edit/analysis-subdivision';
import type { Meshed3D } from '../engine/eigen-mesh';

/**
 * The static input of an advanced analysis.
 *
 * `offsets`: for an analysis whose solver takes the rigid arms of the member and shell offsets
 * (P-Delta, the eigen-analyses and the dynamic ones). Without it the input is the centerline, and
 * a model with offsets is refused: it would be answered for a model that is not the one drawn. So is
 * a flat model solved standing up, whose input has no arms.
 *
 * `caseDisplacements`: for an analysis that solves the model's loads statically, every case
 * together as the linear "All loads" solve does (P-Delta, the imperfections' P-Delta, the
 * corotational solve, Winkler, SSI, creep); the cases' imposed displacements go on the supports
 * as that solve puts them. Left out of the eigen-analyses, the dynamic ones, the staged one
 * (its supports enter at the first stage, so every case's displacement would too), the
 * pushover's load factor and the influence line. `uncut`: no member cut for a load.
 */
export function centerlineInput(opts: { uncut?: boolean; caseDisplacements?: boolean; offsets?: boolean } = {}) {
  const { offsets = false, ...rest } = opts;
  refuseUnsupported(opts);
  // The store's builder, so these analyses read the project's rules (self-weight as stated, the
  // shear-deformation switch, groups) exactly as Solve does.
  const input = modelStore.buildSolverInput3D(uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand', { expandMemberOffsets: offsets && 'insertions', ...rest });
  if (!input) throw new Error(t('advanced.emptyModel'));
  return input;
}

/** The input with its offsets and every straight member cut into the project's eigen divisions (`AnalysisSettings.eigenDivisions`). */
export function meshedAnalysisInput(opts: { caseDisplacements?: boolean } = {}): Meshed3D {
  refuseUnsupported({ ...opts, offsets: true });
  const meshed = modelStore.buildMeshedSolverInput3D(eigenDivisionsOf(modelStore.model.analysis), uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand', { expandMemberOffsets: 'insertions', ...opts });
  if (!meshed) throw new Error(t('advanced.emptyModel'));
  return meshed;
}

function refuseUnsupported(opts: { caseDisplacements?: boolean; offsets?: boolean }): void {
  // A jointed model would solve as rigid on the centerline: refused, as Solve's advanced paths do.
  if (modelStore.hasSlidingJoints()) throw new Error(t('advanced.slidingUnsupported'));
  if (modelStore.hasJoint3D()) throw new Error(t('advanced.jointsUnsupported'));
  if (flatWithOffsets(modelStore.model)) throw new Error(t('advanced.offsetsFlatModel'));
  if (!opts.offsets && hasOffsets(modelStore.model)) throw new Error(t('advanced.offsetsUnsupported'));
  // A case's imposed displacement on a direction no support holds is refused by node, as the
  // linear solve refuses it; the input builder could only drop it without a word.
  if (opts.caseDisplacements) {
    const refused = imposedRefusal(modelStore.model);
    if (refused) throw new Error(refused);
  }
}

/** The dynamic input with the project's mass source, its densities, and what was taken as mass. */
export function dynamicInput(): { input: any; densities: Map<number, number>; report: MassSourceReport } {
  return withProjectMass(modelStore.model, centerlineInput({ offsets: true }));
}

/**
 * `dynamicInput` on the members cut into the project's eigen divisions. `sub` maps the pieces back
 * to the members (`eigen-mesh.ts` `onMembers`).
 */
export function meshedDynamicInput(): { input: any; densities: Map<number, number>; report: MassSourceReport; sub: Subdivision } {
  const meshed = meshedAnalysisInput();
  const { sub } = meshed;
  const onWholeMembers = (weights: readonly MassWeight[]) => sub.onSegments(massWeightLoads(sub.whole as never, weights, uiStore.axisConvention3D === 'leftHand'));
  return { ...withProjectMass(sub.model, meshed.input, onWholeMembers), sub };
}

function withProjectMass(m: Pick<ModelData, 'nodes' | 'elements' | 'supports' | 'loads' | 'materials' | 'sections' | 'quads' | 'plates' | 'constraints' | 'connectors' | 'groups'>, input: SolverInput3D, weightLoads?: (weights: readonly MassWeight[]) => Load[]) {
  const md = {
    nodes: m.nodes, elements: m.elements, supports: m.supports,
    loads: m.loads, materials: m.materials, sections: m.sections,
    quads: m.quads, plates: m.plates, constraints: m.constraints,
    connectors: m.connectors, groups: m.groups,
  };
  const ms = withMassSource(md as never, modelStore.model.loadCases, modelStore.model.massSource, input, uiStore.axisConvention3D === 'leftHand', weightLoads);
  return { input: ms.input, densities: densitiesFor(ms.input, ms.densities), report: ms.report };
}
