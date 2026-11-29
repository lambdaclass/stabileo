import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import StepBlocks from '../../../../components/steps/StepBlocks.svelte';
import { compareNoteFor } from '../doc';

it.skip.each([false, true])('known wrong result: #2595 — invalid comparisons preserve the finite differences, compact %s', narrow => {
  for (const invalid of [Infinity, -Infinity, NaN]) {
    for (const [method, matrix] of [[invalid, 0], [0, invalid]]) {
      const rows = [
        { label: 'A', method, matrix, unit: 'kN' },
        { label: 'B', method: 10, matrix: 5, unit: 'kN' },
        { label: 'C', method: 100, matrix: 100, unit: 'm' },
      ];
      const html = render(StepBlocks, { props: { blocks: [{ kind: 'compare', rows }], narrow } }).body;
      expect(html).toContain('50.00 %');
      expect(compareNoteFor(rows).key).toBe('steps.common.compareNote');
      expect(compareNoteFor(rows.slice(2)).key).toBe('steps.common.compareExact');
    }
  }
});
