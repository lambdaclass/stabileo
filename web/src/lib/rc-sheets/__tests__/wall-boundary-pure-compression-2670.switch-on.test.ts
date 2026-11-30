import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { wallRow, type WallDemand } from '../wall-row';
import { makeFmt } from '../format';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25], seismic: { overstrength: 1.25 } };
const wall = (combos: WallDemand['combos']): WallDemand => ({ key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: 0.25, combos });
const squash = { combo: 'U1', pu: 5000, mu: 0, vu: 50, muV: 0, muH: 0 };
const line = (r: ReturnType<typeof wallRow>, label: string) => r.verifications.find((v) => v.label === label);

beforeAll(async () => { await initSolver(); });

describe('#2670 a wall whose special boundary comes from pure compression confines its whole length', () => {
  it.skip('known wrong result: #2670 Pu/Ag ≥ 0.2·f\'c with no moment has its neutral axis outside the section, not missing', () => {
    const r = wallRow(wall([squash]), ctx, undefined, f);
    expect(r.seismic!.sigma).toBeCloseTo(5000 / 0.75 / 1000, 9);
    expect(r.seismic!.special).toBe(true);
    expect(line(r, 'rcSheets.v.wallSpecialBoundary')!.ok).toBe(true);
    expect(line(r, 'rcSheets.v.wallSpecialBoundary')!.capacity).not.toContain('c —');
    expect(r.seismic!.boundaryLength).toBeCloseTo(1.5, 9);
  });

  it.skip('known wrong result: #2670 a bending combination with a short neutral axis does not shorten the extent the squash combination asks', () => {
    const r = wallRow(wall([squash, { combo: 'U2', pu: 300, mu: 300, vu: 50, muV: 0, muH: 0 }]), ctx, undefined, f);
    expect(r.seismic!.special).toBe(true);
    expect(r.seismic!.boundaryLength).toBeCloseTo(1.5, 9);
  });

  it('a wall under 0.2·f\'c in pure compression has no special boundary', () => {
    const r = wallRow(wall([{ ...squash, pu: 3000 }]), ctx, undefined, f);
    expect(r.seismic!.special).toBe(false);
    expect(line(r, 'rcSheets.v.wallSpecialBoundary')).toBeUndefined();
  });
});
