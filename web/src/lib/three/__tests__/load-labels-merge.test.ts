import { describe, expect, it } from 'vitest';
import { mergeRepeatedLabels } from '../load-arrows-batched';

const at = (text: string, x: number, meaning = 'line 0.000 0.000 -1.000', colorHex = '#ff8844', z = 0) => ({ text, x, y: 0, z, meaning, colorHex });

describe('load values said again in the same place', () => {
  it('are drawn once when the same load acts the same way in the same case, as the ends of members meeting at a node', () => {
    const kept = mergeRepeatedLabels([at('-0.38 kN/m', 0), at('-0.38 kN/m', 0.1), at('-0.38 kN/m', 0, undefined, undefined, 0.3)], 0.5);
    expect(kept).toHaveLength(1);
  });

  it('keep apart what reads alike but means something else: another direction, another kind, another case, farther away', () => {
    const labels = [
      at('-0.38 kN/m', 0),
      at('-0.38 kN/m', 0.1, 'line 0.000 -1.000 0.000'),   // the same value across the member, not down
      at('-0.38 kN/m', 0.1, 'force 2 -1'),                // a point load, not a line load
      at('-0.38 kN/m', 0.1, undefined, '#3388ff'),        // the same load in another case
      at('-0.38 kN/m', 3),                                // the same load, elsewhere
      { text: '-0.38 kN/m', x: 0.05, y: 0, z: 0, colorHex: '#ff8844' }, // a label of unstated meaning
    ];
    expect(mergeRepeatedLabels(labels, 0.5)).toHaveLength(6);
  });

  it('keeps every label of a model with nothing repeated', () => {
    const labels = Array.from({ length: 50 }, (_, i) => at(`${i} kN`, i * 0.1));
    expect(mergeRepeatedLabels(labels, 0.5)).toHaveLength(50);
  });
});
