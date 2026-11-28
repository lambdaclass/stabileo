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
