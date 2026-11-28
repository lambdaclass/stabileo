import { beforeAll, expect, it, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { runLegacyPlasticCollapse } from './legacy-plastic-helper';
import { generate } from './helpers/random-models-2d';
import type { SolverInput } from '../types';
import * as kinematics from '../kinematic-2d';
import * as wasm from '../wasm-solver';

beforeAll(wasm.initSolver);

it.skip('known wrong result: #1927 — unlocking a moved trial retries at both accepted hinge coordinates', () => {
  uiStore.analysisMode = '2d';
  historyStore.clear();
  generate('mixed', 29);
  const original = modelStore.buildSolverInput(false)!;
  const coordinates = (input: SolverInput) => [...input.nodes.values()]
    .filter(node => !original.nodes.has(node.id)).map(node => [node.id, node.x, node.z]);
  let accepted: number[][] | undefined;
  let trial: number[][] | undefined;
  let retried: number[][] | undefined;
  const solve = wasm.solve;
  const analyze = kinematics.analyzeKinematics;
  const observe = vi.spyOn(kinematics, 'analyzeKinematics').mockImplementation(input => {
    if (trial && !retried && input.elements.get(2)?.hingeEnd) retried = coordinates(input);
    return analyze(input);
  });
  const increment = vi.spyOn(wasm, 'solve').mockImplementation((input, session) => {
    const result = solve(input, session);
    const positions = coordinates(input);
    if (positions.length !== 2 || !input.elements.get(1)?.hingeEnd) return result;
    if (!accepted) accepted = positions;
    if (trial || positions[0]![1] === accepted[0]![1]) return result;
    trial = positions;
    const locked = result.elementForces.find(f => f.elementId === 2)!;
    const increment = 2 * Math.max(...result.elementForces.flatMap(f => [Math.abs(f.mStart), Math.abs(f.mEnd)]));
    return { ...result, elementForces: result.elementForces.map(f => f === locked
      ? { ...f, mStart: f.mStart - increment, mEnd: f.mEnd - increment } : f) };
  });
  try {
    runLegacyPlasticCollapse();
    expect(accepted).toHaveLength(2);
    expect(trial).toHaveLength(2);
    expect(trial).not.toEqual(accepted);
    expect(retried).toEqual(accepted);
  } finally { increment.mockRestore(); observe.mockRestore(); }
});
