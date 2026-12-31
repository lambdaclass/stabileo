/**
 * A lone truss's loads as the load generator writes them: the roof's dead load along its slope, the
 * roof live load and the wind suction, on the panel points of the loaded chord, combined by the
 * basis code. Pure: no store.
 */
import { fromProject } from '../codes/regulation';
import { msg } from '../codes/message';
import type { CombinationInputs } from '../codes/cirsoc101/combinations';
import { withOrigin } from '../codes/families';
import type { CombinationCode } from '../codes/families/load-codes';
import type { LoadPlan, PlannedCase, PlannedNodal, LoadPlanInput } from '../engine/loads/load-plan';
import type { RoofPoint } from './capabilities/parametric';

export interface TrussLoadInput {
  points: readonly RoofPoint[];
  /** kN/m²: the dead load along the slope, the live load in plan, the net suction normal to the roof. */
  dead: number;
  live: number;
  suction: number;
  basis: CombinationCode;
  codeInputs?: Readonly<Record<string, unknown>>;
}

export function trussLoadPlan(input: TrussLoadInput): LoadPlan {
  const cases: PlannedCase[] = [];
  const nodal: PlannedNodal[] = [];
  const add = (type: 'D' | 'Lr' | 'W', nameKey: string, force: (p: RoofPoint) => { fx?: number; fz: number }) => {
    const caseIndex = cases.length;
    cases.push({ type, nameKey, existingId: null, own: true, category: input.basis.categoryOf(type) });
    for (const p of input.points) {
      const { fx = 0, fz } = force(p);
      if (fx || fz) nodal.push({ nodeId: p.nodeId, caseType: type, caseIndex, fx, fy: 0, fz });
    }
  };
  add('D', 'autoLoad.deadCase', (p) => ({ fz: -input.dead * p.slopeM2 }));
  if (input.live > 0) add('Lr', 'autoLoad.roofLiveCase', (p) => ({ fz: -input.live * p.planM2 }));
  if (input.suction > 0) add('W', 'autoLoad.windUpliftCase', (p) => ({ fx: -input.suction * p.riseM2, fz: input.suction * p.planM2 }));

  const ci: CombinationInputs = {
    present: { L: false, Lr: input.live > 0, S: false, R: false, W: input.suction > 0, E: false, F: false, H: false },
    maxLoKNm2: 0, hasGarageOrPublicAssembly: false, earthPressurePermanent: true,
  };
  const strength = input.basis.strength(ci, { codeInputs: input.codeInputs ?? {}, model: { loadCases: [] } } as unknown as LoadPlanInput);
  const combinations = strength.combinations.map((c) => withOrigin(c, input.basis));
  return {
    outcome: 'READY',
    cases, distributed: [], nodal, surface: [], thermal: [], combinations,
    factors: { occupancy: fromProject(input.live, 'kN/m²'), liveReduced: fromProject(input.live, 'kN/m²'), deadTotal: fromProject(input.dead, 'kN/m²') },
    levels: [],
    generatedBy: input.basis.adapterId,
    assumptions: input.suction > 0 ? [msg('ai.truss.suctionGiven')] : [], unsupportedKeys: [], refs: strength.refs,
    derivation: [...strength.notes, msg('loadPlan.derivation.combinationCount', { count: combinations.length })],
    blockedKeys: [],
  };
}
