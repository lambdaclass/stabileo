import { constantAngle } from './tests/angle-fixture.mjs';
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
assert.deepEqual(compare(unset, replay), ['strip heights', `frame 1 z[${clamp}]`]);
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
  inverted.trace.thetaMin[0] = 0;
  const atLimit = structuredClone(inverted);
  atLimit.trace.thetaMax[0] = PRE.value;
  assert.deepEqual(compare(atLimit, inverted), []);
  atLimit.trace.thetaMax[0] += Number.EPSILON * PRE.value;
  assert.deepEqual(compare(atLimit, inverted), ['trace.thetaMax[0]']);
}

function checkInitialRotation(run) {
  const { n, alpha } = run.settings;
  const { x, z, theta } = run.frames[0];
  const chords = Array.from({ length: n }, (_, i) => [x[i + 1] - x[i], z[i + 1] - z[i]]);
  const angles = chords.map(([dx, dz]) => Math.atan2(dz, dx));
  const rhs = angles.slice(1).map((angle, i) => 3 * (angles[i] + angle));
  rhs[0] -= alpha;
  rhs[n - 2] += alpha;
  const diag = Array(n - 1).fill(4);
  for (let i = 1; i < n - 1; i++) {
    diag[i] -= 1 / diag[i - 1];
    rhs[i] -= rhs[i - 1] / diag[i - 1];
  }
  for (let i = n - 2; i >= 0; i--) rhs[i] = (rhs[i] - (rhs[i + 1] ?? 0)) / diag[i];
  const shortest = Math.min(...chords.map(([dx, dz]) => Math.hypot(dx, dz)));
  const chordError = Math.asin(Math.SQRT2 * 1e-7 / shortest);
  assert.ok(Math.abs(theta - rhs[n / 2 - 1]) <= 3 * chordError, 'initial angle at fixed translations');
}

for (const oneEnd of [true, false]) {
  const early = { ...replay.settings, n: 12, start: 0.27, rate: 3, ramp: 5, imperfection: 0.1, dt: 0.02, oneEnd };
  const tail = JSON.parse(simulation_run(JSON.stringify({ ...early, after: 5 })));
  checkInitialRotation(tail);
  assert.ok(Math.abs(tail.frames[0].theta - early.imperfection) < 1e-12);
  const shallow = JSON.parse(simulation_run(JSON.stringify({
    ...replay.settings, n: 16, alpha: 0.005, slenderness: 20000, rate: 0.3, dt: 0.01, oneEnd,
  })));
  assert.deepEqual(compare(shallow, shallow), []);
  for (const f of shallow.frames) {
    const a2 = shallow.settings.alpha ** 2;
    const measured = (1 - (f.x.at(-1) - f.x[0])) / a2;
    assert.ok(Math.abs(measured - f.mu) <= 4 * Number.EPSILON / a2);
    assert.ok(Math.abs(f.x.at(-1) - (1 - (oneEnd ? shallow.settings.start : f.mu) * a2 / 2)) <= 4 * Number.EPSILON);
    assert.deepEqual([f.z[0], f.z.at(-1)], [0, 0]);
    assert.equal(f.z[shallow.settings.n / 2], f.height);
  }
  const short = JSON.parse(simulation_run(JSON.stringify({ ...early, after: 0 })));
  assert.ok(short.outcome.snapped && short.outcome.tEnd < 0 && short.frames.at(-1).mu > short.critical.muStar);
  assert.equal(short.outcome.tSnap, tail.outcome.tSnap);
  assert.equal(short.outcome.tEnd, tail.outcome.tEnd);
  assert.deepEqual(compare(short, short), []);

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

const strip = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'reference-results/published.json'))).strip;
const shortening = strip.initial_shortening_simulations.value;
for (const alpha of [0.19, 0.2, 0.21, 0.35]) {
  const settings = { ...replay.settings, n: 12, rate: 0.3, oneEnd: true, imperfection: 0, alpha, start: shortening / alpha ** 2 };
  const solve = () => JSON.parse(simulation_run(JSON.stringify(settings)));
  if (alpha < 0.2) {
    assert.throws(solve, /outside the supported range/);
  } else {
    const result = solve();
    const { x } = result.frames[0];
    assert.ok(Math.abs(1 - (x.at(-1) - x[0]) - shortening) <= Number.EPSILON);
    assert.ok(result.outcome.snapped);
  }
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
  const zero = constantAngle(replay, 0);
  assert.ok(zero.outcome.snapped);
  assert.deepEqual(compare(zero, zero), []);
  const tiny = constantAngle(replay, Number.EPSILON);
  assert.deepEqual(compare(tiny, tiny), []);
  for (const ratio of ['amplification', 'amplificationFromMuA']) {
    const finite = structuredClone(zero);
    finite.outcome[ratio] = 0;
    for (const [a, b] of [[finite, finite], [finite, zero], [zero, finite]]) {
      assert.deepEqual(compare(a, b), ['outcome.' + ratio]);
    }
    const missing = structuredClone(tiny);
    missing.outcome[ratio] = null;
    assert.deepEqual(compare(missing, missing), ['outcome.' + ratio]);
    const ratios = ['outcome.amplification', 'outcome.amplificationFromMuA'];
    for (const [a, b] of [[tiny, zero], [zero, tiny], [finite, tiny]]) assert.deepEqual(compare(a, b), ratios);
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
