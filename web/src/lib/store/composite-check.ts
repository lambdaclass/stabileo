/** Composite members by the project's steel code: NBR 8800 Annexes L and M where the project binds it, AISC 360 Chapter I otherwise. */
import { compositeCheckRows, compositeColumnStrength, type CompositeSpec, type SteelShape } from '../engine/design/materials/composite';
import { columnStrength } from '../engine/codes/brazil/nbr8800/composite-column';
import type { BendingStiffness } from '../engine/steel/member-second-order';
import { NBR8800_COMPOSITE, nbrCompositeRows, type NbrCompositeDemand, type NbrCompositeGeometry } from '../engine/codes/brazil/nbr8800/composite';
import { usesNbrStability } from './steel-demand-basis';
import type { CheckRow } from '../design-contract';

export interface CompositeRegulation { code: string; clauses: string[]; limitKey: string }

const AISC: CompositeRegulation = { code: 'aisc-360', clauses: ['I2', 'I3', 'I4', 'I5'], limitKey: 'mat.scope.composite.limit' };
const NBR: CompositeRegulation = { code: NBR8800_COMPOSITE.code, clauses: ['L', 'M'], limitKey: 'mat.scope.compositeNbr.limit' };

export const compositeRegulation = (): CompositeRegulation => (usesNbrStability() ? NBR : AISC);

/** (EI)eff of a composite column about each axis, kN·m², as its code writes it. */
export function compositeColumnStiffness(r: CompositeRegulation, shape: SteelShape, spec: Exclude<CompositeSpec, { kind: 'beam' }>): BendingStiffness {
  if (r !== NBR) return compositeColumnStrength(shape, spec, { y: 1, z: 1 }).stiffness;
  const { strong, weak } = columnStrength(shape, spec, { strong: 1, weak: 1 }).axes;
  return { strong: strong.Ne / Math.PI ** 2, weak: weak.Ne / Math.PI ** 2 };
}

export function compositeMemberRows(r: CompositeRegulation, shape: SteelShape, spec: CompositeSpec, geo: NbrCompositeGeometry, forces: readonly NbrCompositeDemand[]): CheckRow[] {
  return r === NBR ? nbrCompositeRows(shape, spec, geo, forces)
    : compositeCheckRows(shape, spec, geo, forces.map((f) => ({ ...f, v: Math.max(Math.abs(f.vStrong), Math.abs(f.vWeak)) })));
}
