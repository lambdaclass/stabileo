import { buildLoadPlan, type LoadModelData, type LoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { loadCodeFor } from '../../codes/families';
import type { ImposedLoadCode } from '../../codes/families/load-codes';
import type { EngineMessage } from '../../codes/message';
import type { ProjectRegulations } from '../../codes/roles';

/** The codes a project binds, with what each reads. */
export interface ProjectLoadCodes {
  regulations: ProjectRegulations;
  codeInputs: Readonly<Record<string, unknown>>;
}

export interface Box { minX: number; maxX: number; minY: number; maxY: number }

const occupancyOf = (codes: ProjectLoadCodes): string =>
  (loadCodeFor(codes.regulations.loads.adapterId) as ImposedLoadCode | undefined)?.defaultOccupancy ?? 'oficina';

/** The generator refuses the mass of a bar with no weight at all. */
const WEIGHTLESS = 1e-9;

/** A frame with no weight of its own, for a code's module to read a roof's or a mass's shape off. */
export function skeletonModel() {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  const model: LoadModelData = {
    nodes, elements, sections: new Map([[1, { id: 1, a: WEIGHTLESS }]]), materials: new Map([[1, { id: 1, rho: 1 }]]), loadCases: [],
  };
  return {
    model,
    node: (x: number, y: number, z: number) => { const id = nodes.size + 1; nodes.set(id, { id, x, y, z }); return id; },
    bar: (nodeI: number, nodeJ: number) => { const id = elements.size + 1; elements.set(id, { id, nodeI, nodeJ, sectionId: 1, materialId: 1 }); return id; },
  };
}

export type SnowInput = NonNullable<LoadPlanInput['snow']>;

export const NO_SNOW: SnowInput = {
  enabled: false, pg: 0, source: '', terrain: 'C', exposure: 'partial', thermal: 'unheated', category: 'II', roofKind: 'gable', slippery: false, partial: false,
};

const OF_LIVE_LOAD = /\.blocked\.concentrated(Live|Rule|Roof)$/;

/** A plan of the frame alone. It carries no live load, so what the loads code refuses to generate of one refuses nothing here. */
export function planOf(codes: ProjectLoadCodes, model: LoadModelData, over: Partial<LoadPlanInput>): LoadPlan {
  const plan = buildLoadPlan({
    regulations: codes.regulations, codeInputs: codes.codeInputs, model, dead: [], occupancyKey: occupancyOf(codes),
    tributaryWidth: 1, reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: false, ...over,
  } as LoadPlanInput);
  return { ...plan, blockedKeys: plan.blockedKeys.filter((m) => !OF_LIVE_LOAD.test(m.key)) };
}

/** Why a plan is refused: the reasons of the action asked for, or else every reason, so that a refusal is never read as an action the code does not ask for. */
export function reasonsOf(blocked: readonly EngineMessage[], about: (list: readonly EngineMessage[]) => EngineMessage[]): EngineMessage[] {
  const own = about(blocked);
  return own.length ? own : [...blocked];
}

/** The clauses a plan cites beyond those the same plan cites without its snow or its earthquake. */
export function refsBeyond(plan: LoadPlan, plain: LoadPlan): LoadPlan['refs'] {
  const key = (r: LoadPlan['refs'][number]) => `${r.regulation}|${r.edition}|${r.clause}`;
  const known = new Set(plain.refs.map(key));
  return plan.refs.filter((r) => !known.has(key(r)));
}
