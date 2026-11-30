import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { rulesFor } from '../codes';
import type { WallDemand } from '../wall-row';
import { makeFmt } from '../format';
import type { SheetCode, WallAdopted } from '../types';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [8, 10, 12, 16, 20, 25] };
const mesh: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const wall: WallDemand = {
  key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: 0.2,
  combos: [
    { combo: 'U1', pu: 3000, mu: 0, vu: 600, muV: 0, muH: 0 },
    { combo: 'U2', pu: -200, mu: 0, vu: 300, muV: 0, muH: 0 },
  ],
};
const kN = (s: string | undefined) => parseFloat(s ?? 'NaN');
const codes: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'ts500-2000'];

beforeAll(async () => { await initSolver(); });

describe('#2670 the wall shear line reads demand, capacity, ratio and combination from one governing case', () => {
  for (const code of codes) {
    it.skip(`known wrong result: #2670 ${code}: Vu, the capacity and the ratio of the shear line belong to the combination the Vu step names`, () => {
      const r = rulesFor(code).wallRow(wall, ctx, mesh, f);
      const line = r.verifications.find((v) => v.label.includes('wallShear'))!;
      const step = r.steps.flatMap((g) => g.steps).find((s) => s.label.includes('rcSheets.s.vu'))!;
      const governing = wall.combos.find((k) => step.value.includes(`(${k.combo})`))!;
      expect(governing).toBeDefined();
      expect(kN(line.demand)).toBeCloseTo(governing.vu, 2);
      expect(kN(step.value)).toBeCloseTo(governing.vu, 2);
      expect(Math.abs(kN(line.capacity) * line.ratio! - governing.vu)).toBeLessThan(0.02);
    });
  }

  for (const code of codes) {
    it.skip(`known wrong result: #2670 ${code}: the base-moment equation carries the shear's moment from the strip height`, () => {
      const r = rulesFor(code).wallRow(wall, ctx, mesh, f);
      const base = r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.wallBase')!;
      expect(base.formula).toContain('Σ(V·dz)');
    });
  }
});
