import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { regulationsStore } from '../../store/regulations.svelte';
import { materialCheckState, runMaterialChecks } from '../../store/material-check.svelte';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { verdictOf, type BankCase, type Observed } from '../compare';

export interface CompositeInputs {
  profile: string; length_m: number; fy_MPa: number; fu_MPa: number; E_MPa: number; nu: number;
  composite: { fck_MPa: number; width_mm: number; slab_mm: number; form_mm?: number; studs: { diameter_mm: number; height_mm: number; fu_MPa: number; to_the_support: number } };
}

/** A simply supported composite beam through the materials check, as the Specifications card stores it. */
export function runComposite(code: string, c: BankCase): Observed | { error: string } {
  const input = c.inputs as unknown as CompositeInputs, k = input.composite;
  const p = profileByName(input.profile);
  if (!p) return { error: `the catalogue has no profile named ${input.profile}` };
  const before = regulationsStore.roles.steel.adapterId;
  const bind = (id: string | null) => { if (id) { regulationsStore.requestChange('steel', id); regulationsStore.applyPending('designRegulation'); } };
  bind(code);
  try {
    const mat = modelStore.addMaterial({ name: `S${input.fy_MPa}`, e: input.E_MPa, nu: input.nu, rho: 0, fy: input.fy_MPa, fu: input.fu_MPa } as never);
    const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never);
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(input.length_m, 0, 3), e = modelStore.addElement(a, b, 'frame');
    modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.setElementDesign(e, { composite: {
      kind: 'beam', fc: k.fck_MPa, bEff: k.width_mm / 1e3, tc: k.slab_mm / 1e3, construction: 'shored', ...(k.form_mm ? { precast: { h: k.form_mm / 1e3 } } : {}),
      studs: { d: k.studs.diameter_mm / 1e3, ...(k.form_mm ? { h: k.studs.height_mm / 1e3 } : {}), fu: k.studs.fu_MPa, count: k.studs.to_the_support },
    } } as never);
    modelStore.addDistributedLoad3D(e, 0, 0, -c.load.qz_kN_m!, -c.load.qz_kN_m!, undefined, undefined, 1);
    modelStore.model.combinations = [];
    modelStore.addCombination('U1', [{ caseId: 1, factor: 1 }]);
    const run = modelStore.solveCombinations3D(false, false, true);
    if (!run || typeof run === 'string') return { error: `the solve answered ${String(run)}` };
    resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
    runMaterialChecks();
    const rows = materialCheckState.results.get(e)?.rows;
    if (!rows) return { error: 'the materials check returned no member' };
    const o: Observed = {};
    for (const [key, name] of [['beamPositive', 'flexure'], ['degree', 'degree'], ['precastFlange', 'flange'], ['precastStud', 'stud-top']] as const) {
      const r = rows.find((x) => x.titleKey === `check.composite.${key}`);
      if (!r) continue;
      o[`composite.${name}.capacity`] = typeof r.capacity === 'number' ? r.capacity : null;
      o[`composite.${name}.demand`] = typeof r.demand === 'number' ? Math.abs(r.demand) : null;
      o[`composite.${name}.verdict`] = verdictOf('checkRow', r.status);
    }
    const shape = rows.find((x) => x.titleKey === 'check.composite.beamShape');
    if (shape) o['composite.flexure.verdict'] = verdictOf('checkRow', shape.status);
    return o;
  } finally { bind(before ?? null); }
}
