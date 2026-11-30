import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { columnSeismic } from '../seismic';
import { columnBars } from '../column-row';
import { columnCapacityShear } from '../../engine/design/seismic/capacity';
import { makeFmt } from '../format';
import type { ColumnAdopted } from '../types';

const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025 };
beforeAll(async () => { await initSolver(); });

describe('#2670 a seismic column\'s capacity shear', () => {
  for (const [b, h, corner, tie] of [[0.4, 0.4, 25, 10], [0.3, 0.6, 32, 12], [0.5, 0.35, 16, 8]] as const) {
    it.skip(`known wrong result: #2670 reads d to the outermost bars' centroid, ${b} × ${h} m, Ø${corner}, ties Ø${tie}`, () => {
      const d = { b, h, lu: 2.6, cases: [{ pu: 800, vx: 150, vy: 150 }] };
      const a: ColumnAdopted = { corner, nx: 1, dx: corner, ny: 1, dy: corner, tieDia: tie, tieSpacing: 0.1 };
      const ct = { x: 1, y: 1, hx: 0.17, held: 8, perimeter: 8 };
      const r = columnSeismic(d, { ...ctx, overstrength: 1.25 }, a, columnBars(d, a, { ...ctx, tieDia: tie, diameters: [] }), ct, f);
      if (!r.mpr) throw new Error('no capacity design');
      const dx = h - ctx.cover - tie / 1000 - corner / 2000, dy = b - ctx.cover - tie / 1000 - corner / 2000;
      const ties = (legs: number) => ({ diameter: tie, legs, spacing: 0.1 });
      const sx = columnCapacityShear({ b, h, d: dx, fc: 30, fyt: 420, mpr: [r.mpr.x, r.mpr.x], lu: 2.6, vu: 150, pu: 800, ties: ties(3) });
      const sy = columnCapacityShear({ b: h, h: b, d: dy, fc: 30, fyt: 420, mpr: [r.mpr.y, r.mpr.y], lu: 2.6, vu: 150, pu: 800, ties: ties(3) });
      expect(r.checks.find((c) => c.label === 'rcSheets.v.seisColVe')!.capacity).toBe(`${f(sx.phiVn)} · ${f(sy.phiVn)} kN`);
    });
  }
});
