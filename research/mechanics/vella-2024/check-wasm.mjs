import assert from 'node:assert/strict';
import { compare, JUMP, near, PRE, POST } from './parity.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../../..');
const directory = path.join(root, 'web/public/research-wasm/vella-2024');
const bundle = process.argv[2] ?? path.join(directory, JSON.parse(fs.readFileSync(path.join(directory, 'build.json'))).build_id);
const { default: init, simulation_run } = await import(pathToFileURL(path.join(bundle, 'snap.js')));
await init({ module_or_path: fs.readFileSync(path.join(bundle, 'snap_bg.wasm')) });
const replay = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'reference-results/replay.json')));

const run = JSON.parse(simulation_run(JSON.stringify(replay.settings)));
assert.deepEqual(compare(run, replay), []);
const shifted = structuredClone(replay);
shifted.frames[3].x[10] += 1e-5;
assert.deepEqual(compare(run, shifted), ['frame 3 x[10]']);
const tilted = structuredClone(replay);
tilted.frames[2].theta += 1e-6;
assert.deepEqual(compare(run, tilted), ['frame 2 theta']);
const clamp = replay.frames[1].z.indexOf(0);
assert.ok(clamp >= 0 && run.frames[1].z[clamp] === 0);
const unset = structuredClone(run);
unset.frames[1].z[clamp] = null;
assert.deepEqual(compare(unset, replay), [`frame 1 z[${clamp}]`]);
const changedCompletion = structuredClone(run);
changedCompletion.outcome.truncated = !changedCompletion.outcome.truncated;
assert.deepEqual(compare(changedCompletion, replay), ['outcome.truncated']);
const missing = structuredClone(run);
missing.outcome.tSnap = null;
assert.deepEqual(compare(missing, replay), ['outcome.tSnap']);
const unsnapped = structuredClone(replay);
unsnapped.outcome = { ...unsnapped.outcome, snapped: false, ...Object.fromEntries(JUMP.map(k => [k, null])) };
assert.deepEqual(compare(run, unsnapped), ['outcome.snapped', 'positive height in no-snap replay', ...JUMP.map(k => `outcome.${k}`)]);
assert.throws(() => simulation_run(JSON.stringify({ ...replay.settings, rate: -1 })));
assert.throws(() => simulation_run('{}'));

{
  const inverted = structuredClone(unsnapped);
  inverted.frames = inverted.frames.slice(0, inverted.frames.findIndex(f => f.height > 0));
  const firstPositive = inverted.trace.height.findIndex(h => h > 0);
  inverted.trace = Object.fromEntries(Object.entries(inverted.trace).map(([key, values]) => [key, values.slice(0, firstPositive)]));
  assert.deepEqual(compare(inverted, inverted), []);
  const perturbed = structuredClone(inverted);
  perturbed.frames[1].theta += 1e-7;
  assert.deepEqual(compare(perturbed, inverted), ['frame 1 theta']);
  inverted.trace.thetaMax[0] = 0;
  const atLimit = structuredClone(inverted);
  atLimit.trace.thetaMax[0] = PRE.value;
  assert.deepEqual(compare(atLimit, inverted), []);
  atLimit.trace.thetaMax[0] += Number.EPSILON * PRE.value;
  assert.deepEqual(compare(atLimit, inverted), ['trace.thetaMax[0]']);
}

for (const oneEnd of [true, false]) {
  const trial = JSON.parse(simulation_run(JSON.stringify({ ...replay.settings, n: 24, rate: 0.7, dt: 0.1, ramp: 0, oneEnd })));
  assert.ok(trial.outcome.snapped);
  assert.ok(trial.frames.some(f => f.t > 0 && f.t <= trial.outcome.tEnd && Math.abs(f.theta) === trial.outcome.thetaDuring));
  const nearContact = { ...trial.settings, n: 8, alpha: 0.5, start: 4 - 2 * Number.EPSILON };
  let prepared;
  try {
    prepared = JSON.parse(simulation_run(JSON.stringify(nearContact)));
  } catch (error) {
    assert.match(String(error), /the load path did not reach the inverted state/);
  }
  if (prepared) assert.ok(prepared.frames[0].x.at(-1) > prepared.frames[0].x[0]);
  for (const start of [4, 5]) {
    assert.throws(() => simulation_run(JSON.stringify({ ...trial.settings, alpha: 0.5, start })), /outside the supported range/);
  }
  assert.throws(() => simulation_run(JSON.stringify({
    ...replay.settings, n: 12, start: 0.27, rate: 0.001, imperfection: 0.1, dt: 0.02, oneEnd,
  })), /before the fold time origin/);
  for (const [before, during, ratio] of [
    ['thetaBefore', 'thetaDuring', 'amplification'],
    ['thetaBeforeMuA', 'thetaDuringMuA', 'amplificationFromMuA'],
  ]) assert.equal(trial.outcome[ratio], trial.outcome[during] / trial.outcome[before]);
  for (const f of trial.frames) {
    const shortening = 1 - (f.x.at(-1) - f.x[0]);
    assert.ok(near(shortening, f.mu * trial.settings.alpha ** 2, PRE.coordinate));
  }
  assert.ok(Math.abs(trial.trace.mu.at(-1) - 0.02) < 1e-12);
  assert.equal(trial.frames.at(-1).t, trial.trace.t.at(-1));
  const k = trial.trace.height.findIndex(h => h > 0);
  assert.ok(trial.trace.t[k - 1] <= trial.outcome.tSnap && trial.outcome.tSnap < trial.trace.t[k]);
}

const earlyFold = JSON.parse(simulation_run(JSON.stringify({
  ...replay.settings, start: 0.27, n: 24, rate: 0.7, ramp: 0, dt: 0.1, oneEnd: true, imperfection: 0,
})));
assert.ok(earlyFold.outcome.snapped && earlyFold.outcome.thetaBefore > 0 && earlyFold.outcome.thetaBeforeMuA > 0);
assert.ok(Number.isFinite(earlyFold.outcome.amplification) && Number.isFinite(earlyFold.outcome.amplificationFromMuA));

{
  const crossing = replay.trace.height.findIndex(h => h > 0);
  assert.ok(crossing > 0);
  for (const key of Object.keys(replay.trace)) {
    for (const side of ['run', 'reference']) {
      const compareMutation = mutate => {
        const copy = structuredClone(replay);
        mutate(copy);
        return side === 'run' ? compare(copy, replay) : compare(replay, copy);
      };
      for (const mutate of [
        r => { delete r.trace; },
        r => { delete r.trace[key]; },
        r => { r.trace[key].pop(); },
        r => { r.trace[key].push(0); },
        r => { r.trace[key][0] = NaN; },
        r => { r.trace[key][crossing] = null; },
      ]) assert.ok(compareMutation(mutate).length > 0, `${side} invalid trace.${key}`);
    }
    for (const index of [crossing - 1, crossing]) {
      const tolerance = ['t', 'mu'].includes(key) || index < crossing ? PRE.value : POST.value;
      for (const factor of [0.5, 2]) {
        const changed = structuredClone(replay);
        changed.trace[key][index] += tolerance * factor;
        assert.equal(compare(changed, replay).length, factor < 1 ? 0 : 1, `trace.${key}[${index}]`);
      }
    }
  }
}


{
  const zero = structuredClone(replay);
  Object.assign(zero.outcome, { thetaBefore: 0, thetaBeforeMuA: 0, amplification: null, amplificationFromMuA: null });
  assert.ok(zero.outcome.snapped);
  assert.deepEqual(compare(zero, zero), []);
  zero.outcome.thetaDuringMuA = 2 * zero.outcome.thetaDuring;
  for (const [angle, during, ratio] of [['thetaBefore', 'thetaDuring', 'amplification'], ['thetaBeforeMuA', 'thetaDuringMuA', 'amplificationFromMuA']]) {
    const finite = structuredClone(zero);
    finite.outcome[ratio] = 0;
    assert.deepEqual(compare(finite, finite), [`outcome.${ratio}`]);
    assert.deepEqual(compare(finite, zero), [`outcome.${ratio}`]);
    assert.deepEqual(compare(zero, finite), [`outcome.${ratio}`]);
    const tiny = structuredClone(zero);
    tiny.outcome[angle] = Number.EPSILON;
    assert.deepEqual(compare(tiny, zero), [`outcome.${ratio}`]);
    assert.deepEqual(compare(zero, tiny), [`outcome.${ratio}`]);
    tiny.outcome[ratio] = tiny.outcome[during] / tiny.outcome[angle];
    assert.deepEqual(compare(tiny, tiny), []);
    assert.deepEqual(compare(finite, tiny), [`outcome.${ratio}`]);
  }
}

{
  const { dynamics } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'reference-results/study.json')));
  const sweep = dynamics.one_end.at(-1);
  const control = dynamics.one_end_unseeded.at(-1);
  assert.equal(control.rate, sweep.rate);
  const settings = { ...dynamics.base, oneEnd: true, rate: sweep.rate, start: dynamics.one_end_start };
  const index = 3;
  const phase = 2 * Math.PI * index / sweep.phase_amplifications.length;
  for (const [seed, angle, expected] of [
    [settings.imperfection, phase, sweep.phase_amplifications[index]],
    [0, 0, control.amplification],
  ]) {
    const trial = JSON.parse(simulation_run(JSON.stringify({ ...settings, imperfection: seed, phase: angle })));
    assert.ok(trial.outcome.snapped && near(trial.outcome.amplification, expected, 1e-8, 1e-6));
  }
}

console.log('production-mode WASM: replay agrees in critical points, outcome, every frame and every plotted trace series; null and missing values and bad settings are refused');
