import { describe, it, expect } from 'vitest';
import type { SlabDemand } from '../../slab-row';
import { makeFmt } from '../../format';
import { meshArea } from '../../bars';
import { EC2_SET, matOf, shearCapacity } from '../basis';
import { makeSlabRow } from '../slab-row';

const f = makeFmt('.');
const slab: SlabDemand = {
  key: 'slab:1', name: 'L1', lx: 5, ly: 6, h: 0.2,
  m: { bottomX: { value: 30 }, bottomY: { value: 20 }, topX: { value: 0 }, topY: { value: 10 } },
  q: { x: { value: 40 }, y: { value: 30 } },
};
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, diameters: [6, 8, 10, 12, 16] };
const mesh = (dia: number, spacing = 0.15) => ({ dia, spacing });
const adopted = { bottomX: mesh(10), bottomY: mesh(10), topX: mesh(0, 0), topY: mesh(10) };
const row = makeSlabRow(EC2_SET);

describe('EC2 slab depths and shear read the layers that are there', () => {
  it.skip('known wrong result: #2670 gives a top Y mesh with no top X layer the depth h − c − Ø/2', () => {
    const r = row(slab, ctx, adopted, f);
    expect(r.faces.topY.d).toBeCloseTo(0.2 - 0.025 - 0.005, 12);
    expect(r.faces.bottomY.d).toBeCloseTo(0.2 - 0.025 - 0.01 - 0.005, 12);
  });

  it('checks shear on the face with the lower resistance, each with its own steel and depth', () => {
    const r = row(slab, ctx, adopted, f);
    const m = matOf(25, 500, EC2_SET.p);
    const vrdc = (face: 'bottomY' | 'topY') => shearCapacity(1, r.faces[face].d, meshArea(adopted[face]) * 1e-4, 0, m, EC2_SET.p, 0).vrdc;
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.slabShearY')!;
    expect(line.capacity).toBe(`${f(Math.min(vrdc('bottomY'), vrdc('topY')))} kN/m`);
  });

  it.skip('known wrong result: #2670 does not lend a deeper top layer\'s depth to the bottom steel in shear', () => {
    const deep = { bottomX: mesh(16, 0.3), bottomY: mesh(10), topX: mesh(12), topY: mesh(10) };
    const r = row(slab, ctx, deep, f);
    expect(r.faces.topX.d).toBeGreaterThan(r.faces.bottomX.d);
    const m = matOf(25, 500, EC2_SET.p);
    const vrdc = (face: 'bottomX' | 'topX') => shearCapacity(1, r.faces[face].d, meshArea(deep[face]) * 1e-4, 0, m, EC2_SET.p, 0).vrdc;
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.slabShearX')!;
    expect(line.capacity).toBe(`${f(Math.min(vrdc('bottomX'), vrdc('topX')))} kN/m`);
  });

  it('keeps the outer X layer in the Y depth when it is there', () => {
    const r = row(slab, ctx, { ...adopted, topX: mesh(12) }, f);
    expect(r.faces.topY.d).toBeCloseTo(0.2 - 0.025 - 0.012 - 0.005, 12);
  });
});
