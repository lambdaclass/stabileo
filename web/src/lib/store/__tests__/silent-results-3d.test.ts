import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { addPlateLoad, createPlate, holdPlateSides } from '../physical-plates';
import { prepareAnalysisModel } from '../prepare-analysis-model';
import { serviceDeflections, serviceSets } from '../service-deflection';
import { readStaad } from '../../interop/staad/read';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';

const FIXED = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
const I = 2e-4, EI = 200e6 * I;

let selfWeight = true;
beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  historyStore.clear(); resultsStore.clear(); modelStore.clear();
  uiStore.analysisMode = 'pro';
  selfWeight = uiStore.includeSelfWeight;
  uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.includeSelfWeight = selfWeight; });

function deflectionFixedAtBothEnds(L: number, load: (id: number) => void, change: (id: number) => void): number {
  modelStore.setAnalysis({ shearDeformation: 'none' });
  const material = modelStore.addMaterial({ name: 'S', e: 200_000, nu: 0.3, rho: 0, fy: 250 });
  const section = modelStore.addSection({ name: 'S', a: 0.01, iy: I, iz: 1e-4, j: 1e-4 } as never);
  const ends = [modelStore.addNode(0, 0, 0), modelStore.addNode(L, 0, 0)] as const;
  for (const n of ends) modelStore.addSupport(n, 'custom3d', undefined, { dofRestraints: FIXED });
  const id = modelStore.addElement(ends[0], ends[1], 'frame');
  modelStore.updateElementMaterial(id, material);
  modelStore.updateElementSection(id, section);
  change(id);
  load(id);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  return serviceDeflections([id], serviceSets().sets).get(id)!.max;
}

it.fails('#3148 a 6 m beam fixed at both ends with its inertia at 0.35 deflects q·L⁴/(384·E·0.35 I)', () => {
  const d = deflectionFixedAtBothEnds(6,
    (id) => modelStore.addDistributedLoad3D(id, 0, 0, -12, -12, undefined, undefined, 1),
    (id) => modelStore.updateElement(id, { stiffness: { iy: 0.35, iz: 0.35 } } as never));
  expect(d / ((12 * 6 ** 4) / (384 * EI * 0.35))).toBeCloseTo(1, 3);
});

it.fails('#3149 a 5 m beam fixed at both ends, 0.50 m longer at each, deflects P·Lc³/(192·E·I) under a load at its middle', () => {
  const d = deflectionFixedAtBothEnds(5,
    (id) => modelStore.addPointLoadOnElement3D(id, 3, 0, -60, 1),
    (id) => modelStore.setElementOffset(id, { frame: 'global', i: { x: -0.5, y: 0, z: 0 }, j: { x: 0.5, y: 0, z: 0 } }));
  expect(d / ((60 * 6 ** 3) / (192 * EI))).toBeCloseTo(1, 2);
});

it.fails('#3150 a beam free to turn about the vertical through its start is refused under a vertical load', () => {
  const start = modelStore.addNode(0, 0, 0), end = modelStore.addNode(5, 0, 0), beam = modelStore.addElement(start, end);
  modelStore.addSupport(start, 'custom3d', undefined, { dofRestraints: { ...FIXED, ry: false, rz: false } });
  modelStore.addSupport(end, 'custom3d', undefined, { dofRestraints: { tx: false, ty: false, tz: true, rx: false, ry: false, rz: false } });
  modelStore.toggleRelease(beam, 'i', 'my');
  modelStore.addDistributedLoad3D(beam, 0, 0, -10, -10);
  expect(modelStore.solve3D(false, false, false)).toMatch(/mechanism/);
});

it.fails('#3151 a pair 2L4x4x1/2 at 3/8 in read from STAAD has the 1.83 in radius of the AISC Manual between its angles', () => {
  const { model } = readStaad(`STAAD SPACE
UNIT INCHES KIP
JOINT COORDINATES
1 0 0 0; 2 200 0 0
MEMBER INCIDENCES
1 1 2
MEMBER PROPERTY AMERICAN
1 TABLE LD L40408 SP 0.375
SUPPORTS
1 FIXED
FINISH
`);
  const pair = model.sections[0]!;
  expect(Math.sqrt(pair.iz / pair.a) / 0.0254).toBeCloseTo(1.83, 2);
});

it.fails('#3152 a 6 × 4 m slab drawn at z = 0 bends under 5 kN/m² after going to Basic 3D and back', () => {
  const outline = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const { id } = createPlate({ outline, materialId: [...modelStore.materials.keys()][0]!, thickness: 0.2 }) as { id: number };
  addPlateLoad(id, 1, 5);
  uiStore.analysisMode = '3d';
  uiStore.analysisMode = 'pro';
  holdPlateSides(id, outline.map((n, k) => [n, outline[(k + 1) % 4]!] as const), 'fixed3d');
  expect(prepareAnalysisModel().plates.ok).toBe(true);
  const { displacements } = modelStore.solve3D(false, false, true) as AnalysisResults3D;
  expect(Math.max(...displacements.map((d) => Math.abs(d.uz)))).toBeGreaterThan(1e-5);
});
