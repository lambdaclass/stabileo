import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../wasm-solver';
import { modelStore, resultsStore, uiStore } from '../../store';
import { computeElementStress } from '../../store/results.svelte';
import { planarMemberMap } from '../../viewport/member-map';
import type { AnalysisResults } from '../types';

beforeAll(async () => { await initSolver(); await new Promise((r) => setTimeout(r, 0)); });
afterEach(() => { resultsStore.clear(); modelStore.clear(); });

const TEE = { name: 'T', shape: 'T', a: 0.0114, iy: 1e-4, iz: 2e-5, b: 0.2, h: 0.3, tw: 0.02, tf: 0.03, j: 2e-6 };
const A = 114e-4, c = (60 * 1.5 + 54 * 16.5) / 114 / 100;
const I = (0.2 * 0.03 ** 3) / 12 + 60e-4 * (c - 0.015) ** 2 + (0.02 * 0.27 ** 3) / 12 + 54e-4 * (0.165 - c) ** 2;
const top = (10 * c) / I / 1000, bottom = (10 * (0.3 - c)) / I / 1000, axial = 100 / A / 1000;

describe('a plane tee cantilever, 2 m, solved and published: the face the load stretches', () => {
  const cases = [false, true].flatMap((backwards) => [100, -100].flatMap((fx) => [-5, 5].map((fz) => ({ backwards, fx, fz }))));

  it.each(cases)('drawn backwards $backwards, N $fx kN, tip load $fz kN', ({ backwards, fx, fz }) => {
    uiStore.analysisMode = '2d';
    const root = modelStore.addNode(0, 0), tip = modelStore.addNode(2, 0);
    const section = modelStore.addSection(TEE as never);
    const id = backwards ? modelStore.addElement(tip, root, 'frame') : modelStore.addElement(root, tip, 'frame');
    modelStore.updateElementSection(id, section);
    modelStore.addSupport(root, 'fixed');
    modelStore.addNodalLoad(tip, fx, fz, 0);
    const solved = modelStore.solve(false);
    if (!solved || typeof solved === 'string') throw new Error(`plane solve refused: ${solved}`);
    resultsStore.setResults(solved as AnalysisResults);

    const n = Math.sign(fx) * axial, down = fz < 0;
    const want = Math.max(Math.abs(n + (down ? top : -top)), Math.abs(n + (down ? -bottom : bottom)));
    const forces = resultsStore.results!.elementForces;
    const s = computeElementStress(forces[0]!, modelStore.sections.get(section)!, modelStore.materials.get(modelStore.elements.get(id)!.materialId)!);
    expect(backwards ? s.sigmaEnd : s.sigmaStart).toBeCloseTo(want, 4);
    expect(planarMemberMap('sigmaMax', forces, modelStore).values.get(id)).toBeCloseTo(want, 4);
  });
});
