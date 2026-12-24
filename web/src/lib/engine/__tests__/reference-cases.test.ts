/**
 * Cases solved on the second-order state of the reference cases (`analysis.referenceCases`): a
 * string pulled taut by a pretension carries a load across it by its tension, close to F·L / (4 T)
 * at midspan, where on its own, with a bending stiffness 80 times less than the tension's, it sags
 * F·L³ / (48 EI): two metres. One end is held against twisting, which nothing else resists.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { initSolver } from '../wasm-solver';
import { applyCode } from '../../model/code/apply';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

const L = 10, T = 100, F = 1, EA = 200e6 * 1e-4, EI = 200e6 * 5e-8, N = 10;
/** A beam in tension under a load at midspan, pinned at both ends: F / (2 T) · (L/2 − tanh(kL/2) / k), k = √(T / EI). */
const k = Math.sqrt(T / EI), exact = (F / (2 * T)) * (L / 2 - Math.tanh((k * L) / 2) / k);

function taut(reference: boolean) {
  const lines = [
    'stabileo-model 1', 'name "Cuerda"', 'mode pro', 'axes zUpStrongAxis',
    ...Array.from({ length: N + 1 }, (_, i) => `node ${i + 1} ${(L * i) / N} 0 0`),
    'material 1 name="Acero" e=200000 nu=0.3 rho=0 alpha=0.000012',
    'section 1 name="Cuerda" declared=true a=0.0001 iy=5e-8 iz=5e-8 j=1e-7',
    ...Array.from({ length: N }, (_, i) => `member ${i + 1} frame ${i + 1} ${i + 2} materialId=1 sectionId=1`),
    'case 1 D "Pretensado"', 'case 2 L "Carga"',
    `support 1 1 custom3d dofRestraints={"tx":true,"ty":true,"tz":true,"rx":true,"ry":false,"rz":false} dofFrame="global"`, `support 2 ${N + 1} pinned3d`,
    ...Array.from({ length: N }, (_, i) => `load thermal ${i + 1} elementId=${i + 1} dtUniform=0 dtGradient=0 strain=${-T / EA} caseId=1`),
    `load nodal3d ${N + 1} nodeId=${N / 2 + 1} fx=0 fy=0 fz=${-F} mx=0 my=0 mz=0 caseId=2`,
    'combination 1 "P + L" 1*1 2*1',
    `analysis {"selfWeight":[],"perCombination":"pdelta"${reference ? ',"referenceCases":[1]' : ''}}`,
  ];
  const r = applyCode(lines.join('\n'));
  expect(r.applied, JSON.stringify(r)).toBe(true);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  const mid = (res: { displacements: Array<{ nodeId: number; uz: number }> } | undefined) => res!.displacements.find((d) => d.nodeId === N / 2 + 1)!.uz;
  return { load: mid(solved.perCase.get(2)), pretension: mid(solved.perCase.get(1)), combination: mid(solved.perCombo.get(1)), secondOrder: solved.perCase.get(2)?.secondOrder };
}

describe('cases on the reference state', () => {
  it('a load across a taut string deflects it as a beam in tension, the increment from the pretension', () => {
    const r = taut(true);
    expect(Math.abs(-r.load - exact) / exact).toBeLessThan(0.02);
    expect(r.secondOrder?.stable).toBe(true);
    expect(Math.abs(r.pretension)).toBeLessThan(1e-9);
    expect(Math.abs(r.combination - r.load)).toBeLessThan(1e-6);
  });

  it('without them the load case is solved linearly, on bending alone', () => {
    const r = taut(false);
    expect(-r.load).toBeGreaterThan(50 * (F * L) / (4 * T));
    expect(r.secondOrder).toBeUndefined();
  });

  it('removing a reference case removes it from the analysis', () => {
    taut(true);
    modelStore.removeLoadCase(1);
    expect(modelStore.analysis?.referenceCases).toBeUndefined();
  });
});
