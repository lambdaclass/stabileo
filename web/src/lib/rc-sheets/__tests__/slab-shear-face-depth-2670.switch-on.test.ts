import { describe, it, expect } from 'vitest';
import { evaluateBeamSections } from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { makeFmt } from '../format';
import { meshArea } from '../bars';
import type { SlabDemand } from '../slab-row';
import type { SlabAdopted } from '../types';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const demand: SlabDemand = {
  key: 'A', name: 'A', level: 'N1', lx: 4, ly: 5, h: 0.15, bounds: { x0: 0, x1: 4, y0: 0, y1: 5, z: 3 },
  m: { bottomX: { value: 4 }, bottomY: { value: 3 }, topX: { value: 4 }, topY: { value: 3 } },
  q: { x: { value: 30 }, y: { value: 30 } },
};
const phiVc = (as: number, depth: number) => 0.75 * evaluateBeamSections([{ edition: '2025', fc: 25e6, fy: 420e6, b: 1, h: 0.15, d: depth, As: as * 1e-4, Ag: 0.15 }])![0]!.Vc / 1e3;
const own = (row: ReturnType<ReturnType<typeof rulesFor>['slabRow']>, a: SlabAdopted, dir: 'X' | 'Y') =>
  Math.min(...(['bottom', 'top'] as const).map((side) => `${side}${dir}` as const).filter((k) => meshArea(a[k]) > 0).map((k) => phiVc(meshArea(a[k]), row.faces[k].d)));

describe('a slab\'s one-way shear reads each tension face with its own steel and depth', () => {
  const rules = rulesFor('cirsoc201-2025');
  const cases: Array<[string, 'X' | 'Y', SlabAdopted]> = [
    ['X: thicker, sparser bottom bars', 'X', { bottomX: { dia: 12, spacing: 0.3 }, bottomY: { dia: 8, spacing: 0.2 }, topX: { dia: 8, spacing: 0.1 }, topY: { dia: 8, spacing: 0.2 } }],
    ['Y: thicker, sparser bottom bars', 'Y', { bottomX: { dia: 12, spacing: 0.3 }, bottomY: { dia: 12, spacing: 0.3 }, topX: { dia: 8, spacing: 0.2 }, topY: { dia: 8, spacing: 0.1 } }],
  ];
  for (const [name, dir, a] of cases) {
    it.skip(`known wrong result: #2670 ${name}`, () => {
      const row = rules.slabRow(demand, ctx, a, f);
      const bottom = `bottom${dir}` as const, top = `top${dir}` as const;
      expect(meshArea(a[bottom])).toBeLessThan(meshArea(a[top]));
      expect(row.faces[bottom].d).toBeLessThan(row.faces[top].d);
      const got = row.shear[dir === 'X' ? 'x' : 'y'].phiVc;
      expect(got).toBeCloseTo(own(row, a, dir), 9);
      expect(got).toBeLessThan(phiVc(meshArea(a[bottom]), row.faces[top].d) - 1e-6);
    });
  }

  it('keeps the capacity of a slab with the same bars on both faces', () => {
    const a: SlabAdopted = { bottomX: { dia: 10, spacing: 0.15 }, bottomY: { dia: 8, spacing: 0.2 }, topX: { dia: 10, spacing: 0.15 }, topY: { dia: 8, spacing: 0.2 } };
    const row = rules.slabRow(demand, ctx, a, f);
    expect(row.shear.x.phiVc).toBeCloseTo(phiVc(meshArea(a.topX), row.faces.topX.d), 9);
    expect(row.shear.y.phiVc).toBeCloseTo(phiVc(meshArea(a.topY), row.faces.topY.d), 9);
  });

  it('reads the bottom face alone when there are no top bars', () => {
    const a: SlabAdopted = { bottomX: { dia: 12, spacing: 0.3 }, bottomY: { dia: 8, spacing: 0.2 }, topX: { dia: 0, spacing: 0 }, topY: { dia: 0, spacing: 0 } };
    const row = rules.slabRow({ ...demand, m: { ...demand.m, topX: { value: 0 }, topY: { value: 0 } } }, ctx, a, f);
    expect(row.shear.x.phiVc).toBeCloseTo(phiVc(meshArea(a.bottomX), row.faces.bottomX.d), 9);
  });
});
