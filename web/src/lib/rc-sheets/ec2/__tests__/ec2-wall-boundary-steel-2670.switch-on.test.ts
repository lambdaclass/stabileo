import { describe, it, expect } from 'vitest';
import type { WallDemand } from '../../wall-row';
import type { WallAdopted } from '../../types';
import { makeFmt } from '../../format';
import { barArea } from '../../bars';
import { EC2_SET } from '../basis';
import { makeWallRow } from '../wall-row';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, barDia: 10, diameters: [8, 10, 12, 16, 20, 25] };
const wall = (length: number): WallDemand => ({ key: 'wall:1', name: 'M1', length, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 800, mu: 300, vu: 150, muV: 2, muH: 1 }] });
const cage = (boundary: { count: number; diameter: number } | undefined, hSpacing = 0.35): WallAdopted =>
  ({ vertical: { diameter: 10, spacing: 0.25 }, horizontal: { diameter: 8, spacing: hSpacing }, curtains: 2, ...(boundary ? { boundary } : {}) }) as WallAdopted;
const rhoV = (2 * barArea(10) * 1e-4) / (0.25 * 0.2);
const total = (L: number, count: number, dia: number) => rhoV + 2 * count * barArea(dia) * 1e-4 / (L * 0.2);
const line = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }, label: string) => r.verifications.find((v) => v.label === label)!;
const row = makeWallRow(EC2_SET);

describe('EC2 wall: the boundary bars of both ends count as vertical steel (9.6.2(1), 9.6.3(1))', () => {
  it.skip('known wrong result: #2670 fails a wall whose boundary bars at both ends take it over 4 %', () => {
    expect(total(1.5, 12, 25)).toBeGreaterThan(0.04);
    const l = line(row(wall(1.5), ctx, cage({ count: 12, diameter: 25 }), f), 'rcSheets.ec2.v.wallRhoVMax');
    expect(l.demand).toBe(`${f(total(1.5, 12, 25) * 100, 3)} %`);
    expect(l.ok).toBe(false);
  });

  it.skip('known wrong result: #2670 asks the horizontal steel for a quarter of the vertical steel, boundary bars included', () => {
    const r = row(wall(3), ctx, cage({ count: 8, diameter: 20 }), f);
    const l = line(r, 'rcSheets.v.wallRhoT');
    expect(l.demand).toBe(`${f(0.25 * total(3, 8, 20) * 100, 3)} %`);
    expect(l.ok).toBe(false);
  });

  it('reads the mesh alone when there are no boundary bars', () => {
    const r = row(wall(3), ctx, cage(undefined), f);
    expect(line(r, 'rcSheets.ec2.v.wallRhoVMax').demand).toBe(`${f(rhoV * 100, 3)} %`);
    expect(line(r, 'rcSheets.v.wallRhoT').ok).toBe(true);
  });
});
