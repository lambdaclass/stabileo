import { describe, expect, it } from 'vitest';
import { rowOf } from '../working';
import type { FeCheck, FeJointGeometry, FeJointInput } from '../../../connection/fe/types';

const tr = (key: string) => key;
const context = (interaction?: 'linear') => ({ input: { foundation: { plate: 'p', normal: [0, 0, 1], modulus: 1, pedestal: { length: 1, width: 1, depth: 1, compressiveStrength: 25e3, ...(interaction ? { interaction } : {}) } } } as unknown as FeJointInput, geometry: {} as FeJointGeometry, label: (p: string) => p, tr, fmt: (v: number, d: number) => v.toFixed(d) });
const check: FeCheck = { part: 'anchors', kind: 'anchorInteraction', demand: 0.9, capacity: 1, ratio: 0.9, decides: true };

describe('the working of the anchors\' interaction', () => {
  it('follows the five-thirds curve unless the linear rule was asked for', () => {
    const curve = rowOf(check, context());
    expect(curve.formula).toBe('(Nua/φNn)^5/3 + (Vua/φVn)^5/3 ≤ 1');
    expect(curve.inputs![0]!.value).toBeCloseTo(0.9 ** (5 / 3), 3);
    const linear = rowOf(check, context('linear'));
    expect(linear.formula).toBe('Nua/φNn + Vua/φVn ≤ 1,2');
    expect(linear.inputs![0]!.value).toBeCloseTo(1.08, 9);
  });
});
