import { beforeAll, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { toSectionFields } from '../../section/section-choice';
import { pairOf } from '../../steel-sheets/built-up';
import { writeProfile } from '../steel-optimise.svelte';

beforeAll(async () => { await initSolver(); });

it.fails('#3144 a 3 m strut of two angles, changed for the pair the steel sheets propose, shortens N·L/(E·A)', () => {
  historyStore.clear();
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  const N = 700, L = 3, areaOfTwoL5x5x716 = 2 * 27.23e-4;
  const section = modelStore.addSection(toSectionFields({ kind: 'standard', spec: { profileName: 'L 76x76x9.5', arrangement: 'doubleBack', gapMm: 10, rotationDeg: 0 } }, 0) as never);
  const foot = modelStore.addNode(0, 0, 0), top = modelStore.addNode(L, 0, 0), strut = modelStore.addElement(foot, top, 'truss');
  modelStore.updateElementSection(strut, section);
  modelStore.addSupport(foot, 'fixed3d');
  modelStore.addSupport(top, 'guidedX' as never);
  modelStore.addNodalLoad3D(top, -N, 0, 0, 0, 0, 0);
  writeProfile(section, [strut], pairOf('L 127x127x11.1', 10)!, true);

  const e = modelStore.materials.get(modelStore.elements.get(strut)!.materialId)!.e * 1000;
  const { displacements } = modelStore.solve3D(false, false, false) as AnalysisResults3D;
  expect(-displacements.find((d) => d.nodeId === top)!.ux / (N * L / (e * areaOfTwoL5x5x716))).toBeCloseTo(1, 1);
});
