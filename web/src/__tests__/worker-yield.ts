import { setImmediate as yieldToEventLoop, setTimeout as delay } from 'node:timers/promises';

export { yieldToEventLoop };

/** Vitest drops a run whose report waits 60 s for its answer, and it sends reports up to 100 ms late: let the last one through before a long synchronous stage. */
export const settleReports = (): Promise<void> => delay(150);

export async function runBetweenWorkerTurns<T>(run: () => T): Promise<T> {
  await yieldToEventLoop();
  const result = run();
  await yieldToEventLoop();
  return result;
}

export async function runWithWorkerYields<T>(steps: Generator<void, T, void>): Promise<T> {
  await yieldToEventLoop();
  let step = steps.next();
  while (!step.done) {
    await yieldToEventLoop();
    step = steps.next();
  }
  await yieldToEventLoop();
  return step.value;
}
