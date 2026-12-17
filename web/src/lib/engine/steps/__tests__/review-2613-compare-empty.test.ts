import { expect, it } from 'vitest';
import { compareNoteFor } from '../doc';

it('claims no agreement when there is nothing to compare', () => {
  expect(compareNoteFor([]).key).toBe('steps.common.compareNote');
});

it('still reports agreement for one agreeing row', () => {
  expect(compareNoteFor([{ label: 'u', method: 1, matrix: 1, unit: 'm' }]).key).toBe('steps.common.compareExact');
});
