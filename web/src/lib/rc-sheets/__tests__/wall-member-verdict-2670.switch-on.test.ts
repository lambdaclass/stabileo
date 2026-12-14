import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { wallRow, type WallDemand } from '../wall-row';
import { wallInPlane, wallOutOfPlane } from '../wall-member';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';

const f = makeFmt(',');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [8, 10, 12, 16, 20, 25] };
const mesh: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const base = { length: 3, thickness: 0.2, cover: ctx.cover, fc: 30, fy: 420 };
const demand = (k: Partial<WallDemand['combos'][number]>): WallDemand => ({
  key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: 0.2,
  combos: [{ combo: 'U', pu: 400, mu: 0, vu: 50, muV: 0, muH: 0, ...k }],
});
const line = (r: ReturnType<typeof wallRow>, label: string) => r.verifications.find((v) => v.label === label)!;

beforeAll(async () => { await initSolver(); });

describe('#2670 the wall row takes each member check\'s own verdict', () => {
  it('an in-plane moment 5e-7 over φMn fails the member and the row alike', () => {
    const phiMn = wallInPlane({ ...base, pu: 400, mu: 1, r: mesh }).phiMn;
    const mu = phiMn * (1 + 5e-7);
    const member = wallInPlane({ ...base, pu: 400, mu, r: mesh });
    expect(member.ok).toBe(false);
    const r = wallRow(demand({ mu }), ctx, mesh, f);
    expect(line(r, 'rcSheets.v.wallPM').ok).toBe(false);
    expect(r.combos.rows[0]!.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('a moment just under φMn passes both', () => {
    const phiMn = wallInPlane({ ...base, pu: 400, mu: 1, r: mesh }).phiMn;
    const r = wallRow(demand({ mu: phiMn * (1 - 1e-6) }), ctx, mesh, f);
    expect(line(r, 'rcSheets.v.wallPM').ok).toBe(true);
    expect(r.combos.rows[0]!.ok).toBe(true);
  });

  it('a horizontal out-of-plane moment the first mesh cannot carry grows the horizontals until it holds', () => {
    const muH = 1.5 / wallOutOfPlane({ ...base, pu: 400, mu: 0, muV: 0, muH: 1, r: { ...mesh, curtains: 1 } }).find((x) => x.category === 'Out-of-plane (horizontal bars)')!.utilization;
    const r = wallRow(demand({ muH }), ctx, undefined, f);
    expect(r.proposed.curtains).toBe(1);
    expect(r.proposed.horizontal.diameter ** 2 / r.proposed.horizontal.spacing).toBeGreaterThan(10 ** 2 / 0.2);
    const held = wallOutOfPlane({ ...base, pu: 400, mu: 0, muV: 0, muH, r: r.proposed });
    expect(held.every((x) => x.ok)).toBe(true);
    expect(line(r, 'rcSheets.v.wallOut').ok).toBe(true);
  });
});
