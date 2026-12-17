/**
 * The input every dynamic analysis runs on: the model on its centerline, its mass source, and the
 * densities that carry it. One builder for the advanced panel's modal, spectral, time history and
 * harmonic runs and for the spectral load cases, so none of them weighs the structure differently.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { t } from '../i18n';
import { imposedRefusal } from '../engine/solver-service';
import { modelHasMemberOffsets } from '../engine/member-offsets';
import { modelHasShellOffsets } from '../engine/shell-offsets';
import { withMassSource, densitiesFor } from '../engine/dynamics/mass-source-model';
import type { MassSourceReport } from '../engine/dynamics/mass-source';
import { eigenDivisionsOf } from '../engine/analysis-settings';
import type { ModelData } from '../engine/solver-service';
import type { SolverInput3D } from '../engine/types-3d';
import type { Subdivision } from '../model/edit/analysis-subdivision';
import type { Meshed3D } from '../engine/eigen-mesh';

/**
 * The static input on the centerline (the dynamic payloads carry no constraints for offset helpers).
 *
 * `caseDisplacements`: for an analysis that solves the model's loads statically, every case
 * together as the linear "All loads" solve does (P-Delta, the imperfections' P-Delta, the
 * corotational solve, Winkler, SSI, creep); the cases' imposed displacements go on the supports
 * as that solve puts them. Left out of the eigen-analyses, the dynamic ones, the staged one
 * (its supports enter at the first stage, so every case's displacement would too), the
 * pushover's load factor and the influence line. `uncut`: no member cut for a load.
 */
export function centerlineInput(opts: { uncut?: boolean; caseDisplacements?: boolean } = {}) {
  refuseOffCenterline(opts);
  // The store's builder, so these analyses read the project's rules (self-weight as stated, the
  // shear-deformation switch, groups) exactly as Solve does.
  const input = modelStore.buildSolverInput3D(uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand', { expandMemberOffsets: false, ...opts });
  if (!input) throw new Error(t('advanced.emptyModel'));
  return input;
}

/** `centerlineInput` with every straight member cut into the project's eigen divisions (`AnalysisSettings.eigenDivisions`). */
export function meshedCenterlineInput(opts: { caseDisplacements?: boolean } = {}): Meshed3D {
  refuseOffCenterline(opts);
  const meshed = modelStore.buildMeshedSolverInput3D(eigenDivisionsOf(modelStore.model.analysis), uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand', { expandMemberOffsets: false, ...opts });
  if (!meshed) throw new Error(t('advanced.emptyModel'));
  return meshed;
}

function refuseOffCenterline(opts: { caseDisplacements?: boolean }): void {
  // A jointed model would solve as rigid on the centerline: refused, as Solve's advanced paths do.
  if (modelStore.hasSlidingJoints()) throw new Error(t('advanced.slidingUnsupported'));
  if (modelStore.hasJoint3D()) throw new Error(t('advanced.jointsUnsupported'));
  // A declared insertion (member offset) or shell offset would be solved on the node lines here,
  // since this input is built without the helper nodes and rigid arms that carry them: centred
  // results presented as the model's. Refused, as the joints are; the static solve and the
  // combinations expand them (`member-offsets.ts`), and the engine's eigen solvers do take
  // eccentric constraints, but this chain (mass source, spectral cases, histories) has not been
  // carried through helper nodes, so it says so instead of answering for a model it did not solve.
  if (modelHasMemberOffsets(modelStore.elements.values()) || modelHasShellOffsets(modelStore.plates, modelStore.quads)) {
    throw new Error(t('advanced.offsetsUnsupported'));
  }
  // A case's imposed displacement on a direction no support holds is refused by node, as the
  // linear solve refuses it; the input builder could only drop it without a word.
  if (opts.caseDisplacements) {
    const refused = imposedRefusal(modelStore.model);
    if (refused) throw new Error(refused);
  }
}

/** The dynamic input with the project's mass source, its densities, and what was taken as mass. */
export function dynamicInput(): { input: any; densities: Map<number, number>; report: MassSourceReport } {
  return withProjectMass(modelStore.model, centerlineInput());
}

/**
 * `dynamicInput` on the members cut into the project's eigen divisions. `sub` maps the pieces back
 * to the members (`eigen-mesh.ts` `onMembers`).
 */
export function meshedDynamicInput(): { input: any; densities: Map<number, number>; report: MassSourceReport; sub: Subdivision } {
  const meshed = meshedCenterlineInput();
  return { ...withProjectMass(meshed.sub.model, meshed.input), sub: meshed.sub };
}

function withProjectMass(m: Pick<ModelData, 'nodes' | 'elements' | 'supports' | 'loads' | 'materials' | 'sections' | 'quads' | 'plates' | 'constraints' | 'connectors'>, input: SolverInput3D) {
  const md = {
    nodes: m.nodes, elements: m.elements, supports: m.supports,
    loads: m.loads, materials: m.materials, sections: m.sections,
    quads: m.quads, plates: m.plates, constraints: m.constraints,
    connectors: m.connectors,
  };
  const ms = withMassSource(md as never, modelStore.model.loadCases, modelStore.model.massSource, input, uiStore.axisConvention3D === 'leftHand');
  return { input: ms.input, densities: densitiesFor(ms.input, ms.densities), report: ms.report };
}
