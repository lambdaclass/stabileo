import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/irvine-1974/reference-results/reference.json';
import {
  benchmark, cable, FRAMES, live, model, PAPER_FRAME, replay, replayFrameOf, replayResult, symmetricRoot, tension, tensionEq, theoryBars,
  type Run, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Irvine and Caughey (1974), the cable in the page', () => {
  it('builds the sample model exactly as model.py wrote it for the native test', () => {
    expect(model(benchmark.sample.run as Run)).toEqual(benchmark.sample.solver);
  });

  it('computes lambda^2 of every cable as reference.py does', () => {
    for (const [key, run] of Object.entries(benchmark.runs)) {
      expect(rel(cable(run as Run).lambda2, reference.runs[key as keyof typeof reference.runs].theory.lambda2)).toBeLessThan(1e-11);
    }
    FRAMES.forEach((ratio, k) => {
      expect(Math.abs(cable({ case: 'fox', spanOverSag: ratio, eaScale: 1 }).lambda2 - replay.frames[k].lambda2)).toBeLessThan(1e-9);
    });
  });

  it('solves the paper’s Eq. 1.81 and Eq. 1.32 as reference.py does', () => {
    for (const [lam, s1, s2] of reference.curve) {
      const l2 = (lam * Math.PI) ** 2;
      expect(Math.abs(symmetricRoot(l2, 1) / Math.PI - s1)).toBeLessThan(1e-9);
      expect(Math.abs(symmetricRoot(l2, 2) / Math.PI - s2)).toBeLessThan(1e-9);
    }
    const fox = reference.runs.fox.theory;
    expect(rel(theoryBars(fox.lambda2)[0], fox.symmetric[0])).toBeLessThan(1e-9);
    expect(rel(tensionEq(fox.lambda2), fox.tension)).toBeLessThan(1e-11);
    expect(symmetricRoot(4 * Math.PI * Math.PI, 1)).toBeCloseTo(2 * Math.PI, 9);
  });

  it('maps runs to replay frames only for the flying fox with its own E A', () => {
    expect(replayFrameOf({ case: 'fox', spanOverSag: 50, eaScale: 1 })).toBe(PAPER_FRAME);
    expect(replayFrameOf({ case: 'fox', spanOverSag: 50, eaScale: 2 })).toBe(-1);
    expect(replayFrameOf({ case: 'roof', spanOverSag: 50, eaScale: 1 })).toBe(-1);
    expect(replayResult(PAPER_FRAME).run.spanOverSag).toBe(50);
  });

  it('finds the replay’s modes and tension increment from the production WASM, cold and warm-started', async () => {
    const w = await engine();
    const fox = replay.runs.fox;
    const cold = await live(w, { case: 'fox', spanOverSag: 50, eaScale: 1 });
    expect(cold).not.toBeNull();
    cold!.bars.forEach((b, j) => expect(rel(b, fox.bars[j])).toBeLessThan(1e-7));
    expect(rel(cold!.hStar, fox.hStar)).toBeLessThan(1e-8);
    const frame = replay.frames[PAPER_FRAME];
    cold!.shapes.forEach((s, j) => s.forEach((v, q) => expect(Math.abs(v - frame.shapes[j][q])).toBeLessThan(2e-3)));
    cold!.added.forEach((s, j) => s.forEach((v, e) => expect(Math.abs(v - frame.added[j][e])).toBeLessThan(2e-3 * Math.max(1, Math.abs(v)))));
    const k = FRAMES.length - 1;
    const warm = await live(w, { case: 'fox', spanOverSag: FRAMES[k], eaScale: 1 }, replayResult(k - 1));
    warm!.bars.forEach((b, j) => expect(rel(b, replay.frames[k].bars[j])).toBeLessThan(1e-7));
    const bridge = await live(w, { case: 'bridge', spanOverSag: 12, eaScale: 1 });
    bridge!.bars.forEach((b, j) => expect(rel(b, replay.runs.bridge.bars[j])).toBeLessThan(1e-7));
    expect(rel(tension(w, { case: 'roof', spanOverSag: benchmark.runs.roof.spanOverSag, eaScale: 1 }), replay.runs.roof.hStar)).toBeLessThan(1e-8);
  }, 120_000);

  it('solves the corners of the page’s sliders for every cable', async () => {
    const w = await engine();
    const { spanOverSag: [nLo, nHi], eaScale: [eLo, eHi] } = benchmark.page.ranges;
    for (const c of ['fox', 'roof', 'bridge'] as const) {
      for (const [spanOverSag, eaScale] of [[nLo, eLo], [nLo, eHi], [nHi, eLo], [nHi, eHi]]) {
        const out = await live(w, { case: c, spanOverSag, eaScale });
        const lam2 = cable({ case: c, spanOverSag, eaScale }).lambda2;
        out!.bars.forEach((b, j) => expect(rel(b, theoryBars(lam2)[j])).toBeLessThan(0.05));
      }
    }
  }, 180_000);

  it('stops a live run when asked', async () => {
    const w = await engine();
    let calls = 0;
    const out = await live(w, { case: 'fox', spanOverSag: 30, eaScale: 1 }, null, () => ++calls > 3);
    expect(out).toBeNull();
  });
});
