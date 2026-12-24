import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { capColumns, capPlan, capStrut } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand = (N: number, over: Partial<FootingDemand> = {}): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec, ...over,
});
const four: Array<[number, number]> = [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]];
const cap = { fc: 30, d: 1, z: 0.9, B: 3.6, L: 3.6, D: 0.6, piles: four, col: { x: 0, y: 0, b: 0.6, h: 0.6 }, area: 0.36, phi: 0.75 };
const theta = Math.atan2(0.9, Math.hypot(0.9, 0.9)), sin2 = Math.sin(theta) ** 2;

describe('the struts of a deep cap against hand calculations (§13.4.6.6, §23.4)', () => {
  it('reads the column end N/(Ac·sin²θ) against φ·0,85·βc·βs·f\'c, βs 0,75 where eq. (23.4.4) holds', () => {
    const s = capStrut({ ...cap, combos: [{ N: 2000, R: [500, 500, 500, 500] }] });
    expect(1000).toBeLessThan(0.75 * 0.42 * Math.tan(theta) * Math.sqrt(2 / 5) * Math.sqrt(30) * 3.6 * 1 * 1000);
    expect(s).toMatchObject({ at: 'column', betaS: 0.75, betaC: 2 });
    expect(s.stress).toBeCloseTo(2000 / (0.36 * sin2) / 1000, 9);
    expect(s.capacity).toBeCloseTo(0.75 * 0.85 * 2 * 0.75 * 30, 9);
    expect(s.theta).toBeCloseTo((theta * 180) / Math.PI, 9);
  });

  it('falls to βs = 0,40 where the diagonal tension of eq. (23.4.4) does not hold', () => {
    const s = capStrut({ ...cap, combos: [{ N: 8000, R: [2000, 2000, 2000, 2000] }] });
    expect(4000).toBeGreaterThan(0.75 * 0.42 * Math.tan(theta) * Math.sqrt(2 / 5) * Math.sqrt(30) * 3.6 * 1 * 1000);
    expect(s.betaS).toBe(0.4);
    expect(s.stress).toBeGreaterThan(s.capacity);
  });

  it('counts no confinement where the bearing reaches the edge of the cap', () => {
    const s = capStrut({ ...cap, col: { ...cap.col, x: 1.5 }, piles: [[0.9, 0]], combos: [{ N: 500, R: [500] }] });
    expect(s.at).toBe('column');
    expect(s.betaC).toBeCloseTo(1, 9);
  });

  it('reads the pile end where one pile takes more than its share', () => {
    const s = capStrut({ ...cap, D: 0.3, combos: [{ N: 1000, R: [900, 40, 30, 30] }] });
    expect(s.at).toBe('pile');
    expect(s.stress).toBeCloseTo(900 / ((Math.PI * 0.09) / 4 * sin2) / 1000, 9);
  });
});

describe.each(['cirsoc201-2025', 'aci318-19'] as const)('a %s deep pile cap', (code) => {
  it('carries its strut line, which fails with the cap when the concrete is too weak for it', () => {
    const r = rulesFor(code).footingRow(demand(700), ctx, undefined, fmt);
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.capStmStrut')!;
    expect(line).toMatchObject({ ok: true, clause: '§13.4.6.6, §23.4.3' });
    const weak = rulesFor(code).footingRow(demand(700), { ...ctx, fc: 6 }, r.adopted, fmt);
    expect(weak.verifications.find((v) => v.label === 'rcSheets.v.capStmStrut')!.ok).toBe(false);
    expect(weak.status).toBe('fail');
  });

  it('asks for no tie to another cap where there is none, and still asks where there is', () => {
    const alone = rulesFor(code).footingRow(demand(700, { lone: true }), ctx, undefined, fmt);
    expect(alone.verifications.filter((v) => !v.ok)).toEqual([]);
    expect(alone.status).toBe('ok');
    const among = rulesFor(code).footingRow(demand(700), ctx, undefined, fmt);
    expect(among.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(['rcSheets.u.capTie']);
  });
});

describe('a cap that keeps at least the model\'s size', () => {
  const edge = (sign: -1 | 0 | 1) => demand(1400, sign ? { edge: { anchor: [sign, 0], source: 'lines', balance: 'eccentric', partners: [] } } : {});
  const plan = (sign: -1 | 0 | 1) => capPlan(capColumns(edge(sign)), [[0, -0.75], [0, 0.75]], spec, 0.5, 0, { B: 4, L: 4 });

  it('grows away from the property line that holds it, and its piles stay where they were', () => {
    for (const sign of [-1, 1] as const) {
      const free = capPlan(capColumns(edge(sign)), [[0, -0.75], [0, 0.75]], spec, 0.5), p = plan(sign);
      expect([p.B, p.L]).toEqual([4, 4]);
      expect(p.ex + (sign * p.B) / 2).toBeCloseTo(sign * 0.25, 6);
      p.piles.forEach((q, i) => {
        expect(q[0] + p.ex).toBeCloseTo(free.piles[i]![0] + free.ex, 6);
        expect(q[1] + p.ey).toBeCloseTo(free.piles[i]![1] + free.ey, 6);
      });
    }
  });

  it('grows evenly where nothing holds it', () => {
    expect(plan(0)).toMatchObject({ B: 4, L: 4, ex: 0, ey: 0 });
  });

  it('is proposed inside the line', () => {
    const d = { ...demand(600, { edge: edge(1).edge! }), footing: { id: 1, name: 'C1', B: 4, L: 3, h: 0.6, ex: 0, ey: 0, cover: 0.055, founding: -0.6, piles: { diameter: 0.5, length: 12, spacing: 1.5, at: [[0, 0]] as Array<[number, number]> } } };
    const r = rulesFor('cirsoc201-2025').footingRow(d, { ...ctx, sizing: 'minimum' }, undefined, fmt)!;
    expect(r.adopted.piles!.at.length).toBeGreaterThan(1);
    expect(r.B).toBeGreaterThanOrEqual(4);
    expect(r.ex + r.B / 2).toBeLessThanOrEqual(0.25 + 1e-6);
  });
});
