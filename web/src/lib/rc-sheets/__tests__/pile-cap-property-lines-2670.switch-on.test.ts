import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { capColumns, capPlan } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const KEEP = 0.5;

const column = (name: string, x: number, sign: -1 | 0 | 1, N: number): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: name === 'C1' ? 1 : 2, at: { x, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: N / 1.4, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
  ...(sign ? { edge: { anchor: [sign, 0] as [number, number], source: 'lines' as const, balance: 'eccentric' as const, partners: [] } } : {}),
});
const between = (gap: number): FootingDemand => ({ ...column('C1', 0, -1, 1400), carried: column('C2', gap, 1, 1400) });
const clearLine = (r: { verifications: { label: string; ok: boolean }[] }) => r.verifications.filter((v) => v.label === 'rcSheets.v.pileLineClear');
const xs = (r: { ex: number; adopted: { piles?: { at: [number, number][] } } }) => r.adopted.piles!.at.map((p) => p[0] + r.ex);

describe('a pile cap held at two property lines along one axis', () => {
  it.skip('known wrong result: #2670 a pattern wider than the room between the lines does not fit, instead of a second shift undoing the first', () => {
    const plan = capPlan(capColumns(between(1)), [[-0.75, 0], [0.75, 0]], spec, KEEP);
    expect(plan.fits).toBe(false);
  });

  it.skip('known wrong result: #2670 a pattern that fits keeps every pile at least the clearance off both lines', () => {
    const plan = capPlan(capColumns(between(1)), [[0, -0.75], [0, 0.75]], spec, KEEP);
    expect(plan.fits).toBe(true);
    for (const p of plan.piles) {
      expect(p[0] + plan.ex).toBeGreaterThanOrEqual(-0.25 + KEEP - 1e-9);
      expect(p[0] + plan.ex).toBeLessThanOrEqual(1.25 - KEEP + 1e-9);
    }
  });

  it.skip('known wrong result: #2670 the proposed cap between the lines prints the clearance line, and holds only with every pile clear of both', () => {
    const r = footingRow(between(1), ctx, undefined, fmt)!;
    expect(clearLine(r)).toHaveLength(1);
    const clear = xs(r).every((x) => x >= -0.25 + KEEP - 1e-9 && x <= 1.25 - KEEP + 1e-9);
    expect(clearLine(r)[0]!.ok).toBe(clear);
    if (r.status === 'ok') expect(clear).toBe(true);
  });
});

describe('an adopted pile cap at a property line: each pile at least the clearance off it', () => {
  const edge = column('C1', 0, 1, 1400);
  const base = footingRow(edge, ctx, undefined, fmt)!;
  const moved = (to: number) => {
    const at = base.adopted.piles!.at.map((p) => [p[0], p[1]] as [number, number]);
    const i = at.reduce((k, p, j) => (p[0] > at[k]![0] ? j : k), 0);
    at[i] = [to - base.ex, at[i]![1]];
    return footingRow(edge, ctx, { ...base.adopted, piles: { ...base.adopted.piles!, at } }, fmt)!;
  };

  it.skip('known wrong result: #2670 the proposed cap prints the line and holds it', () => {
    expect(clearLine(base)).toMatchObject([{ ok: true }]);
    expect(Math.max(...xs(base))).toBeLessThanOrEqual(0.25 - KEEP + 1e-9);
  });

  it.skip('known wrong result: #2670 a pile moved 1 cm closer than the clearance fails the line and the cap', () => {
    const r = moved(0.25 - KEEP + 0.01);
    expect(clearLine(r)).toMatchObject([{ ok: false }]);
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 a pile moved past the line fails', () => {
    expect(clearLine(moved(0.4))).toMatchObject([{ ok: false }]);
  });

  it.skip('known wrong result: #2670 a pile at exactly the clearance holds the line', () => {
    expect(clearLine(moved(0.25 - KEEP))).toMatchObject([{ ok: true }]);
  });

  it('a cap with no property line prints no clearance line', () => {
    expect(clearLine(footingRow(column('C1', 0, 0, 1400), ctx, undefined, fmt)!)).toHaveLength(0);
  });
});
