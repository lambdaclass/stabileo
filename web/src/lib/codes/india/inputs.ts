import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const IN_ADAPTER = { basis: 'is456-basis', loads: 'is875-loads' } as const;

export type FactorTable = 'is456' | 'is800';
export const TABLES: readonly FactorTable[] = ['is456', 'is800'];
export interface IsBasisInput { table?: FactorTable }
export const BASIS_DEFAULTS = { table: 'is456' as FactorTable };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}
