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
  const cases = [
    { b: 0.4, h: 0.4, corner: 25, tie: 10, ry: (2 * 0.15030 + 0.15250) / 3, rx: (2 * 0.15030 + 0.15250) / 3 },
    { b: 0.3, h: 0.6, corner: 32, tie: 12, ry: (2 * 0.244657 + 0.247) / 3, rx: (2 * 0.094657 + 0.089) / 3 },
    { b: 0.5, h: 0.35, corner: 16, tie: 8, ry: (2 * 0.131657 + 0.126) / 3, rx: (2 * 0.206657 + 0.209) / 3 },
  ] as const;
  for (const { b, h, corner, tie, rx, ry } of cases) {
    it(`reads d to the centroid of its outer row of bars, ${b} × ${h} m, Ø${corner}, ties Ø${tie}`, () => {
      const d = { b, h, lu: 2.6, cases: [{ pu: 800, vx: 150, vy: 150 }] };
      const a: ColumnAdopted = { corner, nx: 1, dx: corner, ny: 1, dy: corner, tieDia: tie, tieSpacing: 0.1 };
      const ct = { x: 1, y: 1, hx: 0.17, held: 8, perimeter: 8 };
      const r = columnSeismic(d, { ...ctx, overstrength: 1.25 }, a, columnBars(d, a, { ...ctx, tieDia: tie, diameters: [] }), ct, f);
      if (!r.mpr) throw new Error('no capacity design');
      const dx = h / 2 + ry, dy = b / 2 + rx;
      const ties = (legs: number) => ({ diameter: tie, legs, spacing: 0.1 });
      const sx = columnCapacityShear({ b, h, d: dx, fc: 30, fyt: 420, mpr: [r.mpr.x, r.mpr.x], lu: 2.6, vu: 150, pu: 800, ties: ties(3) });
      const sy = columnCapacityShear({ b: h, h: b, d: dy, fc: 30, fyt: 420, mpr: [r.mpr.y, r.mpr.y], lu: 2.6, vu: 150, pu: 800, ties: ties(3) });
      const [cx, cy] = r.checks.find((c) => c.label === 'rcSheets.v.seisColVe')!.capacity!.split(' · ').map((v) => parseFloat(v));
      expect(cx).toBeCloseTo(sx.phiVn, 1);
      expect(cy).toBeCloseTo(sy.phiVn, 1);
      const oldX = columnCapacityShear({ b, h, d: h - ctx.cover - 0.02, fc: 30, fyt: 420, mpr: [r.mpr.x, r.mpr.x], lu: 2.6, vu: 150, pu: 800, ties: ties(3) }).phiVn;
      const oldY = columnCapacityShear({ b: h, h: b, d: b - ctx.cover - 0.02, fc: 30, fyt: 420, mpr: [r.mpr.y, r.mpr.y], lu: 2.6, vu: 150, pu: 800, ties: ties(3) }).phiVn;
      expect(Math.max(Math.abs(cx! - oldX), Math.abs(cy! - oldY))).toBeGreaterThan(0.5);
    });
  }
});
