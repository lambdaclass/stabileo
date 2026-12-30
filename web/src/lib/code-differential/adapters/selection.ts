import { historyStore, modelStore, resultsStore } from '../../store/index';
import { regulationsForCountry } from '../../codes/country-defaults';
import { loadFamilyOfRegulations } from '../../codes/families/stacks';
import { REGULATIONS_SCHEMA_VERSION, bindRole, unsetBinding, type ProjectRegulations, type RegulationRole } from '../../codes/roles';
import { steelSheetCode } from '../../store/steel-sheet-code';
import { sheetCode } from '../../store/rc-sheets.svelte';
import type { BankCase, Observed } from '../compare';

interface SelectionInputs { country: string; unset?: RegulationRole[]; bind?: Partial<Record<RegulationRole, string>> }

export function runSelection(c: BankCase): Observed | { error: string } {
  const input = c.inputs as unknown as SelectionInputs;
  try {
    modelStore.clear(); historyStore.clear(); resultsStore.clear();
    const roles: ProjectRegulations = { ...regulationsForCountry(input.country) };
    for (const role of input.unset ?? []) roles[role] = unsetBinding(role);
    for (const [role, id] of Object.entries(input.bind ?? {}) as Array<[RegulationRole, string]>) roles[role] = { ...bindRole(role, id), configComplete: true, state: 'applied', appliedAtRevision: 0 };
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never;
    return { 'loads.family': loadFamilyOfRegulations(roles), 'steel.sheet': steelSheetCode(), 'concrete.sheet': sheetCode(), 'steel.role': roles.steel.adapterId ?? null, 'concrete.role': roles.concrete.adapterId ?? null };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
