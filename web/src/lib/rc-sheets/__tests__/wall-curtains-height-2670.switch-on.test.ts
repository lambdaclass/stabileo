import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { wallRow, type WallDemand } from '../wall-row';
import { wallSeismic } from '../wall-seismic';
import { makeFmt } from '../format';

const f = makeFmt(',');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const mesh = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 1 as const };
const storey: WallDemand = { key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 300, mu: 200, vu: 50, muV: 0, muH: 0 }] };
const curtainLine = (s: ReturnType<typeof wallSeismic>) => s.checks.find((v) => v.label === 'rcSheets.v.wallSeisCurtains')!;

beforeAll(async () => { await initSolver(); });

describe('#2670 the two-curtain trigger of §18.10.2.2 reads hw/lw from the whole wall', () => {
  it.skip('known wrong result: #2670 a 3 m storey of a 9 m wall 3 m long asks two curtains, since hw/lw = 3', () => {
    const s = wallSeismic(storey, { ...ctx, wallHeight: 9 }, mesh, [0.2], f);
    expect(s.twoCurtains).toBe(true);
    expect(curtainLine(s).ok).toBe(false);
  });

  it.skip('known wrong result: #2670 the row proposes two curtains for that storey', () => {
    const r = wallRow(storey, { ...ctx, seismic: { overstrength: 1.25 }, wallHeight: 9 }, undefined, f);
    expect(r.req.curtains).toBe(2);
    expect(r.proposed.curtains).toBe(2);
  });

  it.skip('known wrong result: #2670 hw/lw = 2 exactly asks two curtains, just under it does not', () => {
    expect(wallSeismic(storey, { ...ctx, wallHeight: 6 }, mesh, [0.2], f).twoCurtains).toBe(true);
    expect(wallSeismic(storey, { ...ctx, wallHeight: 5.99 }, mesh, [0.2], f).twoCurtains).toBe(false);
  });

  it('a lone 3 m storey 3 m long with low shear keeps one curtain', () => {
    const s = wallSeismic(storey, ctx, mesh, [0.2], f);
    expect(s.twoCurtains).toBe(false);
    expect(curtainLine(s).ok).toBe(true);
    expect(wallRow(storey, { ...ctx, seismic: { overstrength: 1.25 } }, undefined, f).req.curtains).toBe(1);
  });
});
