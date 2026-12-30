import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import { wallJointCheck, wallMinClear, withWallJoint, type WallJoint } from '../wall-joint';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const plan = { x1: 0, y1: 0, x2: 2.5, y2: 0 };
const combos = [{ combo: 'U', pu: 400, mu: 30, vu: 40, muV: 1, muH: 1 }];
const storey = (key: string, z: number): WallDemand => ({ key, name: key, length: 2.5, height: 3, thickness: 0.2, plan, z, combos });
const mesh = (s: number): WallAdopted => ({ vertical: { diameter: 10, spacing: s }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 });

function pair(below: number, above: number) {
  const lo = wallRow(storey('wall:1:0', 0), ctx, mesh(below), f), hi = wallRow(storey('wall:2:0', 3), ctx, mesh(above), f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, rows };
}

const roomy: WallJoint = { bars: [], dowels: [], unlapped: 0, overlap: false, crank: 0.01, tightest: { clear: 0.1, least: 0.025 } };

describe('#2670 a TS 500 wall joint is held to TS 500\'s own clear spacing', () => {
  it('9.5.2: no less than 25 mm nor the thicker bar, the laps included', () => {
    expect(wallMinClear('ts500-2000', 10)).toBe(0.025);
    expect(wallMinClear('ts500-2000', 32)).toBe(0.032);
    expect(wallJointCheck(roomy, 'ts500-2000', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, demand: '100.0 mm', capacity: '≥ 25.0 mm' });
    expect(wallJointCheck(roomy, 'ts500-2000', f).clause).toContain('9.5.2');
    expect(wallJointCheck({ ...roomy, tightest: { clear: 0.02, least: 0.025 } }, 'ts500-2000', f).ok).toBe(false);
  });

  it('through the sheet rows: a joint whose bars stand clear holds, and one left with no bar to lap fails', () => {
    const { lo, rows } = pair(0.15, 0.325);
    const joint = (r: WallRow) => r.verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!;
    expect(joint(withWallJoint(lo, rows, 'ts500-2000', f)).ok).toBe(true);
    expect(wallJointCheck({ ...roomy, unlapped: 2 }, 'ts500-2000', f).ok).toBe(false);
  });

  it('CIRSOC, ACI and EC2 keep their cited clearance checks', () => {
    expect(wallJointCheck(roomy, 'cirsoc201-2025', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '§25.2.1, §25.5.1', capacity: '≥ 25.0 mm' });
    expect(wallJointCheck(roomy, 'aci318-19', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '§25.2.1, §25.5.1' });
    expect(wallJointCheck(roomy, 'en1992-1-1', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '8.2(2), 8.7.2' });
    const { lo, rows } = pair(0.15, 0.325);
    expect(withWallJoint(lo, rows, 'cirsoc201-2025', f).verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!.ok).toBe(true);
  });
});
