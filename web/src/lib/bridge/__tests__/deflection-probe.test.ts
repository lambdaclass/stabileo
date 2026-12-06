/**
 * The live-load deflection's influence surface comes from a soft strut under the node, as
 * one more row of the influence matrix (a soft strut's axial force): on a simple beam it is the textbook deflection at midspan
 * under a unit load anywhere, a(3L² − 4a²)/48EI.
 */
import { it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../../store';
import { initSolver, computeInfluenceMatrix3D } from '../../engine/wasm-solver';
import { withProbes } from '../analysis';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

it('reads the midspan deflection under a unit load at every node', () => {
  const L = 20, N = 10, E = 30000, I = 0.05;
  const nodes = Array.from({ length: N + 1 }, (_, i) => modelStore.addNode((L * i) / N, 0, 0));
  const mat = modelStore.addMaterial({ name: 'C', e: E, nu: 0.2, rho: 0 } as never);
  const sec = modelStore.addSection({ name: 'S', a: 0.5, iy: I, iz: 0.02, j: 0.01, declared: true } as never);
  for (let i = 0; i < N; i++) modelStore.updateElement(modelStore.addElement(nodes[i]!, nodes[i + 1]!, 'frame'), { materialId: mat, sectionId: sec });
  modelStore.addSupportEntry({ nodeId: nodes[0]!, type: 'pinned', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  modelStore.addSupportEntry({ nodeId: nodes[N]!, type: 'rollerX', dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
  const input = modelStore.buildSolverInput3D(false, false)!;
  const mid = nodes[N / 2]!;
  const probe = withProbes(input, [mid]);
  const v = computeInfluenceMatrix3D(probe.input, nodes, [{ kind: 'member', elementId: probe.members[0]!, end: 'start', quantity: 'N' }]);
  const EI = E * 1000 * I;
  nodes.forEach((_, i) => {
    const a = Math.min((L * i) / N, L - (L * i) / N);
    expect(-v[i]! / 1e-3).toBeCloseTo((a * (3 * L * L - 4 * a * a)) / (48 * EI), 7);
  });
});
