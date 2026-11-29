import { describe, it, expect } from 'vitest';
import type { ColumnDemand } from '../../column-row';
import type { WallDemand } from '../../wall-row';
import { makeFmt } from '../../format';
import { barArea } from '../../bars';
import { EC2_SET } from '../basis';
import { makeColumnRow } from '../column-row';
import { makeWallRow } from '../wall-row';

const f = makeFmt('.');
type Lines = { verifications: Array<{ label: string; ok: boolean; capacity?: string }> };
const line = (r: Lines, label: string) => r.verifications.find((v) => v.label === label)!;
const step = (r: { steps: Array<{ steps: Array<{ label: string; value?: string }> }> }, label: string) => r.steps.flatMap((g) => g.steps).find((s) => s.label === label)!.value!;

describe('EC2 wall shear reads the signed axial stress (6.2.2(1))', () => {
  const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, barDia: 10, diameters: [8, 10, 12, 16] };
  const adopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 as const };
  const wall = (pu: number): WallDemand => ({ key: 'wall:1', name: 'M1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu, mu: 0, vu: 100, muV: 0, muH: 0 }] });
  const vc = 0.12 * (1 + Math.sqrt(200 / 2400)) * (100 * ((2 * barArea(10) * 1e-4 / 0.2 / 0.2) * 0.2 * 1.5 / (0.2 * 2.4)) * 25) ** (1 / 3);

  it.skip('known wrong result: #2670 a wall in tension has no concrete shear resistance left and needs shear steel', () => {
    const r = makeWallRow(EC2_SET)(wall(-1500), ctx, adopted, f);
    expect(vc - 0.15 * 2.5).toBeLessThan(0);
    expect(step(r, 'rcSheets.ec2.s.vrdc')).toBe(`${f(0)} kN`);
    expect(step(r, 'rcSheets.ec2.s.wallRhoTReq')).toBe(`${f((100 / (0.9 * 2.4 * (500 / 1.15) * 1000 * 2.5) / 0.2) * 100, 3)} % (cotθ = ${f(2.5, 2)})`);
  });

  it.skip('known wrong result: #2670 without axial force VRd,c = vRd,c·bw·d and no shear steel is asked for', () => {
    const r = makeWallRow(EC2_SET)(wall(0), ctx, adopted, f);
    expect(step(r, 'rcSheets.ec2.s.vrdc')).toBe(`${f(vc * 0.2 * 2.4 * 1000)} kN`);
    expect(step(r, 'rcSheets.ec2.s.wallRhoTReq')).toBe(`${f(0, 3)} % (cotθ = ${f(2.5, 2)})`);
  });

  it.skip('known wrong result: #2670 compression still adds k1·σcp', () => {
    const r = makeWallRow(EC2_SET)(wall(1500), ctx, adopted, f);
    expect(step(r, 'rcSheets.ec2.s.vrdc')).toBe(`${f((vc + 0.15 * 2.5) * 0.2 * 2.4 * 1000)} kN`);
  });

  it.skip('known wrong result: #2670 the shear steel of the governing tension combination is kept when a compression combination has more shear', () => {
    const d: WallDemand = { ...wall(0), combos: [{ combo: 'C', pu: 1500, mu: 0, vu: 120, muV: 0, muH: 0 }, { combo: 'T', pu: -1500, mu: 0, vu: 100, muV: 0, muH: 0 }] };
    const r = makeWallRow(EC2_SET)(d, ctx, adopted, f);
    expect(step(r, 'rcSheets.ec2.s.vrdc')).toBe(`${f(0)} kN`);
    expect(step(r, 'rcSheets.ec2.s.wallRhoTReq')).toBe(`${f((100 / (0.9 * 2.4 * (500 / 1.15) * 1000 * 2.5) / 0.2) * 100, 3)} % (cotθ = ${f(2.5, 2)})`);
  });
});

describe('EC2 column shear reads the signed axial stress (6.2.2(1))', () => {
  const ctx = { mat: { fc: 50, fy: 500 }, cover: 0.03, tieDia: 6, diameters: [6, 8, 10, 12, 16, 20, 25] };
  const adopted = { corner: 25, nx: 4, dx: 25, ny: 0, dy: 25, tieDia: 6, tieSpacing: 0.3 };
  const col = (pu: number, vx: number): ColumnDemand => ({
    key: 'column:1:0', name: 'C1', b: 0.6, h: 0.3, length: 3, lu: 2.6, psiTop: 1, psiBot: 1,
    cases: [{ combo: 'U', pu, puMin: pu, puD: 0, mxTop: 0, mxBot: 0, myTop: 0, myBot: 0, vx, vy: 0 }],
  });
  const capacity = (pu: number) => parseFloat(line(makeColumnRow(EC2_SET)(col(pu, 120), ctx, adopted, f), 'rcSheets.v.shearX').capacity!);

  it.skip('known wrong result: #2670 tension lowers the shear resistance below the one at zero axial force, compression raises it', () => {
    expect(capacity(-900)).toBeLessThan(capacity(0) - 1);
    expect(capacity(900)).toBeGreaterThan(capacity(0) + 1);
  });

  it.skip('known wrong result: #2670 a shear the zero-axial resistance carries fails under tension', () => {
    expect(capacity(0)).toBeGreaterThan(120);
    expect(line(makeColumnRow(EC2_SET)(col(0, 120), ctx, adopted, f), 'rcSheets.v.shearX').ok).toBe(true);
    expect(line(makeColumnRow(EC2_SET)(col(-900, 120), ctx, adopted, f), 'rcSheets.v.shearX').ok).toBe(false);
  });
});
