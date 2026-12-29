import { torsion, type Engine, type Torsion } from './modes';

export type ModesRequest = { jScale: number; start: number[]; token: number };
export type ModesReply = { token: number; progress: { hz: number; iteration: number } } | { token: number; result: Torsion } | { token: number; error: true };

let engine: Promise<Engine> | null = null;

self.onmessage = async ({ data }: MessageEvent<ModesRequest>) => {
  const { jScale, start, token } = data;
  try {
    engine ??= (async () => {
      const solver = await import('../../../lib/engine/wasm-solver');
      await solver.initSolver();
      return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Engine;
    })();
    const result = torsion(await engine, jScale, start, { onIteration: (hz, iteration) => self.postMessage({ token, progress: { hz, iteration } } satisfies ModesReply) });
    self.postMessage({ token, result } satisfies ModesReply);
  } catch (error) {
    engine = null;
    console.error('billah-1991 modes worker', error);
    self.postMessage({ token, error: true } satisfies ModesReply);
  }
};
