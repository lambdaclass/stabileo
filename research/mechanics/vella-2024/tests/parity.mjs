import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare } from '../check-wasm.mjs';

const replay = JSON.parse(readFileSync(new URL('../reference-results/replay.json', import.meta.url)));
const known = { skip: 'known wrong result: #2320' };

test('publication requires the same completion verdict', known, () => {
  const changed = structuredClone(replay);
  changed.outcome.truncated = !changed.outcome.truncated;
  assert.ok(compare(changed, replay).includes('outcome.truncated'));
});

for (const [angle, ratio] of [['thetaBefore','amplification'], ['thetaBeforeMuA','amplificationFromMuA']]) {
  test(`publication rejects negative ${angle} even inside the parity band`, known, () => {
    const zero = structuredClone(replay);
    Object.assign(zero.outcome, { [angle]: 0, [ratio]: null });
    assert.deepEqual(compare(zero, zero), []);
    const invalid = structuredClone(zero);
    invalid.outcome[angle] = -1e-9;
    assert.ok(compare(invalid, zero).length);
    assert.ok(compare(zero, invalid).length);
  });
}

test('a no-snap verdict cannot contain a positive midpoint', known, () => {
  const copy = structuredClone(replay);
  copy.outcome.snapped = false;
  for (const key of ['tSnap','muSnap','tEnd','thetaDuring','amplification','amplificationFromMuA']) copy.outcome[key] = null;
  assert.ok(compare(copy, copy).length);
});
