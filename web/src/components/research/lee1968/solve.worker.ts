import { SolveFailure, failureCode, endpointFrame, firstPeakIndex, frameFrom, refinedInput, splits, type Split } from './case';
import { initSolver, solveArcLength } from '../../../lib/engine/wasm-solver';
self.onmessage = async ({ data }: MessageEvent<{ split?: Split }>) => {
  try {
    await initSolver();
    const split = splits.includes(data?.split as Split) ? data.split! : 1;
    const input = refinedInput(split);
    let peak: number | null = null;
    for (let step = split; step <= input.maxSteps; step += split) {
      const result = solveArcLength({ ...input, maxSteps: step });
      const reached = result.steps.length;
      if (reached <= step - split || reached > step) throw new SolveFailure('incomplete');
      const frame = endpointFrame(result, input);
      if (peak === null) {
        const loads: number[] = result.steps.map((s: { loadFactor: number }) => s.loadFactor);
        const i = firstPeakIndex(loads, true);
        if (i >= 0) {
          peak = loads[i];
          const peakStep = i + 1;
          if (peakStep > step - split && peakStep < reached) {
            const peakFrame = frameFrom(solveArcLength({ ...input, maxSteps: peakStep }), peakStep, input);
            if (peakFrame.load !== peak) throw new SolveFailure('invalid');
            self.postMessage({ frame: peakFrame, peak });
          }
        }
      }
      self.postMessage({ frame, peak });
      if (!result.converged || reached < step) throw new SolveFailure('incomplete');
    }
    self.postMessage({ done: true, peak });
  } catch (error) { self.postMessage({ error: failureCode(error) }); }
};
