import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { publishCombinations3D } from '../../store/active-results';
import { recognizePhysicalElements } from '../../store/physical';
import { regulationsForCountry } from '../../codes/country-defaults';
import { loadFamilyOfRegulations } from '../../codes/families/stacks';
import { REGULATIONS_SCHEMA_VERSION, bindRole, unsetBinding, validateStack, type ProjectRegulations, type RegulationRole } from '../../codes/roles';
import { steelSheetCode } from '../../store/steel-sheet-code';
import { buildSheetRows, sheetCode } from '../../store/rc-sheets.svelte';
import type { BankCase, Observed } from '../compare';

interface Portal { shape: string; b_mm: number; h_mm: number; web_mm: number; flange_mm: number }
interface SelectionInputs { country: string; portal?: Portal; unset?: RegulationRole[]; bind?: Partial<Record<RegulationRole, string>>; validate?: boolean }

/** What the sheets do with the columns and the beam of a portal of one section. */
function portal(p: Portal): Observed {
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const conc = modelStore.addMaterial({ name: 'C30', e: 30000, nu: 0.2, rho: 25, fy: 30, fc: 30 }), b = p.b_mm / 1000, h = p.h_mm / 1000;
  const sec = modelStore.addSection({ name: p.shape, shape: p.shape, b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.141 * b * h ** 3, ...(p.web_mm && { tw: p.web_mm / 1000, tf: p.flange_mm / 1000, t: p.web_mm / 1000 }) } as never);
  const at = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!)), dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
  const members = [[0, 1], [3, 2], [1, 2]].map(([i, j]) => modelStore.addElement(at[i!]!, at[j!]!, 'frame'));
  for (const e of members) { modelStore.updateElementSection(e, sec); modelStore.updateElementMaterial(e, conc); }
  modelStore.addSupport(at[0]!, 'fixed3d'); modelStore.addSupport(at[3]!, 'fixed3d');
  modelStore.addDistributedLoad3D(members[2]!, 0, 0, -20, -20, undefined, undefined, dead, { frame: 'global' });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('U', [{ caseId: dead, factor: 1.4 }]);
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  const rows = buildSheetRows(), left = (kind: string) => (rows.left ?? []).filter((l) => l.kind === kind).reduce((n, l) => n + l.members, 0);
  const fate = (designed: number, out: number, all: number) => (designed === all && out === 0 ? 'designed' : designed === 0 && out === all ? 'left-out' : `${designed} designed, ${out} left out`);
  return { 'column.sheet': fate(rows.column.length, left('column'), 2), 'beam.sheet': fate(rows.beam.length, left('beam'), 1) };
}

export function runSelection(c: BankCase): Observed | { error: string } {
  const input = c.inputs as unknown as SelectionInputs;
  try {
    modelStore.clear(); historyStore.clear(); resultsStore.clear();
    const roles: ProjectRegulations = { ...regulationsForCountry(input.country) };
    for (const role of input.unset ?? []) roles[role] = unsetBinding(role);
    for (const [role, id] of Object.entries(input.bind ?? {}) as Array<[RegulationRole, string]>) {
      try {
        roles[role] = { ...bindRole(role, id), configComplete: true, state: 'applied', appliedAtRevision: 1 };
      } catch (err) {
        if (!input.validate) throw err;
        return { 'stack.validation': 'refused', 'stack.problems': (err as Error).message };
      }
    }
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never;
    if (input.portal) return portal(input.portal);
    const errors = input.validate ? validateStack(roles).problems.filter((p) => p.severity === 'error') : [];
    return { 'stack.validation': input.validate ? (errors.length ? 'refused' : 'accepted') : null, 'stack.problems': errors.map((p) => p.key).join(', ') || null, 'loads.family': loadFamilyOfRegulations(roles), 'steel.sheet': steelSheetCode(), 'concrete.sheet': sheetCode(), 'steel.role': roles.steel.adapterId ?? null, 'concrete.role': roles.concrete.adapterId ?? null };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
