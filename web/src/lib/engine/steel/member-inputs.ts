/**
 * The steel members of a group as the optimiser reads them, from data alone: the part of the model
 * they and their chains are, the results of those members in each combination, their lengths and
 * end connections. The demands are built here by their own producers (`computeStationDemands`,
 * `completeResultDemands`), so a pool worker that is handed this builds them as the main thread
 * does, complete, and nothing that cannot be cloned crosses.
 */
import { computeStationDemands, steelDemandOf, steelMemberLengths, steelSegmentDiagram } from '../verification-service';
import { completeResultDemands } from '../result-demand-gate';
import { isDesignedMember, maskAxialDemand } from '../design/behaviour-demands';
import type { AnalysisResults3D } from '../types-3d';
import type { LoadCombination } from '../../store/model.svelte';
import type { MemberEnd } from './tension-connection';
import type { OptimiseMember } from './profile-optimise';
import type { steelLengths } from './flange-bracing';
import { withTypicalAngle } from './typical-ends';

type Lengths = ReturnType<typeof steelLengths> extends Map<number, infer L> ? L : never;
type Item = { id: number } & Record<string, unknown>;

export interface MemberInputs {
  ids: number[];
  /** The members, the chains their Cb reads, and everything they stand on. */
  model: {
    elements: Map<number, Item & { nodeI: number; nodeJ: number; sectionId: number; materialId: number; behaviour?: string }>;
    nodes: Map<number, Item & { x: number; y: number; z?: number }>;
    sections: Map<number, Item>;
    materials: Map<number, Item>;
    supports: Map<number, Item>;
    /** The steel sheets' typical angle data, which the check reads on an angle without its own. */
    designData?: { steelSheets?: { angles?: unknown } };
  };
  perCombo: Map<number, AnalysisResults3D>;
  combinations: LoadCombination[];
  /** The results the envelope demand is read from. */
  results: AnalysisResults3D;
  lengths: Map<number, Lengths>;
  ends: Map<number, MemberEnd[]>;
  /** The share of the stiffness those results were solved with (`SteelMemberDemand.stiffness`). */
  stiffness?: number;
}

/** A result cut to these elements: what the demand producers read of it. */
export function resultsFor(r: AnalysisResults3D, elements: ReadonlySet<number>): AnalysisResults3D {
  return { elementForces: r.elementForces.filter((f) => elements.has(f.elementId)), displacements: r.displacements, reactions: [] } as unknown as AnalysisResults3D;
}

export function membersFrom(inp: MemberInputs): { members: OptimiseMember[]; materialOf: Map<number, { fy?: number; e?: number; fu?: number }> } {
  const { model, ids } = inp;
  const { demands, stations } = computeStationDemands(inp.perCombo, inp.combinations, model as never);
  const scopedIds = ids.filter((id) => isDesignedMember(model.elements.get(id) as never, model.sections as never));
  completeResultDemands(inp.results, scopedIds, demands, undefined, scopedIds);
  const forces = new Map(inp.results.elementForces.map((f) => [f.elementId, f]));
  const members: OptimiseMember[] = [];
  const materialOf = new Map<number, { fy?: number; e?: number; fu?: number }>();
  for (const id of ids) {
    const ef = forces.get(id);
    const e = model.elements.get(id);
    if (!ef || !e || !isDesignedMember(e as never, model.sections as never)) continue;
    const len = inp.lengths.get(id);
    members.push({
      elementId: id,
      // As the check reads it: a tension-only brace is not sized for buckling.
      demand: { ...maskAxialDemand(steelDemandOf(ef, demands.get(id), stations.get(id)), e.behaviour as never), ...(inp.stiffness !== undefined ? { stiffness: inp.stiffness } : {}) },
      // The same lengths, bracing, end connections and angle data the check reads; the end
      // connections are resolved per candidate section (D.3).
      lengths: steelMemberLengths(withTypicalAngle(e as never, model as never, len?.L ?? ef.length), len ? { L: len.L, Lb: len.Lb, freeEnd: len.freeEnd, flanges: len.flanges } : { L: ef.length, Lb: ef.length },
        inp.ends.get(id) ?? []),
      // Cb reads the whole unbraced segment, which on a chained member spans sibling elements.
      segment: steelSegmentDiagram(id, len, stations, model as never),
    });
    const m = model.materials.get(e.materialId) as { fy?: number; e?: number; fu?: number } | undefined;
    if (m) materialOf.set(id, m);
  }
  return { members, materialOf };
}
