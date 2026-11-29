import { constantAngle } from './angle-fixture.mjs';
import { mutations } from '../../../../web/src/components/research/vella2024/__tests__/replay-mutations.ts';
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
    const zero = constantAngle(replay, 0);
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
  const sample = constantAngle(replay, 0);
  const first = { ...end, t: end.t - 1, theta: 0, height: -1 };
  const last = { ...end, t: end.t / 2, theta: 0, height: 1 };
  first.z = first.z.with(sample.settings.n / 2, first.height);
  last.z = last.z.with(sample.settings.n / 2, last.height);
  sample.frames = [first, last];
  Object.assign(sample.outcome, { tSnap: end.t, tEnd: last.t, thetaDuring: null, thetaDuringMuA: null });
  for (const mu of [sample.critical.muA, sample.critical.muA + Number.EPSILON, sample.critical.muA - Number.EPSILON]) {
    first.mu = last.mu = sample.outcome.muSnap = mu;
    sample.trace = { t: [first.t, last.t], mu: [mu,mu], thetaMin: [0,0], thetaMax: [0,0], height: [-1,1] };
    first.x = last.x = Array.from({ length: sample.settings.n + 1 }, (_, i) => mu * sample.settings.alpha ** 2 / 2 + i / sample.settings.n * (1 - mu * sample.settings.alpha ** 2));
    if (mu >= sample.critical.muA) assert.deepEqual(compare(sample, sample), []);
    else assert.ok(compare(sample, sample).includes('outcome.thetaDuringMuA'));
  }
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
  assert.ok(compare(copy, copy).includes('peak exceeds recorded extrema'));
});


for (const [name, mutate] of Object.entries(mutations)) {
  test('publication rejects ' + name, () => {
    const bad = structuredClone(replay);
    mutate(bad);
    assert.ok(compare(bad, bad).length > 0);
    assert.deepEqual(compare(replay, replay), []);
  });
}
