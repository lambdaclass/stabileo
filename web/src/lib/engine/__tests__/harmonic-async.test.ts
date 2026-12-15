import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
  modelStore.addNodalLoad3D(2, 10, 0, 0, 0, 0, 0, 1);
  const d = dynamicInput();
  return { solver: d.input, densities: densityRecord(d.densities), frequencies: [1, 2, 3], dampingRatio: 0.05, responseNodeId: 2, responseDof: 'x' };
}

describe('the harmonic sweep off the main thread', () => {
  let posted: Array<{ type: string; id?: number; result?: any; error?: string; message?: string }>;
  let dispatch: (msg: any) => Promise<void>;

  beforeAll(async () => {
    posted = [];
    const fakeSelf: Record<string, any> = { postMessage: (m: any) => { posted.push(m); } };
    vi.stubGlobal('self', fakeSelf);
    await import('../solver-worker');
    dispatch = (msg) => fakeSelf.onmessage({ data: msg });
    const wasmModule = await WebAssembly.compile(readFileSync(fileURLToPath(new URL('../../wasm/dedaliano_engine_bg.wasm', import.meta.url))));
    await dispatch({ type: 'init', wasmModule });
    expect(posted.find((m) => m.type === 'error')?.message).toBeUndefined();
    expect(posted.some((m) => m.type === 'ready')).toBe(true);
  }, 30_000);
  afterAll(() => vi.unstubAllGlobals());

  let nextId = 1000;
  async function workerHandler(json: string): Promise<any> {
    const id = nextId++;
    await dispatch({ type: 'harmonic3d', id, input: json });
    const reply = posted.find((m) => m.type === 'result' && m.id === id);
    expect(reply, 'the worker answers the harmonic job').toBeDefined();
    if (reply!.error) throw new Error(reply!.error);
    return reply!.result;
  }

  it('dispatches the sweep to the real worker handler, which solves it as the main thread does', async () => {
    const c = config();
    const direct = wasm.solveHarmonic3D(c);
    let sent = '';
    const viaWorker = await wasm.solveHarmonic3DAsync(c, async (json) => { sent = json; return workerHandler(json); });
    expect(JSON.parse(sent).responseNodeId).toBe(2);
    expect(posted.some((m) => m.type === 'result' && m.id === nextId - 1 && m.result)).toBe(true);
    expect(direct.responsePoints.length).toBe(3);
    expect(viaWorker.responsePoints.map((p: any) => [p.frequency, p.amplitude])).toEqual(direct.responsePoints.map((p: any) => [p.frequency, p.amplitude]));
    expect(viaWorker.responsePoints.some((p: any) => p.amplitude > 0)).toBe(true);
    expect(viaWorker.peakAmplitude).toBe(direct.peakAmplitude);
    expect(viaWorker.peakFrequency).toBe(direct.peakFrequency);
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
