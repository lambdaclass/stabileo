import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };

const column = (name: string, x: number, side: number, N: number): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: x + 1, at: { x, y: 0, z: 0 }, column: { b: side, h: side },
  service: { combo: 'D + L', N: N / 1.4, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
});
const lines = (r: { verifications: { label: string; ok: boolean; clause?: string; demand?: string; capacity?: string }[] }, label: string) => r.verifications.filter((v) => v.label === label);
const columnBearing = (side: number) => 0.65 * 0.85 * 30 * side * side * 1000;

describe('a pile cap\'s column dowels (§16.3.4.1)', () => {
  const single = footingRow(column('C1', 0, 0.5, 1400), ctx, undefined, fmt)!;

  it('a proposed cap shows its dowel line and holds it', () => {
    expect(single.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(single.cap!.stm ? ['rcSheets.u.capStmStrut', 'rcSheets.u.capTie'] : ['rcSheets.u.capTie']);
    expect(lines(single, 'rcSheets.v.footDowelArea')).toMatchObject([{ ok: true }]);
  });

  it('an adopted cap with no dowels under its column fails the dowel line instead of leaving it out', () => {
    const { dowels: _, ...bare } = single.adopted;
    const r = footingRow(column('C1', 0, 0.5, 1400), ctx, bare, fmt)!;
    expect(lines(r, 'rcSheets.v.footDowelArea')).toMatchObject([{ ok: false }]);
    expect(r.status).toBe('fail');
  });
});

describe('a combined pile cap\'s bearing and dowels at each column (§22.8, §16.3.4.1)', () => {
  const pair = (N2: number) => footingRow({ ...column('C1', 0, 0.5, 1400), carried: column('C2', 1.8, 0.2, N2) }, ctx, undefined, fmt)!;

  it('reads bearing under both columns, each with its own load', () => {
    const r = pair(600);
    const b = lines(r, 'rcSheets.v.footBearingStrength');
    expect(b).toHaveLength(2);
    expect(b[0]!.clause).toContain('C1');
    expect(b[1]!.clause).toContain('C2');
    expect(b[1]!.demand).toBe(`${fmt(600, 1)} kN`);
    expect(lines(r, 'rcSheets.v.footDowelArea')).toHaveLength(2);
  });

  it('the second column under its bearing strength holds bearing and its minimum dowels', () => {
    expect(600).toBeLessThan(columnBearing(0.2));
    const r = pair(600);
    expect(lines(r, 'rcSheets.v.footBearingStrength')[1]!.ok).toBe(true);
    expect(lines(r, 'rcSheets.v.footDowelArea')[1]!.ok).toBe(true);
  });

  it('the second column past its bearing strength, on its minimum dowels, fails', () => {
    expect(900).toBeGreaterThan(columnBearing(0.2));
    const r = pair(900);
    expect(lines(r, 'rcSheets.v.footBearingStrength')[1]!.capacity).toBe(`${fmt(columnBearing(0.2), 1)} kN`);
    expect(lines(r, 'rcSheets.v.footDowelArea')[1]!.ok).toBe(false);
    expect(lines(r, 'rcSheets.v.footBearingStrength')[1]!.ok).toBe(false);
    expect(r.status).toBe('fail');
  });
});
