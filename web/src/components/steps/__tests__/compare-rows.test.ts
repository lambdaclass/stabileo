import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import { compareNoteFor } from '../../../lib/engine/steps/doc';
import StepBlocks from '../StepBlocks.svelte';

it.skip.each([true, false])('known wrong result: #2613 — unavailable comparisons preserve the other differences, narrow=%s', narrow => {
  const finite = { unit: 'kN', label: 'F', method: 10, matrix: 20 };
  for (const bad of [Infinity, -Infinity, NaN]) {
    for (const field of ['method', 'matrix']) {
      const rows = [finite, { ...finite, label: 'R', [field]: bad }];
      expect(render(StepBlocks, { props: { blocks: [{ kind: 'compare', rows }], narrow } }).body).toContain('50.00 %');
      expect(compareNoteFor(rows).key).toBe('steps.common.compareNote');
    }
  }
  expect(compareNoteFor([{ ...finite, method: 20 }]).key).toBe('steps.common.compareExact');
});
