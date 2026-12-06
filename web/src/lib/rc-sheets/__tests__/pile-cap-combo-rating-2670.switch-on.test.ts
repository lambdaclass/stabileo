import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };

const demand = (combos: FootingDemand['combos']): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 2000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos, soil: { name: 'S', allowable: 150 }, piles: spec,
});
const usual = { combo: '1.2D+1.6L', N: 2800, Mx: 0, My: 0, Vx: 0, Vy: 0 };
const adopted = footingRow(demand([usual]), ctx, undefined, fmt)!.adopted;

describe('a pile cap\'s combination table', () => {
  it('rates each combination\'s largest factored pile load against the pile\'s factored strength', () => {
    const r = footingRow(demand([usual, { combo: 'over', N: 20000, Mx: 0, My: 0, Vx: 0, Vy: 0 }]), ctx, adopted, fmt)!;
    const phiPn = r.cap!.section.phiPn;
    for (const q of r.combos.rows) {
      const R = Number(q.values[3]);
      expect(q.ratio).toBeCloseTo(R / phiPn, 2);
      expect(q.ok).toBe(q.ratio <= 1);
    }
    expect(r.combos.rows.map((q) => [q.combo, q.ok])).toEqual([['1.2D+1.6L', true], ['over', false]]);
  });

  it('fails a combination that pulls a pile the cap cannot hold down, though its largest load is within strength', () => {
    const r = footingRow(demand([usual, { combo: 'pull', N: 500, Mx: 0, My: 3000, Vx: 0, Vy: 0 }]), ctx, adopted, fmt)!;
    const pull = r.combos.rows.find((q) => q.combo === 'pull')!;
    expect(r.cap!.tension.factored).toBeGreaterThan(r.cap!.tension.capacity);
    expect(pull.ratio).toBeLessThanOrEqual(1);
    expect(pull.ok).toBe(false);
    expect(r.combos.rows.find((q) => q.combo === '1.2D+1.6L')!.ok).toBe(true);
  });
});
