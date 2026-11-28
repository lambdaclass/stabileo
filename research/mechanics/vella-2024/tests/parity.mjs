import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare } from '../parity.mjs';

const replay = JSON.parse(readFileSync(new URL('../reference-results/replay.json', import.meta.url)));

test('publication requires the same completion verdict', () => {
  const changed = structuredClone(replay);
  changed.outcome.truncated = !changed.outcome.truncated;
  assert.ok(compare(changed, replay).includes('outcome.truncated'));
  assert.ok(compare(replay, changed).includes('outcome.truncated'));
  assert.deepEqual(compare(changed, changed), []);
});

for (const [angle, ratio] of [['thetaBefore','amplification'], ['thetaBeforeMuA','amplificationFromMuA']]) {
  test(`publication rejects negative ${angle} even inside the parity band`, () => {
    const zero = structuredClone(replay);
    Object.assign(zero.outcome, { [angle]: 0, [ratio]: null });
    assert.deepEqual(compare(zero, zero), []);
    const invalid = structuredClone(zero);
    invalid.outcome[angle] = -1e-9;
    assert.ok(compare(invalid, zero).length);
    assert.ok(compare(zero, invalid).length);
  });
}

test('a no-snap verdict cannot contain a positive midpoint', () => {
  const copy = structuredClone(replay);
  copy.outcome.snapped = false;
  for (const key of ['tSnap','muSnap','tEnd','thetaDuring','thetaDuringMuA','amplification','amplificationFromMuA']) copy.outcome[key] = null;
  assert.ok(compare(copy, copy).length);
});

test('publication binds the replay to the requested rate', () => {
  const other = structuredClone(replay);
  other.settings.rate *= 10;
  assert.ok(compare(other, replay).includes('settings.rate'));
});

test('a jump ending between the two origins requires the measured µ_A peak', () => {
  const copy = structuredClone(replay);
  const end = copy.frames.find(f => f.mu < copy.critical.muA && f.t < 0);
  assert.ok(end);
  Object.assign(copy.outcome, { tSnap: end.t, tEnd: end.t,
    thetaDuring: null, amplification: null, thetaDuringMuA: null, amplificationFromMuA: null });
  assert.ok(compare(copy, copy).includes('outcome.thetaDuringMuA'));
  copy.frames = [end];
  copy.trace = Object.fromEntries(Object.keys(copy.trace).map(key => [key, [end[key] ?? 0]]));
  for (const mu of [copy.critical.muA, copy.critical.muA + Number.EPSILON]) {
    end.mu = copy.trace.mu[0] = mu;
    assert.deepEqual(compare(copy, copy), []);
  }
  end.mu = copy.trace.mu[0] = copy.critical.muA - Number.EPSILON;
  assert.ok(compare(copy, copy).includes('outcome.thetaDuringMuA'));
});

test('two missing snap verdicts cannot agree', () => {
  const copy = structuredClone(replay);
  delete copy.outcome.snapped;
  for (const key of ['tSnap','muSnap','tEnd','thetaDuring','thetaDuringMuA','amplification','amplificationFromMuA']) copy.outcome[key] = null;
  copy.frames = copy.frames.filter(f => f.height <= 0);
  copy.trace.height.fill(0);
  assert.ok(compare(copy, copy).includes('outcome.snapped'));
});

test('µ_A amplification uses its own peak even when both builds agree', () => {
  const copy = structuredClone(replay);
  copy.outcome.thetaDuringMuA = 2 * copy.outcome.thetaDuring;
  copy.outcome.amplificationFromMuA = copy.outcome.thetaDuring / copy.outcome.thetaBeforeMuA;
  assert.ok(compare(copy, copy).includes('outcome.amplificationFromMuA'));
  copy.outcome.amplificationFromMuA = copy.outcome.thetaDuringMuA / copy.outcome.thetaBeforeMuA;
  assert.deepEqual(compare(copy, copy), []);
});

import { mutations } from './replay-mutations.ts';

for (const [name, mutate] of Object.entries(mutations)) {
  test.skip('known wrong result: #2320 publication rejects ' + name, () => {
    const bad = structuredClone(replay);
    mutate(bad);
    assert.ok(compare(bad, bad).length > 0);
    assert.deepEqual(compare(replay, replay), []);
  });
}
