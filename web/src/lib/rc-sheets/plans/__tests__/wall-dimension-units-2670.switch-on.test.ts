import { describe, it, expect } from 'vitest';
import type { Primitive } from '../../../sheets/primitives';
import { wallPlans } from '../wall-detail';
import { ctx, wall } from './fixtures';

type Dim = Extract<Primitive, { kind: 'dimension' }>;

describe('#2670 the wall drawings dimension length, height and thickness in one unit', () => {
  const r = wall();
  const ds = wallPlans(r, [r], { ...ctx(20), code: 'cirsoc201-2025', group: 'M' });
  const overall = (d: (typeof ds)[number]) => d.primitives.filter((p): p is Dim => p.kind === 'dimension' && !!p.text && !/[a-zA-Z]/.test(p.text));

  it.skip('known wrong result: #2670 a 4 m × 3 m wall 200 mm thick reads 400 × 300 and 400 × 20, centimetres throughout', () => {
    expect(overall(ds[0]!).map((q) => q.text)).toEqual(['400', '300']);
    expect(overall(ds[1]!).map((q) => q.text)).toEqual(['400', '20']);
  });

  it.skip('known wrong result: #2670 every such label equals its drawn length in centimetres to the millimetre', () => {
    for (const d of ds.slice(0, 2)) for (const q of overall(d)) {
      expect(Math.abs(Number(q.text) * 10 - Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y))).toBeLessThanOrEqual(0.5 + 1e-6);
    }
  });
});
