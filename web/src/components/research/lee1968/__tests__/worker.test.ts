import { expect, it, vi } from 'vitest';
import { type Frame, refinedInput } from '../case';

it.each([
  { loads: [1, 2, 3, 1], peakStep: 3, steps: [2, 3, 4] },
  { loads: [1.8, 1.6, 3, 1], peakStep: 1, steps: [1, 2, 4] },
])('publishes the first confirmed native-step peak at step $peakStep', async ({ loads: path, peakStep, steps }) => {
  vi.resetModules();
  const input = refinedInput(2);
  const sent: { frame?: Frame; peak?: number; error?: string }[] = [];
  const worker = { postMessage: (m: typeof sent[number]) => sent.push(m), onmessage: undefined as unknown as (e: { data: { split: number } }) => Promise<void> };
  vi.stubGlobal('self', worker);
  const engine = await import('../../../../lib/engine/wasm-solver');
  vi.spyOn(engine, 'initSolver').mockResolvedValue(undefined);
  vi.spyOn(engine, 'solveArcLength').mockImplementation((i) => {
    if (i.maxSteps! > 4) throw new Error('later solver failure');
    const loads = path.slice(0, i.maxSteps);
    return { converged: true, finalLoadFactor: loads.at(-1)!, steps: loads.map(loadFactor => ({ loadFactor })),
      results: { displacements: Object.values(input.solver.nodes).map(n => ({ nodeId: n.id, ux: 0, uz: -i.maxSteps! * n.id })) } } as ReturnType<typeof engine.solveArcLength>;
  });
  try {
    await import('../solve.worker');
    await worker.onmessage({ data: { split: 2 } });
    expect(sent.filter(m => m.frame).map(m => m.frame!.step)).toEqual(steps);
    const inserted = sent.find(m => m.frame?.step === peakStep)!.frame!;
    expect(inserted.load).toBe(path[peakStep - 1]);
    expect(inserted.displacement).toEqual(Object.values(input.solver.nodes).map(n => ({ nodeId: n.id, ux: 0, uz: -peakStep * n.id })));
    expect(sent.find(m => m.frame?.step === 4)?.peak).toBe(path[peakStep - 1]);
    expect(sent.at(-1)?.error).toBe('solveError');
  } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});

it.skip.each([4, 5, 6, 7])('known wrong result: #2505 — publishes equilibria through step %i before reporting the incomplete batch', async reached => {
  vi.resetModules();
  const path = [1, 2, 3, 4, 5, 6, 5];
  const sent: { frame?: Frame; peak?: number | null; error?: string }[] = [];
  const worker = { postMessage: (m: typeof sent[number]) => sent.push(m), onmessage: undefined as unknown as (e: { data: { split: number } }) => Promise<void> };
  vi.stubGlobal('self', worker);
  const engine = await import('../../../../lib/engine/wasm-solver');
  vi.spyOn(engine, 'initSolver').mockResolvedValue(undefined);
  const field = (step: number) => Object.values(refinedInput(4).solver.nodes).map(n => ({ nodeId: n.id, ux: 0, uz: -step * n.id }));
  vi.spyOn(engine, 'solveArcLength').mockImplementation(i => {
    const count = Math.min(i.maxSteps, reached);
    return { converged: count === i.maxSteps, finalLoadFactor: path[count - 1],
      steps: path.slice(0, count).map((loadFactor, index) => ({ step: index + 1, loadFactor, converged: true })),
      results: { displacements: field(count) } };
  });
  try {
    await import('../solve.worker');
    await worker.onmessage({ data: { split: 4 } });
    const steps = reached === 7 ? [4, 6, 7] : reached === 4 ? [4] : [4, reached];
    expect(sent).toEqual([...steps.map(step => ({
      frame: { step, load: path[step - 1], displacement: field(step) },
      peak: reached === 7 && step >= 6 ? path[5] : null,
    })), { error: 'incomplete' }]);
  } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});
