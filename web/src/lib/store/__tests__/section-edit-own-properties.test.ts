/**
 * Editing a section into a pair of profiles keeps the pair's own area and inertias, whatever the
 * section was before. References: the parts' catalogue area and inertias, placed by the gap.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../index';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { toSectionFields } from '../../section/section-choice';
import { pairOf } from '../../steel-sheets/built-up';
import { writeProfile } from '../steel-optimise.svelte';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); modelStore.clear(); uiStore.analysisMode = 'pro'; });

const single = (name: string) => { const p = profileByName(name)!; return { name: p.name, profileFamily: p.family, ...profileToSectionFull(p) }; };
const pair = (name: string, gapMm: number) => toSectionFields({ kind: 'standard', spec: { profileName: name, arrangement: 'doubleBack', gapMm, rotationDeg: 0 } }, 0)!;
const BEFORE = {
  'the same pair at another gap': () => pair('L 102x102x12.7', 8),
  'another pair': () => pair('L 76x76x9.5', 10),
  'an AISC angle': () => single('AISC L4x4x1/2'),
  'an AISC channel': () => single('AISC C8x11.5'),
  'an area and inertias alone': () => ({ name: 'x', a: 0.01, iy: 1e-5, iz: 1e-5 }),
  'an IPE': () => single('IPE 300'),
};

describe.each(Object.entries(BEFORE))('a section that was %s, edited into 2L 102x102x12.7 at 10 mm', (_was, before) => {
  it('has the area of two angles and their inertias', () => {
    const id = modelStore.addSection(before() as never);
    modelStore.updateSection(id, pair('L 102x102x12.7', 10) as never);
    const s = modelStore.sections.get(id)!, one = single('L 102x102x12.7');
    expect(s.a / (2 * one.a)).toBeCloseTo(1, 1);
    expect(s.iy! / (2 * one.iy!)).toBeCloseTo(1, 1);
    expect(s.a).toBeLessThan(0.3 * s.b! * s.h!);
    expect(s.composition).toMatchObject({ arrangement: 'doubleBack', gapMm: 10 });
  });
});

it('a tie whose gap is changed keeps its stiffness: N·L/(E·A) before and after', () => {
  const N = 100, L = 4;
  const sid = modelStore.addSection(pair('L 102x102x12.7', 10) as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(L, 0, 0), e = modelStore.addElement(a, b, 'truss');
  modelStore.updateElementSection(e, sid);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'guidedX' as never);
  modelStore.addNodalLoad3D(b, N, 0, 0, 0, 0, 0);
  const E = modelStore.materials.get(modelStore.elements.get(e)!.materialId)!.e * 1000, area = 2 * single('L 102x102x12.7').a;
  const stretch = () => (modelStore.solve3D(false, false, false) as AnalysisResults3D).displacements.find((d) => d.nodeId === b)!.ux;
  expect(stretch() / ((N * L) / (E * area))).toBeCloseTo(1, 1);
  const before = stretch();
  modelStore.updateSection(sid, pair('L 102x102x12.7', 8) as never);
  expect(stretch() / before).toBeCloseTo(1, 9);
});

it('a pair written by the steel sheets over another keeps the area of its own angles', () => {
  const sid = modelStore.addSection(pair('L 76x76x9.5', 10) as never);
  const e = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 0), 'truss');
  modelStore.updateElementSection(e, sid);
  const heavier = pairOf('L 102x102x12.7', 10)!;
  writeProfile(sid, [e], heavier, true);
  expect(modelStore.sections.get(modelStore.elements.get(e)!.sectionId)!.a).toBeCloseTo(heavier.a * 1e-4, 9);
});

it('typing b or h on a section without a shape still reads it as a rectangle', () => {
  const id = modelStore.addSection({ name: 'x', a: 0.01, iy: 1e-5, iz: 1e-5, b: 0.2, h: 0.3 } as never);
  modelStore.updateSection(id, { h: 0.5 });
  const s = modelStore.sections.get(id)!;
  expect(s.a).toBeCloseTo(0.1, 12);
  expect(s.iy).toBeCloseTo((0.2 * 0.5 ** 3) / 12, 12);
});
