/**
 * Design follows a member's behaviour, in one place.
 *
 * An inactive member is out of the analysis and is not designed. A tension-only member or a
 * cable never faces a compression check, and a compression-only member never faces a tension
 * one, whatever a superposed combination sums to (that sum is reported as a sign violation where
 * the result is). The rule used to live inside the CIRSOC steel check alone, so the optimiser
 * sized tension-only braces for buckling and the other codes failed them.
 *
 * Every design path reads demands through here: the steel check, the optimiser, the other codes
 * and the concrete design. Result tables and exports do not: they report what the analysis gave.
 *
 * Pure.
 */
import type { ConcurrentDemand } from '../concurrent-demand';
import type { ElementDesignDemands } from '../station-design-forces';
import type { Section } from '../../store/model.svelte';
import { isVariableMember } from '../../section/variable';

type Behaviour = string | undefined;

export const isDesigned = (behaviour: Behaviour): boolean => behaviour !== 'inactive';

/**
 * Whether design checks this member: not inactive, and not of variable section. A member whose
 * section changes along it is analysed (`engine/variable-members.ts`), but its strength and
 * stability checks need the methods for non-prismatic members, which the design code here does
 * not have; it is reported as not checked rather than checked as if prismatic.
 *
 * "Of variable section" as the solve has it (`isVariableMember`): a member whose section at J the
 * solve does not use (a truss, two sections that do not blend) was analysed prismatic, with end
 * I's section, and is designed so; the model's findings name it.
 *
 * A slab's rib is not a member to design either: its slab's system designs it as the T it is.
 */
export const isDesignedMember = (
  e: { type?: string; behaviour?: string; sectionId: number; variableSection?: { sectionJ: number }; slabRib?: number } | undefined,
  sections: ReadonlyMap<number, Section>,
): boolean => !!e && isDesigned(e.behaviour) && e.slabRib === undefined && !isVariableMember(sections, e);

const noCompression = (b: Behaviour) => b === 'tensionOnly' || b === 'cable';
const noTension = (b: Behaviour) => b === 'compressionOnly';
const axialForBehaviour = (n: number, b: Behaviour) => noCompression(b) ? Math.max(0, n) : noTension(b) ? Math.min(0, n) : n;

/** A member's axial demand as its behaviour allows. In place, returned. */
export function maskAxialDemand<T extends { Nc: number; Nt: number; concurrent?: readonly ConcurrentDemand[]; tuples?: Array<{ N: number }> }>(demand: T, behaviour: Behaviour): T {
  if (!noCompression(behaviour) && !noTension(behaviour)) return demand;
  const axial = (n: number) => axialForBehaviour(n, behaviour);
  if (demand.concurrent) demand.concurrent = demand.concurrent.map(d => d.withAxial(axial(d.forces.n)));
  if (demand.tuples) demand.tuples = demand.tuples.map(d => ({ ...d, N: 0 - axial(0 - d.N) }));
  if (noCompression(behaviour)) demand.Nc = 0;
  if (noTension(behaviour)) demand.Nt = 0;
  return demand;
}

/** The governing demands of one member without the axial category its behaviour excludes. */
export function maskDemands(d: ElementDesignDemands, behaviour: Behaviour): ElementDesignDemands {
  if (!noCompression(behaviour) && !noTension(behaviour)) return d;
  const drop = noCompression(behaviour) ? 'N_compression' : 'N_tension';
  const { leastCompression, ...rest } = d;
  const slack = d.demands.some((x) => x.category === 'N_tension') ? 0 : undefined;
  const least = drop === 'N_tension' ? leastCompression ?? slack : undefined;
  const concurrent = d.concurrent?.map(x => x.withAxial(axialForBehaviour(x.forces.n, behaviour)));
  return { ...rest, ...(concurrent ? { concurrent } : {}), demands: d.demands.filter((x) => x.category !== drop).map(x => ({ ...x, forces: { ...x.forces, n: axialForBehaviour(x.forces.n, behaviour) } })), ...(least !== undefined ? { leastCompression: least } : {}) };
}

/** Every member's demands as design reads them: inactive members out, the rest masked. */
export function designDemands(
  demands: ReadonlyMap<number, ElementDesignDemands>,
  behaviourOf: (elementId: number) => Behaviour,
): Map<number, ElementDesignDemands> {
  const out = new Map<number, ElementDesignDemands>();
  for (const [id, d] of demands) {
    const b = behaviourOf(id);
    if (isDesigned(b)) out.set(id, maskDemands(d, b));
  }
  return out;
}
