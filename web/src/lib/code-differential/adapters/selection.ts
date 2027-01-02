import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { publishCombinations3D } from '../../store/active-results';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import { recognizePhysicalElements } from '../../store/physical';
import { regulationsForCountry } from '../../codes/country-defaults';
import { loadFamilyOfRegulations } from '../../codes/families/stacks';
import { REGULATIONS_SCHEMA_VERSION, bindRole, unsetBinding, validateStack, type ProjectRegulations, type RegulationRole } from '../../codes/roles';
import { steelSheetCode } from '../../store/steel-sheet-code';
import { buildSheetRows, sheetCode } from '../../store/rc-sheets.svelte';
import type { BankCase, Observed } from '../compare';

interface Portal { shape: string; b_mm: number; h_mm: number; web_mm: number; flange_mm: number }
interface Floor { side_m: number; shell_m: number; slab_mm: number; column_mm: number; opening_m: [number, number, number, number] }
interface Storeys { span_m: number; bay_m: number; height_m: number; shell_m: number; slab_mm: number; beam_mm: [number, number]; column_mm: number }
interface SelectionInputs { country: string; portal?: Portal; floor?: Floor; storeys?: Storeys; unset?: RegulationRole[]; bind?: Partial<Record<RegulationRole, string>>; validate?: boolean }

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

/** Whether the sheets reduce the two-way shear section of a slab's columns, beside an opening in its mesh and at a corner. */
function floor(f: Floor): Observed {
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const conc = modelStore.addMaterial({ name: 'C30', e: 30000, nu: 0.2, rho: 25, fy: 30, fc: 30 }), c = f.column_mm / 1000, n = Math.round(f.side_m / f.shell_m), dead = modelStore.model.loadCases.find((k) => k.type === 'D')!.id;
  const sec = modelStore.addSection({ name: 'C', shape: 'rect', b: c, h: c, a: c * c, iy: c ** 4 / 12, iz: c ** 4 / 12, j: 0.141 * c ** 4 } as never), [x0, y0, x1, y1] = f.opening_m;
  const at = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => modelStore.addNode(i * f.shell_m, j * f.shell_m, 3)));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i + 0.5) * f.shell_m, y = (j + 0.5) * f.shell_m;
    if (x > x0 && x < x1 && y > y0 && y < y1) continue;
    modelStore.addSurfaceLoad3D(modelStore.addQuad([at[i]![j]!, at[i + 1]![j]!, at[i + 1]![j + 1]!, at[i]![j + 1]!], conc, f.slab_mm / 1000), 6, dead);
  }
  for (const i of [0, n / 2, n]) for (const j of [0, n / 2, n]) {
    const foot = modelStore.addNode(i * f.shell_m, j * f.shell_m, 0), e = modelStore.addElement(foot, at[i]![j]!, 'frame');
    modelStore.addSupport(foot, 'fixed3d'); modelStore.updateElementSection(e, sec); modelStore.updateElementMaterial(e, conc);
  }
  for (const k of [...modelStore.combinations]) modelStore.removeCombination(k.id);
  modelStore.addCombination('U', [{ caseId: dead, factor: 1.4 }]);
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  const rows = buildSheetRows().punching, on = (node: number) => { const r = rows.find((k) => k.demand.joint.nodeId === node); return !r ? 'no-check' : r.figure?.opening ? 'reduced' : 'not-reduced'; };
  return { 'beside.punching': on(at[n / 2]![n / 2]!), 'corner.punching': on(at[0]![0]!) };
}

/** Whether the sheets take a beam as having a slab on both its sides, in two storeys with a slab on the upper one only. */
function storeys(f: Storeys): Observed {
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const conc = modelStore.addMaterial({ name: 'C30', e: 30000, nu: 0.2, rho: 25, fy: 30, fc: 30 }), dead = modelStore.model.loadCases.find((k) => k.type === 'D')!.id;
  const rect = (b: number, h: number) => modelStore.addSection({ name: `${b}x${h}`, shape: 'rect', b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.141 * b * h ** 3 } as never);
  const beam = rect(f.beam_mm[0] / 1000, f.beam_mm[1] / 1000), column = rect(f.column_mm / 1000, f.column_mm / 1000), along = Math.round(f.span_m / f.shell_m), across = Math.round(2 * f.bay_m / f.shell_m);
  const member = (i: number, j: number, section: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, conc); return e; };
  const lines = [0, across / 2, across], feet = lines.map((j) => [0, along].map((i) => { const n = modelStore.addNode(i * f.shell_m, j * f.shell_m, 0); modelStore.addSupport(n, 'fixed3d'); return n; }));
  const lower = lines.map((j, k) => { const [a, b] = [0, along].map((i) => modelStore.addNode(i * f.shell_m, j * f.shell_m, f.height_m)); member(feet[k]![0]!, a!, column); member(feet[k]![1]!, b!, column); return { a: a!, b: b!, beam: member(a!, b!, beam) }; });
  const slab = Array.from({ length: along + 1 }, (_, i) => Array.from({ length: across + 1 }, (_, j) => modelStore.addNode(i * f.shell_m, j * f.shell_m, 2 * f.height_m)));
  for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) modelStore.addSurfaceLoad3D(modelStore.addQuad([slab[i]![j]!, slab[i + 1]![j]!, slab[i + 1]![j + 1]!, slab[i]![j + 1]!], conc, f.slab_mm / 1000), 6, dead);
  const upper = lines.map((j, k) => { member(lower[k]!.a, slab[0]![j]!, column); member(lower[k]!.b, slab[along]![j]!, column); return Array.from({ length: along }, (_, i) => member(slab[i]![j]!, slab[i + 1]![j]!, beam)); });
  for (const l of lower) modelStore.addDistributedLoad3D(l.beam, 0, 0, -20, -20, undefined, undefined, dead, { frame: 'global' });
  for (const k of [...modelStore.combinations]) modelStore.removeCombination(k.id);
  modelStore.addCombination('U', [{ caseId: dead, factor: 1.4 }]);
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  const rows = buildSheetRows().beam, of = (id: number) => { const r = rows.find((x) => (x.demand.memberKeys ?? []).includes(`e${id}`)); return !r ? 'no-row' : r.demand.perimeter === false ? 'both-sides' : 'not-both-sides'; };
  return { 'upper-middle.slabs': of(upper[1]![0]!), 'upper-edge.slabs': of(upper[0]![0]!), 'lower-middle.slabs': of(lower[1]!.beam) };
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
    if (input.floor) return floor(input.floor);
    if (input.storeys) return storeys(input.storeys);
    const errors = input.validate ? validateStack(roles).problems.filter((p) => p.severity === 'error') : [];
    return { 'stack.validation': input.validate ? (errors.length ? 'refused' : 'accepted') : null, 'stack.problems': errors.map((p) => p.key).join(', ') || null, 'loads.family': loadFamilyOfRegulations(roles), 'steel.sheet': steelSheetCode(), 'concrete.sheet': sheetCode(), 'steel.role': roles.steel.adapterId ?? null, 'concrete.role': roles.concrete.adapterId ?? null };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
