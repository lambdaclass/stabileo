import { relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { clearInterval, setImmediate, setInterval } from 'node:timers';
import { MessageChannel } from 'node:worker_threads';
import { afterAll, afterEach, beforeEach } from 'vitest';
import { settleReports } from './src/__tests__/worker-yield';

const sampleIntervalMs = 50;
const warnAtMs = 30_000;
/** A test allowed this long may hold the event loop past the 60 s Vitest waits for a report. */
const heavyTestMs = 300_000;
const now = performance.now.bind(performance);
let lastSample = now();
let longestGap = 0;

function sample() {
  const sampledAt = now();
  longestGap = Math.max(longestGap, sampledAt - lastSample);
  lastSample = sampledAt;
}

const sampler = setInterval(sample, sampleIntervalMs).unref();

const pollPass = new MessageChannel();
const pendingDrains = new Map<number, () => void>();
let nextDrain = 0;
pollPass.port2.on('message', (drain: number) => {
  const resolve = pendingDrains.get(drain);
  pendingDrains.delete(drain);
  if (resolve) setImmediate(resolve);
});
pollPass.port1.unref();
pollPass.port2.unref();

function drainPostedMessages() {
  return new Promise<void>((resolve) => setImmediate(() => {
    const drain = nextDrain;
    nextDrain += 1;
    pendingDrains.set(drain, resolve);
    pollPass.port1.postMessage(drain);
  }));
}

beforeEach(({ task }) => (task.timeout >= heavyTestMs ? settleReports() : undefined));

afterEach(drainPostedMessages);

afterAll((suite) => {
  sample();
  clearInterval(sampler);
  pollPass.port1.close();
  const file = relative(process.cwd(), suite.file?.filepath ?? suite.name);
  const duration = `${longestGap.toFixed(1)} ms`;
  if (longestGap >= warnAtMs) {
    console.warn(`[vitest-worker] ${file} went ${duration} without servicing its event-loop timer. Yield between synchronous stages.`);
  } else if (process.env.STABILEO_VITEST_WORKER_PROFILE === '1') {
    console.log(`[worker-block] ${duration} ${file}`);
  }
});
