import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { dynamicInput } from '../../store/dynamic-input';
import { densityRecord } from '../dynamics/requests';
import * as wasm from '../wasm-solver';
import { PoolUnavailableError } from '../solver-pool';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasm.isSolverReady(), 'real WASM solver required').toBe(true);
});
beforeEach(() => modelStore.clear());

function config() {
  modelStore.restore({
    nodes: [[1, 0, 0, 0], [2, 0, 0, 3]].map(([id, x, y, z]) => [id, { id, x, y, z }]),
    materials: [[1, { id: 1, name: 'S', e: 200_000, nu: 0.3, rho: 78.5 }]],
    sections: [[1, { id: 1, name: 'S', a: 0.01, iz: 1e-5, iy: 1e-5, j: 2e-5 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    loads: [], loadCases: [{ id: 1, type: 'D', name: 'D' }], combinations: [],
    nextId: { node: 10, material: 10, section: 10, element: 10, support: 10, load: 1 },
  } as never);
  const d = dynamicInput();
  return { solver: d.input, densities: densityRecord(d.densities), frequencies: [1, 2, 3], dampingRatio: 0.05, responseNodeId: 2, responseDof: 'x' };
}

describe('the harmonic sweep off the main thread', () => {
  it('returns what the worker computed, from the same JSON the main thread would solve', async () => {
    const c = config();
    const direct = wasm.solveHarmonic3D(c);
    let sent = '';
    const viaWorker = await wasm.solveHarmonic3DAsync(c, async (json) => { sent = json; return JSON.parse(JSON.stringify(direct)); });
    expect(JSON.parse(sent).responseNodeId).toBe(2);
    expect(viaWorker.peakAmplitude).toBe(direct.peakAmplitude);
  });

  it('solves on the main thread where workers cannot run', async () => {
    const c = config();
    const direct = wasm.solveHarmonic3D(c);
    const fallback = await wasm.solveHarmonic3DAsync(c, async () => { throw new PoolUnavailableError('no workers'); });
    expect(fallback.peakAmplitude).toBe(direct.peakAmplitude);
  });

  it('solves on the main thread when the worker has no sweep of its own', async () => {
    const c = config();
    const direct = wasm.solveHarmonic3D(c);
    const fallback = await wasm.solveHarmonic3DAsync(c, async () => { throw new Error(wasm.HARMONIC_WORKER_UNAVAILABLE); });
    expect(fallback.peakAmplitude).toBe(direct.peakAmplitude);
  });

  it('passes an engine refusal on rather than solving again', async () => {
    await expect(wasm.solveHarmonic3DAsync(config(), async () => { throw new Error('refused'); })).rejects.toThrow('refused');
  });
});
