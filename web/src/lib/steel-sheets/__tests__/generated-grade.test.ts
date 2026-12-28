import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../store';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { applyGeneratedModel } from '../../store/generator-apply';
import { solveForDesign } from '../../store/design-resize';
import { initSolver } from '../../engine/wasm-solver';
import { DEFAULT_SHED_PARAMS, generateShed } from '../../engine/generators/shed';
import { defaultProfileSpec, emitModel } from '../../engine/generators/emit';
import { gradeMaterial } from '../../engine/generators/grade-material';
import { structuralGradeSource } from '../../grades/catalogue';
import { gradeById } from '../../data/structural-grades';
import { PROFILE_FAMILIES } from '../../data/steel-profiles';
import { assignMemberProfile } from '../../material/assign-member-profile';
import { checkerFor } from '../checkers';

const grade = structuralGradeSource.byId('astm-a36')!;
const profiles = {
  chord: defaultProfileSpec('IPE 100'), post: defaultProfileSpec('L 50x50x5'), diagonal: defaultProfileSpec('L 50x50x5'),
  rafter: defaultProfileSpec('IPE 200'), column: defaultProfileSpec('HEB 160'), beam: defaultProfileSpec('IPE 200'),
  purlin: defaultProfileSpec('UPN 100'), bracing: defaultProfileSpec('L 50x50x5'),
};

function shed(material = gradeMaterial(grade)): { columns: number[]; materialId: number } {
  applyGeneratedModel(emitModel(generateShed({ ...DEFAULT_SHED_PARAMS, columnKind: 'solid' }), { name: 'Shed', profiles, material }), { source: 'generator-shed', atIso: '2026-12-26T00:00:00.000Z', params: {} });
  modelStore.setAnalysis({ perCombination: 'pdelta' });
  const section = [...modelStore.sections.values()].find((s) => s.name === 'HEB 160')!;
  const columns = [...modelStore.elements.values()].filter((e) => e.sectionId === section.id);
  for (const c of columns) modelStore.addDistributedLoad3D(c.id, 0, 0, -2, -2, undefined, undefined, 1);
  expect(solveForDesign()).toBe(true);
  return { columns: columns.map((c) => c.id), materialId: columns[0]!.materialId };
}

describe('a generated structure of a catalogued steel', () => {
  beforeAll(async () => { await initSolver(); uiStore.analysisMode = 'pro'; });
  beforeEach(() => modelStore.clear());
  afterAll(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

  it('carries the grade’s yield and rupture strengths, so its members are checked', { timeout: 60_000 }, () => {
    const { columns, materialId } = shed();
    const catalogued = gradeById('astm-a36')!;
    expect(modelStore.materials.get(materialId)).toMatchObject({ fy: catalogued.fy, fu: catalogued.fu, gradeId: 'astm-a36' });
    for (const [, member] of checkerFor('aisc360-22').check(columns)) {
      expect(member.reasonKeys).not.toContain('steelSheet.reason.noCheck');
      expect(member.ratio).toBeGreaterThan(0);
    }
  });

  it('says that the rupture strength is what is missing when the material has none', { timeout: 60_000 }, () => {
    const { columns } = shed({ ...gradeMaterial(grade), fu: undefined });
    for (const [, member] of checkerFor('aisc360-22').check(columns)) {
      expect(member.reasonKeys).toEqual(['steelSheet.reason.noCheck', 'steel.inputGap.ultimateStrength']);
      expect(member.ratio).toBeNull();
    }
  });

  it('checks a member whose steel came with its catalogue profile', { timeout: 60_000 }, () => {
    const id = shed().columns[0]!;
    modelStore.updateElementMaterial(id, modelStore.addMaterial({ name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250, userDefined: false }));
    assignMemberProfile(id, PROFILE_FAMILIES.IPN.find((p) => p.name === 'IPN 300')!);
    const material = modelStore.materials.get(modelStore.elements.get(id)!.materialId)!;
    expect(material.fu).toBe(gradeById(material.gradeId!)!.fu);
    expect(solveForDesign()).toBe(true);
    const member = new Map(checkerFor('aisc360-22').check([id])).get(id)!;
    expect(member.reasonKeys).not.toContain('steelSheet.reason.noCheck');
    expect(member.ratio).toBeGreaterThan(0);
  });
});
