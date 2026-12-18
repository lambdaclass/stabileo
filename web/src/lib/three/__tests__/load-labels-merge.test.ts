import { describe, expect, it } from 'vitest';
import { mergeRepeatedLabels } from '../load-arrows-batched';

const at = (text: string, x: number, y = 0, z = 0) => ({ text, x, y, z });

describe('load values said again in the same place', () => {
  it('are drawn once, while a different value there, or the same value farther away, stays', () => {
    const kept = mergeRepeatedLabels([at('-0.38 kN/m', 0), at('-0.38 kN/m', 0.1), at('-0.38 kN/m', 0, 0.3), at('-1.2 kN', 0.05), at('-0.38 kN/m', 3)], 0.5);
    expect(kept.map((l) => [l.text, l.x])).toEqual([['-0.38 kN/m', 0], ['-1.2 kN', 0.05], ['-0.38 kN/m', 3]]);
  });

  it('keeps every label of a model with nothing repeated', () => {
    const labels = Array.from({ length: 50 }, (_, i) => at(`${i} kN`, i * 0.1));
    expect(mergeRepeatedLabels(labels, 0.5)).toHaveLength(50);
  });
});
