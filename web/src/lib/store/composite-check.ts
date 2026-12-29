/** Composite members by the project's steel code: NBR 8800 Annexes L and M where the project binds it, AISC 360 Chapter I otherwise. */
import { compositeCheckRows, type CompositeSpec, type SteelShape } from '../engine/design/materials/composite';
import { NBR8800_COMPOSITE, nbrCompositeRows, type NbrCompositeDemand, type NbrCompositeGeometry } from '../engine/codes/brazil/nbr8800/composite';
import { usesNbrStability } from './steel-demand-basis';
import type { CheckRow } from '../design-contract';

export interface CompositeRegulation { code: string; clauses: string[]; limitKey: string }

const AISC: CompositeRegulation = { code: 'aisc-360', clauses: ['I2', 'I3', 'I4', 'I5'], limitKey: 'mat.scope.composite.limit' };
const NBR: CompositeRegulation = { code: NBR8800_COMPOSITE.code, clauses: ['L', 'M'], limitKey: 'mat.scope.compositeNbr.limit' };

export const compositeRegulation = (): CompositeRegulation => (usesNbrStability() ? NBR : AISC);

export function compositeMemberRows(r: CompositeRegulation, shape: SteelShape, spec: CompositeSpec, geo: NbrCompositeGeometry, forces: readonly NbrCompositeDemand[]): CheckRow[] {
  return r === NBR ? nbrCompositeRows(shape, spec, geo, forces)
    : compositeCheckRows(shape, spec, geo, forces.map((f) => ({ ...f, v: Math.max(Math.abs(f.vStrong), Math.abs(f.vWeak)) })));
}
