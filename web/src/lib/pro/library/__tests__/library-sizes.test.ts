/**
 * What an example is opened with: the profiles the steel sheet sized it to, and the project data its
 * checks ask for. A rule changes only the members it names; a brace sized into a tube gets the weld
 * all round that a tube's end takes; a graded steel without fu gets its grade's; cold-formed members
 * get the sheeting's restraint.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import '../../../store/index';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../../data/steel-profiles';
import { applyLibrarySizes } from '../sizes';
import { declareSteelGrades, declareSteelJoints } from '../../../data/pro-example-fixes';
import { designData } from '../../../store/design-data';

beforeEach(() => { modelStore.clear(); });

const section = (family: 'IPE' | 'L' | 'PKC', name: string) => {
  const p = PROFILE_FAMILIES[family].find((x) => x.name === name)!;
  return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
};

/** A portal of two IPE 300 columns and an IPE 300 beam, a diagonal angle across it. */
function portal() {
  const steel = modelStore.addMaterial({ name: 'Acero F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, gradeId: 'iram-f24' } as never);
  const ipe = section('IPE', 'IPE 300'), angle = section('L', 'L 64x64x6.4');
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 4), c = modelStore.addNode(6, 0, 4), d = modelStore.addNode(6, 0, 0);
  const left = modelStore.addElement(a, b, 'frame'), beam = modelStore.addElement(b, c, 'frame'), right = modelStore.addElement(d, c, 'frame');
  const brace = modelStore.addElement(a, c, 'truss');
  for (const id of [left, beam, right]) modelStore.updateElement(id, { materialId: steel, sectionId: ipe });
  modelStore.updateElement(brace, { materialId: steel, sectionId: angle });
  return { steel, left, beam, right, brace };
}

const sectionOf = (id: number) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name;

describe('library sizes', () => {
  it('a rule changes the members it names and leaves the rest', () => {
    const m = portal();
    applyLibrarySizes('portal', [['IPE 300', 'beam', 'beam', 'IPE 360']]);
    expect(sectionOf(m.beam)).toBe('IPE 360');
    expect([sectionOf(m.left), sectionOf(m.right)]).toEqual(['IPE 300', 'IPE 300']);
  });

  it('a brace sized into a tube is welded all round at both ends', () => {
    const m = portal();
    applyLibrarySizes('portal', [['L 64x64x6.4', 'brace', 'bracing', 'CHS 88.9x4']]);
    expect(sectionOf(m.brace)).toBe('CHS 88.9x4');
    expect(modelStore.elements.get(m.brace)!.tensionConnection).toEqual({ i: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' }, j: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } });
  });
});

describe('project data a library example declares', () => {
  it('a graded steel without fu takes its grade\'s; typical joints and the angles\' end condition are declared', () => {
    const m = portal();
    declareSteelGrades();
    expect((modelStore.materials.get(m.steel) as { fu?: number }).fu).toBe(370);
    declareSteelJoints();
    expect(designData().steelSheets?.connections?.brace).toEqual({ kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' });
    expect(designData().steelSheets?.angles?.endCondition).toBe('e5aLong');
  });

  it('a cold-formed member is held by the sheeting, its joints checked apart', () => {
    const m = portal();
    modelStore.updateElement(m.beam, { sectionId: section('PKC', 'Pentaka C 200x80x30x2') });
    declareSteelGrades();
    declareSteelJoints();
    expect(modelStore.elements.get(m.beam)!.coldFormed).toEqual({ torsionRestrained: true, connectionsChecked: true });
    expect(modelStore.elements.get(m.left)!.coldFormed).toBeUndefined();
  });
});
