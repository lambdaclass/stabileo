/**
 * A footbridge's loads as the load generator writes them: the deck's dead load and the pedestrian
 * load on the floor beams, each beam carrying the deck halfway to its neighbours, combined by the
 * basis code. Built as a `LoadPlan`, so it is applied, marked and combined as the generator's own.
 * Pure: no store.
 */
import { fromProject } from '../codes/regulation';
import { msg } from '../codes/message';
import type { CombinationInputs } from '../codes/cirsoc101/combinations';
import { withOrigin } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import type { LoadPlan, PlannedCase, PlannedDistributed, LoadPlanInput } from '../engine/loads/load-plan';

export interface FootbridgeLoadInput {
  nodes: ReadonlyMap<number, { x: number }>;
  /** The floor beams, end to end across the deck. */
  beams: ReadonlyArray<{ id: number; nodeI: number }>;
  /** Superimposed deck dead load and pedestrian load, kN/m². */
  dead: number;
  live: number;
  basis: CombinationCode;
  /** What the project's codes read, the basis code's combination table among them. */
  codeInputs?: Readonly<Record<string, unknown>>;
}

export function footbridgeLoadPlan(input: FootbridgeLoadInput): LoadPlan {
  const xs = [...new Set(input.beams.map((e) => +input.nodes.get(e.nodeI)!.x.toFixed(4)))].sort((a, b) => a - b);
  const share = (x: number) => {
    const k = xs.indexOf(+x.toFixed(4));
    return ((k > 0 ? x - xs[k - 1]! : 0) + (k < xs.length - 1 ? xs[k + 1]! - x : 0)) / 2;
  };
  const cases: PlannedCase[] = [];
  const distributed: PlannedDistributed[] = [];
  const add = (type: 'D' | 'L', nameKey: string, q: number) => {
    const caseIndex = cases.length;
    cases.push({ type, nameKey, existingId: null, own: true, category: input.basis.categoryOf(type) });
    for (const e of input.beams) {
      const w = q * share(input.nodes.get(e.nodeI)!.x);
      if (w > 0) distributed.push({ elementId: e.id, q: -w, qJ: -w, frame: 'global', caseType: type, caseIndex });
    }
  };
  add('D', 'autoLoad.deadCase', input.dead);
  if (input.live > 0) add('L', 'autoLoad.liveCase', input.live);

  const ci: CombinationInputs = {
    present: { L: input.live > 0, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false },
    maxLoKNm2: input.live, hasGarageOrPublicAssembly: true, earthPressurePermanent: true,
  };
  const strength = input.basis.strength(ci, { codeInputs: input.codeInputs ?? {}, model: { loadCases: [] } } as unknown as LoadPlanInput);
  const combinations = strength.combinations.map((c) => withOrigin(c, input.basis));
  return {
    outcome: 'READY',
    cases, distributed, nodal: [], surface: [], thermal: [], combinations,
    factors: {
      occupancy: fromProject(input.live, 'kN/m²'),
      liveReduced: fromProject(input.live, 'kN/m²'),
      deadTotal: fromProject(input.dead, 'kN/m²'),
    },
    levels: [],
    generatedBy: input.basis.adapterId,
    assumptions: [msg('ai.footbridge.noLateral')], unsupportedKeys: [], refs: strength.refs,
    derivation: [...strength.notes, msg('loadPlan.derivation.combinationCount', { count: combinations.length })],
    blockedKeys: [],
  };
}
