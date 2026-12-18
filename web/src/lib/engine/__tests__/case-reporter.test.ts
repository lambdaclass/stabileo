import { it, expect, afterEach } from 'vitest';
import { caseReporter, onCaseSolved } from '../solver-pool';

afterEach(() => onCaseSolved(null));

it('a solve keeps telling the listener of its own start: one a newer solve superseded never reports into the newer one', () => {
  const older: number[] = [], newer: number[] = [];
  onCaseSolved((done) => older.push(done));
  const tellOlder = caseReporter();
  onCaseSolved((done) => newer.push(done));
  const tellNewer = caseReporter();
  tellOlder(3, 10);
  tellNewer(1, 4);
  expect(older).toEqual([3]);
  expect(newer).toEqual([1]);
});
